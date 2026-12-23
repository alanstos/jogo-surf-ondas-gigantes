/**
 * Superfície paramétrica da onda. x corre ao longo da crista, z aponta para a
 * praia e v percorre o perfil: 0 = costas, 5 = crista, 8 = ponta do lábio,
 * 14 = base, 16 = mar plano à frente. Malha e surfista usam esta mesma função.
 */
export interface WaveParams {
  height: number;
  /** 0 = mar liso, 1 = onda formada. */
  amp: number;
  /** Posição x da quebra, relativa ao surfista (que fica em x = 0). */
  breakX: number;
  barrel: number;
}

export const V_MAX = 16;
export const V_CREST = 5;
export const V_LIP = 8;
export const V_TROUGH = 14;

type P = [number, number];
const BACK: P[] = [[-7, 0], [-5, 0.02], [-3.3, 0.13], [-2, 0.42], [-0.9, 0.8]];
const FRONT: P[] = [[3, 0], [6, 0]];
// Perfis (z, y) em unidades da altura: ondulação, parede, lábio, tubo, espuma.
const KEYS: P[][] = [
  [...BACK, [0, 1], [0.2, 0.98], [0.38, 0.93], [0.54, 0.86], [0.7, 0.77], [0.88, 0.66], [1.08, 0.53], [1.35, 0.36], [1.75, 0.17], [2.3, 0.04], [3.5, 0], [6, 0]],
  [...BACK, [0, 1], [0.14, 1], [0.26, 0.965], [0.32, 0.92], [0.35, 0.86], [0.39, 0.76], [0.47, 0.6], [0.64, 0.38], [0.94, 0.16], [1.5, 0.02], ...FRONT],
  [...BACK, [0, 1], [0.35, 1.04], [0.75, 0.99], [1.02, 0.78], [0.75, 0.86], [0.42, 0.82], [0.26, 0.6], [0.36, 0.32], [0.72, 0.1], [1.4, 0], ...FRONT],
  [...BACK, [0, 1], [0.45, 1.05], [1.12, 0.86], [1.55, 0], [1.22, 0.62], [0.62, 0.89], [0.18, 0.62], [0.22, 0.3], [0.62, 0.06], [1.3, 0], ...FRONT],
  [[-7, 0], [-5, 0.02], [-3.3, 0.08], [-2, 0.25], [-0.9, 0.45], [0, 0.55], [0.4, 0.6], [0.8, 0.52], [1.1, 0.4], [1.3, 0.3], [1.45, 0.22], [1.6, 0.15], [1.75, 0.1], [1.95, 0.05], [2.3, 0.01], ...FRONT],
];
export const KEY_COUNT = KEYS.length;

/** Amostra o perfil k (Catmull-Rom) em v. */
export function keyPoint(k: number, v: number, out: { z: number; y: number }): void {
  const pts = KEYS[k];
  const c = Math.min(Math.max(v, 0), V_MAX);
  const i = Math.min(Math.floor(c), V_MAX - 1);
  const t = c - i;
  const a = pts[Math.max(i - 1, 0)], b = pts[i], d = pts[i + 1], e = pts[Math.min(i + 2, V_MAX)];
  const t2 = t * t, t3 = t2 * t;
  const wa = (-t3 + 2 * t2 - t) / 2, wb = (3 * t3 - 5 * t2 + 2) / 2;
  const wd = (-3 * t3 + 4 * t2 + t) / 2, we = (t3 - t2) / 2;
  out.z = a[0] * wa + b[0] * wb + d[0] * wd + e[0] * we;
  out.y = a[1] * wa + b[1] * wb + d[1] * wd + e[1] * we;
}

export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

/** Unidade de comprimento da quebra ao longo da crista. */
export const breakUnit = (height: number): number => Math.max(height * 1.1, 4.5);

