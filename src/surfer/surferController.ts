import type { WaveSpec } from '../game/config';
import { WaveCycle } from '../wave/waveCycle';
import {
  breakUnit, makeFrame, smooth, surfaceFrame, V_TROUGH, type Frame, type WaveParams,
} from '../wave/waveSurface';
import { aerialTrick, TrickDetector, type TrickEvent } from './tricks';

/** x: direita positiva; y: para cima positivo. Na tela, a onda fica à esquerda. */
export interface Controls { x: number; y: number; trick: boolean }

const V_START = 15.5;
const V_EXIT = 2.6;
const V_TOP_WALL = 8.9;
const V_TOP_TUBE = 11.4;
const clamp = (x: number, a: number, b: number) => Math.min(Math.max(x, a), b);
const approach = (x: number, to: number, rate: number, dt: number) => to + (x - to) * Math.exp(-rate * dt);

export class SurferController {
  readonly cycle: WaveCycle;
  readonly wave: WaveParams;
  readonly frame: Frame = makeFrame();
  readonly tricks = new TrickDetector();
  /** Distância do surfista à frente da quebra (m); negativa = dentro do tubo. */
  gap: number;
  v = V_START;
  heading = 0;
  speed: number;
  /** Distância total percorrida ao longo da onda, usada para deslizar o cenário. */
  travel = 0;
  air = 0;
  spin = 0;
  mode: 'face' | 'aereo' = 'face';
  crouch = 0.3;
  lean = 0;
  /** Deslocamento em z quando uma nova onda substitui a anterior (mar liso). */
  zShift = 0;
  event: TrickEvent | null = null;

  private airTime = 0;
  private airTotal = 1;
  private airHeight = 1;
  private airFrom = V_TOP_WALL;
  private spins = 0;
  private boosting = false;
  private exitFrom = V_TOP_WALL;
  private trickHeld = false;

  constructor(private spec: WaveSpec, random?: () => number) {
    this.cycle = new WaveCycle(spec, random);
    this.wave = { height: spec.height, amp: 0, breakX: 0, barrel: spec.barrel };
    this.gap = this.unit * 9;
    this.speed = spec.breakSpeed;
    this.sync();
  }

  get unit(): number { return breakUnit(this.wave.height); }
  get limits(): { min: number; max: number } {
    return { min: this.unit * (this.spec.barrel ? -2.3 : 0.5), max: this.unit * 4.5 };
  }
  /** Quanto o surfista está coberto pelo lábio (0 a 1). */
  get tubeDepth(): number { return this.spec.barrel * (1 - smooth(-1.1, -0.2, this.gap / this.unit)); }
  get vTop(): number { return V_TOP_WALL + (V_TOP_TUBE - V_TOP_WALL) * this.spec.barrel * (1 - smooth(-0.6, 1.1, this.gap / this.unit)); }
  /** Altura na face: 0 = base, 1 = topo surfável. */
  get q(): number { return (V_TROUGH - this.v) / (V_TROUGH - this.vTop); }

  step(dt: number, input: Controls): void {
    this.event = null;
    this.zShift = 0;
    const pressed = input.trick && !this.trickHeld;
    this.trickHeld = input.trick;

    if (this.cycle.step(dt, this.mode === 'aereo')) this.onPhase();
    this.wave.amp = this.cycle.amp;

    if (this.cycle.phase === 'surf') {
      if (this.mode === 'aereo') this.stepAir(dt, pressed);
      else this.stepFace(dt, input, pressed);
    } else this.stepScripted(dt);

    this.sync();
  }

  private onPhase(): void {
    this.tricks.reset();
    this.boosting = false;
    if (this.cycle.phase === 'saida') this.exitFrom = this.v;
    if (this.cycle.phase === 'chegada') {
      // O mar está liso, então trocar de onda aqui não aparece na tela.
      const before = this.frame.p.z;
      this.wave.height = this.cycle.height;
      this.v = V_START;
      this.gap = this.unit * 9;
      this.heading = 0;
      this.wave.amp = 0;
      this.sync();
      this.zShift = this.frame.p.z - before;
    }
  }

  private stepScripted(dt: number): void {
    const { phase, progress } = this.cycle;
    const vb = this.cycle.breakSpeed;
    this.tricks.inTube = false;
    if (phase === 'chegada') {
      this.v = V_START + (12.3 - V_START) * smooth(0.35, 1, progress);
      this.gap = this.unit * (9 - 7 * smooth(0.3, 1, progress));
      this.speed = vb * (0.35 + 0.65 * smooth(0.4, 0.9, progress));
      this.heading = approach(this.heading, 0, 3, dt);
      this.crouch = approach(this.crouch, 0.35 + 0.4 * smooth(0.5, 0.8, progress), 4, dt);
    } else if (phase === 'saida') {
      this.v = this.exitFrom + (V_EXIT - this.exitFrom) * smooth(0, 0.65, progress);
      // Acelera para longe da quebra antes de cruzar a crista.
      this.gap = approach(this.gap, this.unit * 5, 2.2, dt);
      this.heading = approach(this.heading, 0.9 * (1 - smooth(0.4, 0.8, progress)), 3, dt);
      this.speed = approach(this.speed, vb * 0.5, 0.6, dt);
      this.crouch = approach(this.crouch, 0.2, 3, dt);
    } else {
      this.speed = approach(this.speed, vb * 0.35, 1, dt);
      this.heading = approach(this.heading, 0, 3, dt);
    }
    this.lean = approach(this.lean, 0, 4, dt);
    this.travel += this.speed * dt;
  }

