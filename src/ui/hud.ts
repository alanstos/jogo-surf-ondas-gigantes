import type { TrickEvent } from '../surfer/tricks';
import { el } from './dom';

export class Hud {
  private root = el('hud');
  private shown = -1;
  private wave = -1;
  private help = el('ajuda');

  constructor(onPause: () => void) { el('pausar').addEventListener('click', onPause); }

  show(visible: boolean): void { this.root.hidden = !visible; }

  start(): void {
    this.shown = this.wave = -1;
    const touch = matchMedia('(pointer: coarse)').matches;
    this.help.textContent = touch
      ? 'Arraste o dedo para guiar a prancha. Toque em Manobra para decolar.'
      : 'Setas ou WASD guiam a prancha. Espaço decola e, no ar, gira.';
    this.help.style.opacity = '1';
    el('manobra').classList.remove('on');
  }

  update(points: number, wave: number, elapsed: number): void {
    if (points !== this.shown) el('pontos').textContent = (this.shown = points).toLocaleString('pt-BR');
    if (wave !== this.wave) el('onda').textContent = `Onda ${(this.wave = wave)}`;
    if (elapsed > 14) this.help.style.opacity = '0';
  }

  trick(e: TrickEvent): void {
    const m = el('manobra');
    m.textContent = `${e.name} +${e.points}`;
    m.classList.remove('on');
    void m.offsetWidth; // reinicia a animação
    m.classList.add('on');
  }
}
