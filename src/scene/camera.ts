import * as THREE from 'three';
import type { SurferController } from '../surfer/surferController';
import { frontHeight, smooth, surfacePoint } from '../wave/waveSurface';

/** Câmera de perseguição: onda à esquerda, praia à direita. */
export class ChaseCamera {
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.15, 4000);
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private want = new THREE.Vector3();
  private wantLook = new THREE.Vector3();
  private fresh = true;
  private portrait = 0;
  private probe = { x: 0, y: 0, z: 0 };

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.portrait = Math.min(Math.max((1.3 - aspect) / 0.7, 0), 1);
    this.camera.fov = aspect < 0.8 ? 80 : aspect < 1.2 ? 66 : 56;
    this.camera.updateProjectionMatrix();
  }
  reset(): void { this.fresh = true; }

  follow(dt: number, s: SurferController, scale: number): void {
    const p = s.frame.p, H = s.wave.height, tube = s.tubeDepth, amp = s.wave.amp;
    if (s.zShift) { this.pos.z += s.zShift; this.look.z += s.zShift; }
    const dist = (5.2 * scale + H * 0.42) * (1 - tube * 0.45) * (1 + 0.25 * this.portrait);
    const lift = 1.7 * scale + 0.35;
    // Em ondas grandes a câmera fica mais baixa que o surfista, para a parede crescer na tela.
    const low = p.y * (1 - 0.32 * Math.min(H / 20, 1) * amp * (1 - tube));
    let side = (1.8 * scale + H * 0.4) * (1 - 0.9 * tube) * (0.4 + 0.6 * amp) * (1 - 0.5 * this.portrait);
    // Fora do tubo a câmera fica à frente do lábio, nunca dentro da água.
    let lipZ = -Infinity;
    for (let v = 6; v <= 9; v += 0.5) lipZ = Math.max(lipZ, surfacePoint(s.wave, -dist, v, this.probe).z);
    const clear = lipZ + 0.6 * scale + 0.12 * H - p.z;
    side += Math.max(clear - side, 0) * amp * smooth(4.5, 8, s.v) * (1 - smooth(0.1, 0.7, tube));
    // Fora do tubo, abre para a praia; dentro dele, olha para a saída.
    this.want.set(-dist, low + s.air * 0.55 + lift * (1 - 0.72 * tube), p.z + side);
    if (s.cycle.phase === 'saida') {
      // Ao cruzar a crista, a câmera sobe junto para não perder o surfista de vista.
      const crest = surfacePoint(s.wave, -dist, 5, this.probe).y + lift + H * 0.12;
      this.want.y += Math.max(crest - this.want.y, 0) * (1 - smooth(8, 12.5, s.v));
    }
    this.wantLook.set(dist * 0.9 + tube * 6, p.y + s.air * 0.7 + 0.9 * scale + H * 0.05 * amp, p.z + 0.12 * H * amp * (1 - tube));
    if (this.portrait) {
      // Tela estreita: gira a câmera até o surfista ficar a uns 9° do centro.
      const yaw = Math.max(Math.atan2(side, dist) - 0.16, 0);
      const z = p.z + side - Math.tan(yaw) * (this.wantLook.x + dist);
      this.wantLook.z += (z - this.wantLook.z) * this.portrait;
    }
    const k = this.fresh ? 1 : 1 - Math.exp(-dt * 4.5);
    this.pos.lerp(this.want, k); this.look.lerp(this.wantLook, k);
    this.fresh = false;
    if (tube < 0.3) this.pos.y = Math.max(this.pos.y, frontHeight(s.wave, this.pos.x, this.pos.z) + 0.8 * scale);
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
  }

  /** Vista do menu: passeio lento diante da praia. */
  menu(time: number, shoreZ: number): void {
    this.camera.position.set(0, 5.5 + Math.sin(time * 0.3) * 0.4, shoreZ - 46);
    this.camera.lookAt(46, 8, shoreZ + 22);
    this.fresh = true;
  }
}
