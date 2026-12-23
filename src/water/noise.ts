import * as THREE from 'three';

/** Textura contínua: RG = normal das ondulações, B = rede de espuma, A = ruído suave. */
export function createNoiseTexture(size = 256): THREE.DataTexture {
  let seed = 1337;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const lattice = (n: number) => Float32Array.from({ length: n * n }, rnd);
  const octaves = [4, 8, 16, 32, 64].map((n) => ({ n, g: lattice(n) }));
  const at = (g: Float32Array, n: number, x: number, y: number) => g[((y + n) % n) * n + ((x + n) % n)];
  const fade = (t: number) => t * t * (3 - 2 * t);
  const fbm = (u: number, v: number, from: number, to: number) => {
    let s = 0, a = 1, tot = 0;
    for (let o = from; o < to; o++) {
      const { n, g } = octaves[o];
      const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), fx = fade(x - i), fy = fade(y - j);
      const top = at(g, n, i, j) * (1 - fx) + at(g, n, i + 1, j) * fx;
      const bot = at(g, n, i, j + 1) * (1 - fx) + at(g, n, i + 1, j + 1) * fx;
      s += a * (top * (1 - fy) + bot * fy); tot += a; a *= 0.55;
    }
    return s / tot;
  };
  const cells = 9;
  const pts = Array.from({ length: cells * cells }, () => [rnd(), rnd()]);
  const web = (u: number, v: number) => {
    // Distância à borda das células: linhas de espuma.
    const x = u * cells, y = v * cells, i = Math.floor(x), j = Math.floor(y);
    let a = 9, b = 9;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const q = pts[((j + dy + cells) % cells) * cells + ((i + dx + cells) % cells)];
      const d = Math.hypot(i + dx + q[0] - x, j + dy + q[1] - y);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    return 1 - Math.min((b - a) * 1.7, 1);
  };
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = fbm(x / size, y / size, 1, 5);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4, u = x / size, v = y / size;
    const dx = h[y * size + ((x + 1) % size)] - h[y * size + ((x + size - 1) % size)];
    const dy = h[((y + 1) % size) * size + x] - h[((y + size - 1) % size) * size + x];
    data[i] = Math.min(Math.max(128 + dx * 900, 0), 255);
    data[i + 1] = Math.min(Math.max(128 + dy * 900, 0), 255);
    const warp = fbm(u, v, 2, 5) - 0.5;
    data[i + 2] = 255 * Math.min(web((u + warp * 0.09 + 1) % 1, (v + warp * 0.09 + 1) % 1) * 0.75 + h[y * size + x] * 0.3, 1);
    data[i + 3] = 255 * fbm(u, v, 0, 5);
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
