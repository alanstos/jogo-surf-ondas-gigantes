import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** O trecho de praia se repete a cada SPAN metros. */
const SPAN = 700;
const COPIES = [-1, 0, 1, 2];

function rng(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}
/** Pinta uma geometria inteira com uma cor por vértice. */
function paint(g: THREE.BufferGeometry, color: string, to = color): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  geo.deleteAttribute('uv');
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox!, a = new THREE.Color(color), b = new THREE.Color(to), c = new THREE.Color();
  const p = geo.attributes.position, arr = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.lerpColors(a, b, (p.getY(i) - min.y) / (max.y - min.y || 1)).toArray(arr, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function palmGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(), new THREE.Vector3(0.4, 5, 0), new THREE.Vector3(2.4, 9.5, 0));
  const trunk = new THREE.TubeGeometry(curve, 9, 0.24, 6);
  parts.push(paint(trunk, '#7a5638', '#a58258'));
  for (let i = 0; i < 11; i++) {
    const ang = (i / 11) * Math.PI * 2 + (i % 2) * 0.2, len = 4.1 + (i % 3) * 0.5, lift = i % 2 ? 1.5 : 0.6;
    const pos: number[] = [], seg = 7;
    const at = (t: number, side: number) => {
      const r = t * len, w = Math.sin(Math.min(t * 1.08 + 0.08, 1) * Math.PI) * 0.62 * side;
      const y = lift * Math.sin(t * 2.2) - t * t * 2.6 - Math.abs(side) * 0.28;
      return [2.4 + Math.cos(ang) * r - Math.sin(ang) * w, 9.5 + y, Math.sin(ang) * r + Math.cos(ang) * w];
    };
    for (let s = 0; s < seg; s++) for (const side of [-1, 1]) {
      const a = at(s / seg, 0), b = at((s + 1) / seg, 0), c = at(s / seg, side), d = at((s + 1) / seg, side);
      pos.push(...a, ...b, ...c, ...b, ...d, ...c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    parts.push(paint(g, '#2f6b2c', '#7fae43'));
  }
  for (let i = 0; i < 4; i++) {
    const c = new THREE.IcosahedronGeometry(0.24, 0);
    c.translate(2.4 + Math.cos(i * 1.6) * 0.35, 9.15, Math.sin(i * 1.6) * 0.35);
    parts.push(paint(c, '#6b4526'));
  }
  return mergeGeometries(parts.map((g) => { const h = g.clone(); h.deleteAttribute('normal'); h.computeVertexNormals(); return h; }));
}

function umbrellaGeometry(a: string, b: string): THREE.BufferGeometry {
  const parts = [paint(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 5).translate(0, 1.25, 0), '#f3ead8')];
  for (let i = 0; i < 8; i++) {
    const s = new THREE.ConeGeometry(1.7, 0.75, 2, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4).translate(0, 2.55, 0);
    parts.push(paint(s, i % 2 ? a : b));
  }
  parts.push(paint(new THREE.BoxGeometry(0.75, 0.12, 1.9).translate(1.5, 0.32, 0.4), '#fff4df'));
  parts.push(paint(new THREE.BoxGeometry(0.75, 0.75, 0.1).rotateX(-0.5).translate(1.5, 0.62, 1.4), a));
  return mergeGeometries(parts);
}

function kioskGeometry(): THREE.BufferGeometry {
  const parts = [
    paint(new THREE.BoxGeometry(7, 0.35, 5).translate(0, 0.4, 0), '#a8794c'),
    paint(new THREE.BoxGeometry(5.6, 1.3, 0.3).translate(0, 1.2, -1.9), '#2fa39b'),
    paint(new THREE.BoxGeometry(6, 0.14, 0.8).translate(0, 1.9, -2), '#f2dfb8'),
    paint(new THREE.BoxGeometry(5.6, 2.6, 0.2).translate(0, 1.8, 1.9), '#e9c58a'),
    paint(new THREE.ConeGeometry(5.6, 2.5, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.76).translate(0, 4.6, 0), '#8f6a35', '#d6ad63'),
  ];
  for (const x of [-3, 3]) for (const z of [-2.1, 2.1]) parts.push(paint(new THREE.CylinderGeometry(0.11, 0.11, 3.2, 6).translate(x, 1.9, z), '#6f4a2b'));
  // Pranchas encostadas.
  ['#ff6b57', '#ffd35a', '#39b9c4'].forEach((c, i) =>
    parts.push(paint(new THREE.SphereGeometry(1, 8, 6).scale(0.27, 1.15, 0.06).rotateX(0.2).translate(4 + i * 0.7, 1.3, -1.8), c)));
  return mergeGeometries(parts);
}

