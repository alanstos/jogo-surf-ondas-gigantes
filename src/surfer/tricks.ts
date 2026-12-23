export type TrickName = 'Batida' | 'Cutback' | 'Aéreo' | 'Aéreo 360' | 'Aéreo 720' | 'Tubo!';
export interface TrickEvent { name: TrickName; points: number }

/** Detecta manobras na face. Cada movimento pontua uma única vez. */
export class TrickDetector {
  private topTimer = 0;
  private climbed = false;
  private turnedBack = false;
  private tubeTime = 0;
  inTube = false;

  /** q: altura na face (0 a 1); heading: 0 = ao longo da onda, positivo = subindo. */
  step(dt: number, q: number, heading: number, inTube: boolean): TrickEvent | null {
    this.inTube = inTube;
    if (inTube) {
      const before = this.tubeTime;
      this.tubeTime += dt;
      this.climbed = this.turnedBack = false;
      return before < 0.6 && this.tubeTime >= 0.6 ? { name: 'Tubo!', points: 200 } : null;
    }
    this.tubeTime = 0;

    if (Math.abs(heading) > 1.75) this.turnedBack = true;
    else if (this.turnedBack && Math.abs(heading) < 0.7) {
      this.turnedBack = this.climbed = false;
      return { name: 'Cutback', points: 150 };
    }

    if (q > 0.8 && heading > 0.35) { this.climbed = true; this.topTimer = 0.9; }
    else if (this.climbed) {
      this.topTimer -= dt;
      if (heading < -0.35) { this.climbed = false; return { name: 'Batida', points: 100 }; }
      if (this.topTimer <= 0) this.climbed = false;
    }
    return null;
  }

  reset(): void {
    this.climbed = this.turnedBack = this.inTube = false;
    this.tubeTime = 0;
  }
}

export function aerialTrick(spins: number): TrickEvent {
  if (spins >= 2) return { name: 'Aéreo 720', points: 800 };
  if (spins === 1) return { name: 'Aéreo 360', points: 500 };
  return { name: 'Aéreo', points: 250 };
}
