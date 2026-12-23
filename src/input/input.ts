import type { Controls } from '../surfer/surferController';

const RADIUS = 56;
/** Teclado e toque (ou mouse) convertidos nos mesmos comandos. */
export class Input {
  private keys = new Set<string>();
  private stickId: number | null = null;
  private origin = { x: 0, y: 0 };
  private stick = { x: 0, y: 0 };
  private trickDown = false;
  private trickTap = false;
  enabled = false;

  constructor(area: HTMLElement, private base: HTMLElement, private knob: HTMLElement, button: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
      if (e.code === 'Space' && !e.repeat) this.trickTap = true;
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.release());
    area.addEventListener('pointerdown', (e) => {
      if (!this.enabled || this.stickId !== null) return;
      this.stickId = e.pointerId;
      area.setPointerCapture(e.pointerId);
      this.origin = { x: e.clientX, y: e.clientY };
      base.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      base.classList.add('on');
      this.move(e);
    });
    area.addEventListener('pointermove', (e) => { if (e.pointerId === this.stickId) this.move(e); });
    const end = (e: PointerEvent) => { if (e.pointerId === this.stickId) this.dropStick(); };
    area.addEventListener('pointerup', end);
    area.addEventListener('pointercancel', end);
    button.addEventListener('pointerdown', (e) => { e.preventDefault(); this.trickDown = this.trickTap = true; button.setPointerCapture(e.pointerId); });
    for (const t of ['pointerup', 'pointercancel'] as const) button.addEventListener(t, () => { this.trickDown = false; });
    // Evita menu de contexto ao segurar o dedo.
    addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
  }

  private move(e: PointerEvent): void {
    let x = (e.clientX - this.origin.x) / RADIUS, y = (e.clientY - this.origin.y) / RADIUS;
    const l = Math.max(Math.hypot(x, y), 1);
    x /= l; y /= l;
    this.stick = { x, y: -y };
    this.knob.style.transform = `translate(${x * RADIUS}px, ${y * RADIUS}px)`;
  }
  private dropStick(): void {
    this.stickId = null; this.stick = { x: 0, y: 0 };
    this.base.classList.remove('on');
  }
  release(): void { this.keys.clear(); this.trickDown = this.trickTap = false; this.dropStick(); }

  read(): Controls {
    const k = (...c: string[]) => (c.some((q) => this.keys.has(q)) ? 1 : 0);
    const trick = this.trickDown || this.trickTap || k('Space') > 0;
    this.trickTap = false;
    return {
      x: this.stick.x + k('ArrowRight', 'KeyD') - k('ArrowLeft', 'KeyA'),
      y: this.stick.y + k('ArrowUp', 'KeyW') - k('ArrowDown', 'KeyS'),
      trick,
    };
  }
}
