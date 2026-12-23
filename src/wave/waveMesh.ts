import * as THREE from 'three';
import { breakUnit, columnWeights, KEY_COUNT, keyPoint, smooth, V_MAX, type WaveParams } from './waveSurface';

const FAR_X = 1600;
const BACK_Z = [-1900, -700, -260];
const FRONT_ROWS = 6;

/** Malha única: onda, mar aberto ao fundo e água até a areia, sem emendas. */
export class WaveMesh {
  readonly mesh: THREE.Mesh;
  private geo!: THREE.BufferGeometry;
  private cols = 0;
  private rows = 0;
  private vs: number[] = [];
  private kz!: Float32Array;
  private ky!: Float32Array;
  private arc!: Float32Array;
  /** Fatores de espuma que só dependem de v, calculados uma vez por linha. */
  private rowFoam: { lip: number; crest: number; hit: number; pile: number; trail: number; face: number; shade: number }[] = [];
  private pos!: Float32Array;
  private nor!: Float32Array;
  private flow!: Float32Array;
  private foam!: Float32Array;
  private w = new Float32Array(KEY_COUNT);

  constructor(material: THREE.Material, detail: 'alta' | 'baixa') {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    this.mesh.frustumCulled = false;
    this.setDetail(detail);
  }

  setDetail(detail: 'alta' | 'baixa'): void {
    this.cols = detail === 'alta' ? 181 : 111;
    const step = detail === 'alta' ? 0.2 : 0.34;
    this.vs = [];
    const n = Math.round(V_MAX / step);
    for (let i = 0; i <= n; i++) this.vs.push((i / n) * V_MAX);
    const m = this.vs.length;
    this.rows = BACK_Z.length + m + FRONT_ROWS;
    this.kz = new Float32Array(m * KEY_COUNT);
    this.ky = new Float32Array(m * KEY_COUNT);
    this.arc = new Float32Array(m);
    const p = { z: 0, y: 0 };
    for (let r = 0; r < m; r++) for (let k = 0; k < KEY_COUNT; k++) {
      keyPoint(k, this.vs[r], p);
      this.kz[r * KEY_COUNT + k] = p.z; this.ky[r * KEY_COUNT + k] = p.y;
    }
    // Comprimento ao longo do perfil da parede, medido a partir da frente.
    this.arc[m - 1] = 6;
    for (let r = m - 2; r >= 0; r--) {
      const a = r * KEY_COUNT + 1, b = a + KEY_COUNT;
      this.arc[r] = this.arc[r + 1] - Math.hypot(this.kz[a] - this.kz[b], this.ky[a] - this.ky[b]);
    }
    this.rowFoam = this.vs.map((v) => ({
      lip: Math.exp(-((v - 7.9) ** 2) * 0.9),
      crest: Math.exp(-((v - 5.8) ** 2) * 1.1),
      hit: smooth(13.4, 14.8, v) * (1 - smooth(15.2, 15.95, v)),
      pile: smooth(3.2, 5.2, v) * (1 - smooth(14.6, 15.9, v)),
      trail: smooth(0.2, 3, v) * (1 - smooth(4, 6, v)),
      face: smooth(7, 12, v) * (1 - smooth(14, 15.6, v)),
      shade: smooth(7.8, 9, v) * (1 - smooth(11, 14.5, v)),
    }));
    const count = this.cols * this.rows;
    this.pos = new Float32Array(count * 3); this.nor = new Float32Array(count * 3);
    this.flow = new Float32Array(count * 2); this.foam = new Float32Array(count * 2);
    const idx = new Uint32Array((this.cols - 1) * (this.rows - 1) * 6);
    let q = 0;
    for (let c = 0; c < this.cols - 1; c++) for (let r = 0; r < this.rows - 1; r++) {
      const a = c * this.rows + r, b = a + this.rows;
      idx[q++] = a; idx[q++] = a + 1; idx[q++] = b; idx[q++] = b; idx[q++] = a + 1; idx[q++] = b + 1;
    }
    this.geo?.dispose();
    this.geo = new THREE.BufferGeometry();
    const attr = (arr: Float32Array, size: number) => new THREE.BufferAttribute(arr, size).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', attr(this.pos, 3));
    this.geo.setAttribute('normal', attr(this.nor, 3));
    this.geo.setAttribute('aFlow', attr(this.flow, 2));
    this.geo.setAttribute('aFoam', attr(this.foam, 2));
    this.geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mesh.geometry = this.geo;
  }

