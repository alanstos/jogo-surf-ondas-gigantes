import type { WaveSpec } from '../game/config';
import { smooth } from './waveSurface';

export type Phase = 'chegada' | 'surf' | 'saida' | 'calmaria';
export const DURATION: Record<Phase, number> = { chegada: 7, surf: 45, saida: 6, calmaria: 1.5 };
const ORDER: Phase[] = ['chegada', 'surf', 'saida', 'calmaria'];

/** Ciclo sem fim: chegada → surf → saída → calmaria → chegada… */
export class WaveCycle {
  phase: Phase = 'chegada';
  time = 0;
  count = 1;
  height: number;
  breakSpeed: number;

  constructor(private spec: WaveSpec, private random: () => number = Math.random) {
    this.height = spec.height;
    this.breakSpeed = spec.breakSpeed;
  }

  get progress(): number { return Math.min(this.time / DURATION[this.phase], 1); }

  get amp(): number {
    switch (this.phase) {
      case 'chegada': return smooth(0, 0.85, this.progress);
      case 'surf': return 1;
      case 'saida': return 1 - smooth(0.35, 1, this.progress);
      case 'calmaria': return 0;
    }
  }

  /** Avança o tempo e devolve true ao mudar de fase. `hold` adia o fim da fase. */
  step(dt: number, hold = false): boolean {
    this.time += dt;
    if (this.time < DURATION[this.phase] || hold) return false;
    this.time = 0;
    this.phase = ORDER[(ORDER.indexOf(this.phase) + 1) % ORDER.length];
    if (this.phase === 'chegada') {
      this.count++;
      this.height = this.spec.height * (0.9 + this.random() * 0.2);
      this.breakSpeed = this.spec.breakSpeed * (0.95 + this.random() * 0.12);
    }
    return true;
  }
}
