import * as THREE from 'three';
import type { BoardId } from '../game/config';
import { createBoard } from './boards';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

/** Surfista articulado: os pés ficam presos à prancha e joelhos e cotovelos são calculados. */
export class SurferModel {
  readonly root = new THREE.Group();
  private board: THREE.Group;
  private body = new THREE.Group();
  private limbs: { mesh: THREE.Mesh; len: number }[] = [];
  private torso: THREE.Mesh;
  private hips: THREE.Mesh;
  private head = new THREE.Group();
  /** Rotação do corpo em torno do eixo da prancha (rad). */
  tilt = 0;
  private a = V(); private b = V(); private c = V();

  constructor(board: BoardId) {
    const skin = new THREE.MeshStandardMaterial({ color: '#b9774c', roughness: 0.65 });
    const suit = new THREE.MeshStandardMaterial({ color: '#17324d', roughness: 0.6 });
    const shorts = new THREE.MeshStandardMaterial({ color: '#ffb52e', roughness: 0.7 });
    this.board = createBoard(board);
    this.root.add(this.board, this.body);
    const limb = (r1: number, r2: number, len: number, m: THREE.Material) => {
      const g = new THREE.CylinderGeometry(r2, r1, len, 9);
      const mesh = new THREE.Mesh(g, m);
      for (const [y, r] of [[-len / 2, r1], [len / 2, r2]]) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(r, 9, 7), m); s.position.y = y; mesh.add(s);
      }
      this.body.add(mesh); this.limbs.push({ mesh, len });
    };
    // Ordem: coxa, canela, braço, antebraço; lado de trás e da frente.
    for (let i = 0; i < 2; i++) {
      limb(0.1, 0.075, 0.44, shorts); limb(0.068, 0.045, 0.44, skin);
      limb(0.055, 0.045, 0.3, suit); limb(0.043, 0.034, 0.3, skin);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6).scale(0.75, 0.5, 1.7), skin);
      foot.position.set(i ? 0.42 : -0.5, 0.085, 0);
      this.body.add(foot);
    }
    this.torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.32, 5, 12).scale(1.2, 1, 0.8), suit);
    this.hips = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 9).scale(1.1, 0.85, 0.95), shorts);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 11).scale(0.92, 1.12, 1), skin);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.128, 14, 9, 0, Math.PI * 2, 0, 1.75).scale(0.95, 1.05, 1.02), new THREE.MeshStandardMaterial({ color: '#3a2314', roughness: 0.9 }));
    hair.position.set(-0.018, 0.022, 0); hair.rotation.z = 0.35;
    this.head.add(face, hair);
    this.body.add(this.torso, this.hips, this.head);
  }

  setBoard(id: BoardId): void {
    this.root.remove(this.board);
    this.board = createBoard(id);
    this.root.add(this.board);
  }

  private bone(i: number, from: THREE.Vector3, to: THREE.Vector3): void {
    const { mesh, len } = this.limbs[i], d = this.c.subVectors(to, from), l = d.length() || 1e-4;
    mesh.position.copy(from).addScaledVector(d, 0.5);
    mesh.quaternion.setFromUnitVectors(UP, d.divideScalar(l));
    mesh.scale.y = l / len;
  }
  /** Junta de dois ossos: dobra na direção de `hint`. */
  private joint(i: number, from: THREE.Vector3, to: THREE.Vector3, bone: number, hint: THREE.Vector3): void {
    const d = this.a.subVectors(to, from), l = Math.min(d.length(), bone * 1.98);
    d.normalize();
    const side = hint.clone().addScaledVector(d, -hint.dot(d)).normalize();
    const mid = this.b.copy(from).addScaledVector(d, l / 2).addScaledVector(side, Math.sqrt(bone * bone - (l * l) / 4)).clone();
    this.bone(i, from, mid); this.bone(i + 1, mid, to);
  }

  /** crouch 0–1; lean −1 (vira para baixo) a 1 (vira para cima); grab 0–1 segura a borda. */
  pose(crouch: number, lean: number, grab: number, time: number): void {
    this.body.rotation.x = this.tilt;
    const bob = Math.sin(time * 2.3) * 0.012;
    const hip = V(-0.06 - crouch * 0.06, 0.92 - crouch * 0.4 + bob, lean * -0.1 + crouch * 0.1);
    const chest = V(hip.x + 0.1 + crouch * 0.16, hip.y + 0.46 - crouch * 0.09, hip.z - crouch * 0.24 - lean * 0.16);
    const dir = chest.clone().sub(hip).normalize();
    this.hips.position.copy(hip);
    this.torso.position.copy(hip).addScaledVector(dir, 0.27);
    this.torso.quaternion.setFromUnitVectors(UP, dir);
    this.head.position.copy(chest).addScaledVector(dir, 0.13).add(V(0.05, 0.1, 0));
    this.head.rotation.set(0, lean * 0.4, -0.05);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, o = i * 4;
      this.joint(o, hip.clone().add(V(s * 0.09, -0.04, 0)), V(i ? 0.42 : -0.5, 0.12, 0), 0.45, V(s * 0.35, 0, -1));
      const sh = chest.clone().addScaledVector(dir, -0.03).add(V(s * 0.17, 0, 0));
      const free = i
        ? V(sh.x + 0.32, sh.y + 0.04 + lean * 0.14 + bob * 3, sh.z - 0.4)
        : V(sh.x - 0.22, sh.y + 0.13 - lean * 0.16 - bob * 3, sh.z + 0.46);
      if (i) free.lerp(V(0.22, 0.1, -0.27), grab);
      this.joint(o + 2, sh, free, 0.31, V(0, -1, 0.35));
    }
  }
}
