import { describe, expect, it } from 'vitest';
import { WAVES, type WaveSize } from '../src/game/config';
import { DURATION, WaveCycle } from '../src/wave/waveCycle';
import { surfaceFrame, surfacePoint, makeFrame, V_MAX, type WaveParams } from '../src/wave/waveSurface';

const sizes = Object.keys(WAVES) as WaveSize[];

describe('superfície da onda', () => {
  it.each(sizes)('%s: contínua, finita e com altura coerente', (size) => {
    const { height, barrel } = WAVES[size];
    const p: WaveParams = { height, amp: 1, breakX: 0, barrel };
    const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 };
    let top = 0;
    for (let x = -70 * height; x < 70 * height; x += height * 0.4) {
      for (let v = 0; v <= V_MAX; v += 0.25) {
        surfacePoint(p, x, v, a);
        surfacePoint(p, x + height * 0.001, Math.min(v + 0.001, V_MAX), b);
        expect(Number.isFinite(a.x + a.y + a.z)).toBe(true);
        expect(Math.hypot(a.y - b.y, a.z - b.z)).toBeLessThan(height * 0.02);
        top = Math.max(top, a.y);
      }
    }
    expect(top).toBeGreaterThan(height * 0.9);
    expect(top).toBeLessThan(height * 1.15);
  });

  it('normal unitária e para fora da água na face', () => {
    const p: WaveParams = { height: 6, amp: 1, breakX: -12, barrel: 1 };
    const f = makeFrame();
    for (let v = 9.5; v <= 15.8; v += 0.1) {
      surfaceFrame(p, 0, v, f);
      expect(Math.hypot(f.n.x, f.n.y, f.n.z)).toBeCloseTo(1, 5);
      expect(f.n.y).toBeGreaterThan(-0.01);
      expect(f.n.z).toBeGreaterThan(-0.2);
    }
  });

  it('o tubo cobre: existe água acima da face', () => {
    const p: WaveParams = { height: 6, amp: 1, breakX: 12, barrel: 1 };
    const lip = surfacePoint(p, 0, 7, { x: 0, y: 0, z: 0 });
    const face = surfacePoint(p, 0, 13, { x: 0, y: 0, z: 0 });
    expect(lip.z).toBeGreaterThan(face.z);
    expect(lip.y).toBeGreaterThan(face.y + 3);
  });
});

describe('ciclo', () => {
  it('repete sem fim, com amplitude contínua', () => {
    const c = new WaveCycle(WAVES.media, () => 0.5);
    const total = Object.values(DURATION).reduce((s, d) => s + d, 0);
    let last = c.amp;
    for (let t = 0; t < total * 5 + 3; t += 1 / 60) {
      c.step(1 / 60);
      expect(Math.abs(c.amp - last)).toBeLessThan(0.02);
      last = c.amp;
    }
    expect(c.count).toBe(6);
  });
});