function hillsGeometry(seed: number, height: number, z: number, low: string, high: string): THREE.BufferGeometry {
  const r = rng(seed), waves = [1, 2, 3, 5, 8].map((k) => ({ k, a: (0.4 + r()) / k ** 0.75, p: r() * 6.28 }));
  const g = new THREE.PlaneGeometry(SPAN, 240, 70, 14).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), t = (p.getZ(i) + 120) / 240;
    const ridge = waves.reduce((s, w) => s + w.a * (0.5 + 0.5 * Math.sin((x / SPAN) * Math.PI * 2 * w.k + w.p)), 0) / 1.7;
    const detail = Math.sin((x / SPAN) * Math.PI * 2 * 22 + t * 9) * Math.sin(t * 14 + (x / SPAN) * Math.PI * 26) * 5;
    const bell = Math.sin(Math.min(t * 1.25, 1) * Math.PI * 0.5) ** 1.5;
    p.setY(i, bell * (ridge * height + detail) - 1);
  }
  return paint(g.translate(0, 0, z + 120), low, high);
}

export class Beach {
  readonly group = new THREE.Group();
  private wind = { value: 0 };
  private gulls: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();

  constructor() {
    const r = rng(77);
    const flat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

    // Areia: molhada e escura junto à água, clara e com dunas suaves atrás.
    const sand = new THREE.PlaneGeometry(SPAN * 4, 150, 240, 34).rotateX(-Math.PI / 2).translate(SPAN / 2, 0, 60);
    const sp = sand.attributes.position, col = new Float32Array(sp.count * 3), c = new THREE.Color();
    const wet = new THREE.Color('#b08a5e'), dry = new THREE.Color('#f7dfb0'), grass = new THREE.Color('#8fae58');
    for (let i = 0; i < sp.count; i++) {
      const z = sp.getZ(i), k = (sp.getX(i) / SPAN) * Math.PI * 2;
      const dune = Math.max(z - 22, 0) * 0.05 * (1 + 0.5 * Math.sin(k * 9 + z * 0.1) * Math.sin(k * 5));
      sp.setY(i, z < 6 ? (z - 2) * 0.09 : 0.36 + (z - 6) * 0.045 + dune);
      c.lerpColors(wet, dry, THREE.MathUtils.smoothstep(z, 2, 15));
      c.lerp(grass, THREE.MathUtils.smoothstep(z + 7 * Math.sin(k * 13), 52, 72)).toArray(col, i * 3);
    }
    sand.setAttribute('color', new THREE.BufferAttribute(col, 3));
    sand.computeVertexNormals();
    this.group.add(new THREE.Mesh(sand, new THREE.MeshLambertMaterial({ vertexColors: true })));

    const hillMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    for (const g of [hillsGeometry(5, 46, 84, '#5d9444', '#2f6a3d'), hillsGeometry(12, 120, 260, '#5a8a62', '#4c7d74')]) {
      const m = new THREE.InstancedMesh(g, hillMat, COPIES.length);
      COPIES.forEach((k, i) => m.setMatrixAt(i, new THREE.Matrix4().makeTranslation(k * SPAN, 0, 0)));
      m.frustumCulled = false;
      this.group.add(m);
    }

    const palmMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    palmMat.onBeforeCompile = (s) => {
      s.uniforms.uWind = this.wind;
      s.vertexShader = 'uniform float uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float bend = position.y * position.y * 0.0035; float ph = instanceMatrix[3].x * 0.07;
        transformed.x += bend * (sin(uWind + ph) + 0.4 * sin(uWind * 2.7 + ph + position.z));
        transformed.y += 0.12 * step(8.0, position.y) * sin(uWind * 2.1 + position.x * 1.7 + position.z + ph);`);
    };
    this.scatter(palmGeometry(), palmMat, 46, () => {
      const z = 26 + r() ** 1.4 * 48;
      return { x: r() * SPAN, z, s: 0.95 + r() * 0.75, ry: r() * 6.28 };
    });
    const tents: [string, string][] = [['#ff6b57', '#fff3dd'], ['#1fa7a8', '#fff3dd'], ['#ffc146', '#ff7d5c']];
    for (const [a, b] of tents) this.scatter(umbrellaGeometry(a, b), flat, 9, () => ({ x: r() * SPAN, z: 13 + r() * 13, s: 1.15, ry: r() * 0.6 - 0.3 }));
    let kx = 40;
    this.scatter(kioskGeometry(), flat, 3, () => { const x = kx; kx += SPAN / 3; return { x, z: 33, s: 1.25, ry: 0.15 }; });
    // Vegetação baixa na borda da areia.
    this.scatter(paint(new THREE.IcosahedronGeometry(1.4, 1).scale(1.5, 0.75, 1.1), '#2e6a35', '#86b34a'), flat, 110,
      () => ({ x: r() * SPAN, z: 56 + r() * 34, s: 0.7 + r() * 1.8, ry: r() * 6 }));

    const wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.18, 0, 0, -0.18, 0.75, 0.22, 0, 0.75, 0.22, 0, 0.55, 0.16, -0.16, 1.5, 0.04, -0.12,
      0, 0, -0.18, 0, 0, 0.18, -0.75, 0.22, 0, -0.75, 0.22, 0, -1.5, 0.04, -0.12, -0.55, 0.16, -0.16], 3));
    wing.computeVertexNormals();
    this.gulls = new THREE.InstancedMesh(wing, new THREE.MeshBasicMaterial({ color: '#fff8ee', side: THREE.DoubleSide }), 14);
    this.gulls.frustumCulled = false;
  }

  /** Gaivotas ficam fora do grupo porque voam junto do surfista, não da praia. */
  get birds(): THREE.Object3D { return this.gulls; }

  private scatter(geo: THREE.BufferGeometry, mat: THREE.Material, n: number, place: () => { x: number; z: number; s: number; ry: number }): void {
    const mesh = new THREE.InstancedMesh(geo, mat, n * COPIES.length), d = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const { x, z, s, ry } = place();
      COPIES.forEach((k, j) => {
        d.position.set(x + k * SPAN, 0.3 + (z - 6) * 0.045 + Math.max(z - 22, 0) * 0.04, z);
        d.rotation.y = ry; d.scale.setScalar(s); d.updateMatrix();
        mesh.setMatrixAt(i * COPIES.length + j, d.matrix);
      });
    }
    mesh.frustumCulled = false;
    this.group.add(mesh);
  }

  update(time: number, travel: number, shoreZ: number): void {
    this.wind.value = time * 1.3;
    this.group.position.set(-(((travel % SPAN) + SPAN) % SPAN), 0, shoreZ);
    for (let i = 0; i < this.gulls.count; i++) {
      const a = time * (0.12 + (i % 4) * 0.02) + i * 2.1, rad = 24 + (i % 5) * 9;
      const d = this.dummy;
      d.position.set(70 + (i % 3) * 45 + Math.cos(a) * rad, 26 + (i % 6) * 5 + Math.sin(a * 2) * 2, 45 + Math.sin(a) * rad);
      d.rotation.set(0, -a, 0.35, 'YXZ');
      d.scale.set(1, 1 + 2.5 * Math.sin(time * 6 + i * 1.7), 1);
      d.updateMatrix();
      this.gulls.setMatrixAt(i, d.matrix);
    }
    this.gulls.instanceMatrix.needsUpdate = true;
  }
}
