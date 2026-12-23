import * as THREE from 'three';
import type { BoardId } from '../game/config';

export const BOARDS: Record<BoardId, { label: string; hint: string }> = {
  porDoSol: { label: 'Pôr do sol', hint: 'Coral e amarelo, com listras' },
  oceano: { label: 'Oceano', hint: 'Turquesa e branco, com ondas' },
};
export const BOARD_LENGTH = 2.3;

function artwork(id: BoardId): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 160;
  const g = c.getContext('2d')!;
  if (id === 'porDoSol') {
    const grad = g.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, '#ff3f5e'); grad.addColorStop(0.55, '#ff7a45'); grad.addColorStop(1, '#ffd24a');
    g.fillStyle = grad; g.fillRect(0, 0, 512, 160);
    g.fillStyle = '#fff4d8';
    for (const [x, w] of [[90, 26], [130, 14], [156, 7]]) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w + 60, 160); g.lineTo(x + 60, 160); g.fill();
    }
    g.beginPath(); g.arc(355, 80, 36, 0, 7); g.fill();
    g.fillStyle = '#ff5a4d'; g.beginPath(); g.arc(355, 80, 26, 0, 7); g.fill();
  } else {
    g.fillStyle = '#f6fffc'; g.fillRect(0, 0, 512, 160);
    ['#0b5c8a', '#12a3ad', '#5fd9cc'].forEach((col, i) => {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, 160);
      const top = 52 + i * 34;
      g.lineTo(0, top);
      for (let x = 0; x <= 512; x += 8) g.lineTo(x, top + Math.sin(x * 0.027 + i * 0.9) * 17);
      g.lineTo(512, 160); g.fill();
    });
    g.fillStyle = '#0b5c8a'; g.fillRect(0, 0, 512, 12);
  }
  g.fillStyle = 'rgba(40,30,30,.35)'; g.fillRect(0, 78, 512, 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Prancha com bico para +x e deck para +y. */
export function createBoard(id: BoardId): THREE.Group {
  const L = BOARD_LENGTH, NX = 28, NA = 14;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= NX; i++) {
    const t = i / NX, x = (t - 0.5) * L;
    const half = 0.285 * Math.pow(Math.max(Math.sin(Math.PI * Math.min(t * 0.86 + 0.14, 1)), 0), 0.62) * (t < 0.06 ? 0.55 + t * 7.5 : 1);
    const thick = 0.038 * Math.pow(Math.max(Math.sin(Math.PI * (t * 0.94 + 0.03)), 0), 0.5);
    const rocker = 0.2 * Math.max(t - 0.55, 0) ** 2 * 4 * 0.45 + 0.05 * Math.max(0.25 - t, 0);
    for (let j = 0; j <= NA; j++) {
      const a = (j / NA) * Math.PI * 2, z = Math.cos(a) * half;
      pos.push(x, rocker + Math.sin(a) * thick, z);
      uv.push(t, 0.5 + z / 0.6);
    }
  }
  for (let i = 0; i < NX; i++) for (let j = 0; j < NA; j++) {
    const a = i * (NA + 1) + j, b = a + NA + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const group = new THREE.Group();
  group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: artwork(id), roughness: 0.35, side: THREE.DoubleSide })));
  const finShape = new THREE.Shape().moveTo(0.1, 0).quadraticCurveTo(0, -0.12, -0.12, -0.17).quadraticCurveTo(-0.07, -0.07, -0.06, 0);
  const finGeo = new THREE.ShapeGeometry(finShape), finMat = new THREE.MeshStandardMaterial({ color: '#1d2b3a', side: THREE.DoubleSide });
  for (const [x, z] of [[-0.98, 0], [-0.82, 0.14], [-0.82, -0.14]]) {
    const f = new THREE.Mesh(finGeo, finMat); f.position.set(x, -0.01, z); group.add(f);
  }
  return group;
}