  private stepFace(dt: number, input: Controls, pressed: boolean): void {
    const vb = this.cycle.breakSpeed;
    const inX = clamp(input.x, -1, 1), inY = clamp(input.y, -1, 1);
    const up = -inX;
    const q = this.q;
    if (pressed) this.boosting = true;

    const stalling = inY < -0.3 && Math.abs(inX) < 0.35;
    let target: number;
    if (this.boosting) target = 1.15;
    else if (inY < -0.3 && !stalling) target = Math.sign(up) * 2.3;
    else if (Math.abs(inX) > 0.12) target = up * 1.15;
    else target = clamp((0.5 - q) * 1.2, -0.5, 0.5);
    // Perto dos limites a prancha vira sozinha, sem cair.
    if (!this.boosting && q > 0.93) target = Math.min(target, Math.abs(target) > 1.6 ? -2.3 : -0.55);
    if (q < 0.06) target = Math.max(target, Math.abs(target) > 1.6 ? 2.3 : 0.12);

    const before = this.heading;
    const turn = clamp((target - this.heading) * 6, -4.2, 4.2);
    this.heading += turn * dt;
    this.lean = approach(this.lean, clamp((this.heading - before) / dt / 4.2, -1, 1), 7, dt);

    const slope = this.frame.tu.y * Math.sin(this.heading);
    // Sem comando, a prancha procura ficar logo à frente da quebra.
    const settle = clamp((1.35 - this.gap / this.unit) * 0.16, -0.2, 0.2);
    const cruise = vb * (stalling ? 0.62 : 1.03 + settle + 0.35 * Math.max(inY, 0) + (this.boosting ? 0.25 : 0));
    this.speed += -slope * 5 * Math.sqrt(this.spec.height / 6) * dt;
    this.speed = clamp(approach(this.speed, cruise, 1.1, dt), vb * 0.45, vb * 1.8);

    // Ao longo da onda: a velocidade relativa se anula suavemente nos limites.
    const { min, max } = this.limits;
    let dGap = this.speed * Math.cos(this.heading) - vb;
    const soft = this.unit;
    if (dGap < 0) dGap *= clamp((this.gap - min) / soft, 0, 1);
    else dGap *= clamp((max - this.gap) / soft, 0, 1);
    this.gap = clamp(this.gap + dGap * dt, min, max);
    this.travel += (vb + dGap) * dt;

    // Subida e descida.
    const climb = this.speed * Math.sin(this.heading) * (this.boosting ? 1 : 0.8);
    const canFly = this.boosting && this.tubeDepth < 0.05 && this.gap > this.unit * 0.7;
    let edge = 1;
    if (climb > 0 && !canFly) edge = clamp((1 - q) / 0.12, 0, 1);
    if (climb < 0) edge = clamp(q / 0.15, 0, 1);
    this.v = clamp(this.v - (climb * edge * dt) / Math.max(this.frame.scaleV, 0.1), this.vTop, V_TROUGH);

    this.crouch = approach(this.crouch, 0.35 + 0.35 * Math.abs(this.lean) + 0.5 * this.tubeDepth, 6, dt);
    if (this.boosting && this.q > 0.97) {
      this.boosting = false;
      if (canFly) return this.launch();
      this.heading = Math.min(this.heading, 0.3);
    }
    this.event = this.tricks.step(dt, this.q, this.heading, this.tubeDepth > 0.6);
  }

  private launch(): void {
    this.mode = 'aereo';
    this.tricks.reset();
    this.airTime = 0;
    this.airHeight = 1.8 + this.spec.height * 0.17;
    this.airTotal = 1.25 + this.spec.height * 0.03;
    this.airFrom = this.v;
    this.spins = 0;
    this.spin = 0;
  }

  private stepAir(dt: number, pressed: boolean): void {
    this.airTime = Math.min(this.airTime + dt, this.airTotal);
    const t = this.airTime / this.airTotal;
    if (pressed && this.spins < 2 && t < 0.65) this.spins++;
    this.air = 4 * this.airHeight * t * (1 - t);
    // O giro sempre termina alinhado antes do pouso.
    const goal = this.spins * Math.PI * 2;
    this.spin = Math.max(this.spin, goal * smooth(0, 0.95, t));
    this.v = this.airFrom + (10.6 - this.airFrom) * smooth(0.25, 1, t);
    this.heading = 1.0 - 1.6 * smooth(0.15, 0.95, t);
    this.crouch = approach(this.crouch, 0.85 - 0.3 * smooth(0.6, 1, t), 6, dt);
    this.lean = approach(this.lean, 0, 4, dt);
    this.travel += this.cycle.breakSpeed * dt;
    if (t >= 1) {
      this.mode = 'face';
      this.air = this.spin = 0;
      this.event = aerialTrick(this.spins);
    }
  }

  private sync(): void {
    this.wave.breakX = -this.gap;
    surfaceFrame(this.wave, 0, this.v, this.frame);
  }
}