  /** Coordenada de fluxo (m) em v, para manter a textura contínua ao trocar de onda. */
  arcAt(v: number, height: number): number {
    const i = Math.min((v / V_MAX) * (this.vs.length - 1), this.vs.length - 1.001), f = Math.floor(i);
    return (this.arc[f] + (this.arc[f + 1] - this.arc[f]) * (i - f)) * height;
  }

  update(p: WaveParams, shoreZ: number, time: number, travel: number): void {
    const { cols, rows, pos, nor, flow, foam, w } = this;
    const H = p.height, U = breakUnit(H), m = this.vs.length, nb = BACK_Z.length;
    // x = a·senh(b·t): denso perto do surfista, esparso no horizonte.
    const near = 9 * U;
    let b = 4;
    for (let i = 0; i < 12; i++) b = Math.log((2 * FAR_X * b) / near + 1);
    const a = near / b;
    for (let c = 0; c < cols; c++) {
      const t = (c / (cols - 1)) * 2 - 1;
      const x = a * Math.sinh(b * t);
      const h = columnWeights(p, x, w);
      const rel = (x - p.breakX) / U;
      const s2 = 1 - smooth(-1.1, 0.1, rel);
      const crumble = 1 - smooth(-0.4, 2.2, rel);
      const strength = Math.min(h / H, 1);
      const churn = (w[4] + 0.15 * w[2]) * strength;
      for (let r = 0; r < rows; r++) {
        const i = c * rows + r, i3 = i * 3, i2 = i * 2;
        let y = 0, z = 0, s = 0, f = 0, shade = 0;
        if (r < nb) {
          z = BACK_Z[r] - 7 * H; s = this.arc[0] * H + BACK_Z[r];
        } else if (r >= nb + m) {
          const g = (r - nb - m + 1) / FRONT_ROWS;
          z = 6 * H + (Math.max(shoreZ + 25, 6 * H + 6) - 6 * H) * g * (0.4 + 0.6 * g); s = z;
        } else {
          const j = r - nb, o = j * KEY_COUNT, v = this.vs[j];
          for (let k = 0; k < KEY_COUNT; k++) { z += w[k] * this.kz[o + k]; y += w[k] * this.ky[o + k]; }
          y *= h; z *= H; s = this.arc[j] * H;
          // Espuma: lábio, impacto na base, espumeiro e crista.
          const { lip, crest, hit, pile, trail, face, shade: cover } = this.rowFoam[j];
          f = strength * (lip * (0.35 * crumble + 0.7 * s2) + crest * 0.42 * crumble + hit * 1.1 * s2 + trail * 0.42 * s2)
            + churn * pile * 1.15 + strength * 0.36 * face;
          shade = w[3] * strength * cover;
          if (churn > 0.02 && pile > 0) {
            // Relevo irregular e vivo da espuma.
            const wx = x + travel, amp = churn * pile * (0.06 * H + 0.3);
            const bump = Math.sin(wx * 1.1 + v * 2.1 + time * 3) * Math.sin(wx * 0.43 - v * 1.3 - time * 2.2)
              + 0.6 * Math.sin(wx * 2.3 - v * 3.7 + time * 4.1) + 0.5 * Math.sin(wx * 0.21 + v + time);
            y += amp * (bump * 0.5 + 0.45); z += amp * bump * 0.6;
          }
        }
        pos[i3] = x; pos[i3 + 1] = y; pos[i3 + 2] = z;
        flow[i2] = x; flow[i2 + 1] = s;
        foam[i2] = f; foam[i2 + 1] = shade;
      }
    }
    for (let c = 0; c < cols; c++) {
      const cl = Math.max(c - 1, 0) * rows, cr = Math.min(c + 1, cols - 1) * rows;
      for (let r = 0; r < rows; r++) {
        const l = (cl + r) * 3, g = (cr + r) * 3;
        const u = (c * rows + Math.max(r - 1, 0)) * 3, d = (c * rows + Math.min(r + 1, rows - 1)) * 3;
        const ax = pos[g] - pos[l], ay = pos[g + 1] - pos[l + 1], az = pos[g + 2] - pos[l + 2];
        const by = pos[u + 1] - pos[d + 1], bz = pos[u + 2] - pos[d + 2];
        const nx = ay * bz - az * by, ny = -ax * bz, nz = ax * by;
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1, i = (c * rows + r) * 3;
        nor[i] = nx / len; nor[i + 1] = ny / len; nor[i + 2] = nz / len;
      }
    }
    for (const k of ['position', 'normal', 'aFlow', 'aFoam']) this.geo.attributes[k].needsUpdate = true;
  }
}