/** Pesos dos perfis e altura local em x. Devolve a altura em metros. */
export function columnWeights(p: WaveParams, x: number, w: Float32Array): number {
  const rel = (x - p.breakX) / breakUnit(p.height);
  const s0 = 1 - smooth(1.2, 9, rel);
  const s1 = 1 - smooth(0, 1.6, rel);
  const s2 = 1 - smooth(-1.1, 0.1, rel);
  const s3 = 1 - smooth(-5.4, -3.9, rel);
  const lip = s1 * (1 - s2), tube = s2 * (1 - s3);
  w[0] = 1 - s0;
  w[1] = s0 * (1 - s1) + lip * (1 - p.barrel) * 0.6;
  w[2] = lip * (0.4 + 0.6 * p.barrel);
  w[3] = tube * p.barrel;
  w[4] = s2 * s3 + tube * (1 - p.barrel);
  const taper = (1 - 0.6 * smooth(6, 26, rel)) * (1 - smooth(26, 60, rel)) * (1 - smooth(5.4, 32, -rel));
  return p.height * p.amp * taper;
}

export interface SurfacePoint { x: number; y: number; z: number }
const W = new Float32Array(KEY_COUNT);
const K = { z: 0, y: 0 };

export function surfacePoint(p: WaveParams, x: number, v: number, out: SurfacePoint): SurfacePoint {
  const h = columnWeights(p, x, W);
  let z = 0, y = 0;
  for (let k = 0; k < KEY_COUNT; k++) {
    keyPoint(k, v, K);
    z += W[k] * K.z;
    y += W[k] * K.y;
  }
  out.x = x; out.y = y * h; out.z = z * p.height;
  return out;
}

export interface Frame { p: SurfacePoint; n: SurfacePoint; tx: SurfacePoint; tu: SurfacePoint; scaleV: number }
export const makeFrame = (): Frame => ({
  p: { x: 0, y: 0, z: 0 }, n: { x: 0, y: 1, z: 0 }, tx: { x: 1, y: 0, z: 0 }, tu: { x: 0, y: 0, z: -1 }, scaleV: 1,
});
const A = { x: 0, y: 0, z: 0 }, B = { x: 0, y: 0, z: 0 };

/** Posição, normal, tangente ao longo da crista (tx) e tangente subindo a face (tu). */
export function surfaceFrame(p: WaveParams, x: number, v: number, f: Frame): Frame {
  const ex = 0.02 * p.height, ev = 0.05;
  surfacePoint(p, x + ex, v, A); surfacePoint(p, x - ex, v, B);
  let lx = Math.hypot(A.x - B.x, A.y - B.y, A.z - B.z);
  f.tx.x = (A.x - B.x) / lx; f.tx.y = (A.y - B.y) / lx; f.tx.z = (A.z - B.z) / lx;
  surfacePoint(p, x, v - ev, A); surfacePoint(p, x, v + ev, B);
  lx = Math.hypot(A.y - B.y, A.z - B.z) || 1e-6;
  f.tu.x = 0; f.tu.y = (A.y - B.y) / lx; f.tu.z = (A.z - B.z) / lx;
  f.scaleV = lx / (2 * ev);
  // n = tx × tu aponta para fora da água
  const { tx, tu, n } = f;
  n.x = tx.y * tu.z - tx.z * tu.y; n.y = tx.z * tu.x - tx.x * tu.z; n.z = tx.x * tu.y - tx.y * tu.x;
  const ln = Math.hypot(n.x, n.y, n.z) || 1;
  n.x /= ln; n.y /= ln; n.z /= ln;
  surfacePoint(p, x, v, f.p);
  return f;
}

/** Altura da água vista da praia: primeira superfície encontrada vindo da frente. */
export function frontHeight(p: WaveParams, x: number, z: number): number {
  let y = 0;
  for (let v = V_MAX; v >= 0; v -= 0.25) {
    surfacePoint(p, x, v, A);
    y = A.y;
    if (A.z <= z) break;
  }
  return y;
}
