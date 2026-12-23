import type { TrickEvent } from '../surfer/tricks';

export class Score {
  points = 0;
  waves = 0;
  private tubeCarry = 0;

  add(e: TrickEvent): void {
    this.points += e.points;
  }

  /** Pontos contínuos dentro do tubo, somados em números inteiros. */
  tube(dt: number): void {
    this.tubeCarry += dt * 100;
    const whole = Math.floor(this.tubeCarry);
    this.points += whole;
    this.tubeCarry -= whole;
  }
}
