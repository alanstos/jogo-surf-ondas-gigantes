import { describe, expect, it } from 'vitest';
import { parseSettings, WAVES, type WaveSize } from '../src/game/config';
import { Score } from '../src/game/scoring';
import { nextScreen } from '../src/game/state';
import { SurferController, type Controls } from '../src/surfer/surferController';
import { TrickDetector } from '../src/surfer/tricks';
import { V_TROUGH } from '../src/wave/waveSurface';

const DT = 1 / 60;
const idle: Controls = { x: 0, y: 0, trick: false };
function rng(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}
function untilSurf(s: SurferController) {
  while (s.cycle.phase !== 'surf') s.step(DT, idle);
}
function run(s: SurferController, secs: number, input: Controls) {
  const names: string[] = [];
  for (let t = 0; t < secs; t += DT) { s.step(DT, input); if (s.event) names.push(s.event.name); }
  return names;
}

describe('surfista', () => {
  it.each(Object.keys(WAVES) as WaveSize[])('%s: nunca sai da área surfável com comandos aleatórios', (size) => {
    const r = rng(42), s = new SurferController(WAVES[size], r);
    let input = idle, last = { ...s.frame.p }, lastAir = 0;
    for (let i = 0; i < 24000; i++) {
      if (i % 20 === 0) input = { x: r() * 2 - 1, y: r() * 2 - 1, trick: r() > 0.7 };
      s.step(DT, input);
      const p = s.frame.p, n = s.frame.n;
      expect(Number.isFinite(p.x + p.y + p.z + n.x + n.y + n.z + s.speed + s.heading + s.travel)).toBe(true);
      if (s.cycle.phase === 'surf') {
        expect(s.gap).toBeGreaterThanOrEqual(s.limits.min - 1e-6);
        if (s.mode === 'face') {
          expect(s.v).toBeLessThanOrEqual(V_TROUGH);
          expect(s.v).toBeGreaterThanOrEqual(s.vTop - 0.01);
        }
      }
      // Sem saltos bruscos de posição.
      const jump = Math.hypot(p.y + s.air - last.y - lastAir, p.z - s.zShift - last.z);
      expect(jump).toBeLessThan(WAVES[size].breakSpeed * 0.09);
      last = { ...p }; lastAir = s.air;
    }
    expect(s.cycle.count).toBeGreaterThan(5);
  });

  it('sem comandos, fica à frente da quebra', () => {
    const s = new SurferController(WAVES.media, () => 0.5);
    untilSurf(s); run(s, 30, idle);
    expect(s.tubeDepth).toBe(0);
    expect(s.q).toBeGreaterThan(0.3); expect(s.q).toBeLessThan(0.7);
  });

  it('frear leva ao tubo e soltar sai dele', () => {
    const s = new SurferController(WAVES.media, () => 0.5);
    untilSurf(s);
    expect(run(s, 9, { x: 0, y: -1, trick: false }).filter((n) => n === 'Tubo!')).toHaveLength(1);
    expect(s.tricks.inTube).toBe(true);
    run(s, 25, { x: 0, y: 1, trick: false });
    expect(s.tricks.inTube).toBe(false);
  });

  it('botão decola e um segundo toque gira 360', () => {
    const s = new SurferController(WAVES.media, () => 0.5);
    untilSurf(s);
    s.step(DT, { ...idle, trick: true });
    for (let i = 0; i < 600 && s.mode === 'face'; i++) s.step(DT, idle);
    expect(s.mode).toBe('aereo');
    s.step(DT, { ...idle, trick: true });
    expect(run(s, 3, idle)).toEqual(['Aéreo 360']);
    expect(s.air).toBe(0);
  });

  it('batida: subir até a crista e descer', () => {
    const s = new SurferController(WAVES.media, () => 0.5);
    untilSurf(s); run(s, 1, idle);
    const up: string[] = [];
    for (let i = 0; i < 400 && s.q < 0.85; i++) s.step(DT, { x: -1, y: 0, trick: false });
    up.push(...run(s, 1.2, { x: 1, y: 0, trick: false }));
    expect(up).toEqual(['Batida']);
  });
});

describe('regras', () => {
  it('cutback pontua uma vez por movimento', () => {
    const d = new TrickDetector(), got: string[] = [];
    for (const h of [0, 1, 2, 2.3, 2.3, 1, 0.5, 0, 0]) { const e = d.step(0.1, 0.4, h, false); if (e) got.push(e.name); }
    expect(got).toEqual(['Cutback']);
  });
  it('tubo soma pontos inteiros', () => {
    const s = new Score(); for (let i = 0; i < 60; i++) s.tube(DT);
    expect(Math.abs(s.points - 100)).toBeLessThanOrEqual(1);
  });
  it('telas', () => {
    expect(nextScreen('menu', 'jogar')).toBe('jogo');
    expect(nextScreen('jogo', 'pausar')).toBe('pausa');
    expect(nextScreen('pausa', 'sair')).toBe('menu');
    expect(nextScreen('menu', 'pausar')).toBe('menu');
  });
  it('configuração inválida volta ao padrão', () => {
    expect(parseSettings('{"wave":"toString","board":1}')).toEqual({ wave: 'media', board: 'porDoSol', quality: 'auto' });
    expect(parseSettings('lixo').wave).toBe('media');
  });
});
