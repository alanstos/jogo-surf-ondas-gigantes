import * as THREE from 'three';
import { surfaceFrame, makeFrame, type WaveParams } from '../wave/waveSurface';

const N = 48;
/** Rastro da prancha: fita de espuma presa à superfície, que sobe com a água. */
export class Wake {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private pts: { travel: number; v: number; age: number; on: boolean }[] = [];
  private frame = makeFrame();
  private pos = new Float32Array(N * 6);
  private uv = new Float32Array(N * 6);

  constructor(noise: THREE.Texture) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aData', new THREE.BufferAttribute(this.uv, 3).setUsage(THREE.DynamicDrawUsage));
    const idx: number[] = [];
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, side: THREE.DoubleSide, uniforms: { uNoise: { value: noise } },
      vertexShader: `attribute vec3 aData; varying vec3 vD; void main(){ vD = aData; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vD; uniform sampler2D uNoise;
        void main(){
          float n = texture2D(uNoise, vec2(vD.x * 0.16, vD.y * 0.35)).b * 0.5 + texture2D(uNoise, vec2(vD.x * 0.4, vD.y * 0.6)).a * 0.5;
          float edge = 1.0 - pow(abs(vD.y), 3.0);
          float a = smoothstep(0.75 - vD.z * 0.6, 1.0 - vD.z * 0.5, n * edge + 0.12 * vD.z) * vD.z;
          gl_FragColor = vec4(vec3(0.95, 0.97, 0.96), a * 0.9);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  clear(): void { this.pts.length = 0; }

  update(dt: number, wave: WaveParams, travel: number, v: number, onWater: boolean, width: number): void {
    for (const p of this.pts) { p.age += dt; p.v = Math.max(p.v - dt * 0.9, 0); }
    const head = this.pts[0];
    if (!head || Math.abs(travel - head.travel) + Math.abs(v - head.v) * wave.height * 0.25 > width * 0.7) {
      this.pts.unshift({ travel, v, age: 0, on: onWater });
      if (this.pts.length > N - 1) this.pts.pop();
    }
    const last = this.pts.length - 1;
    for (let i = 0; i < N; i++) {
      const p = i === 0 ? { travel, v, age: 0, on: onWater } : this.pts[Math.min(i - 1, last)];
      const f = surfaceFrame(wave, p.travel - travel, p.v, this.frame);
      const w = width * (0.45 + p.age * 0.9);
      const alive = p.on ? Math.max(1 - p.age / 2.6, 0) * (1 - i / N) : 0;
      for (let s = 0; s < 2; s++) {
        const k = (i * 2 + s) * 3, side = s ? 1 : -1;
        this.pos[k] = f.p.x + f.n.x * 0.14 * width + f.tu.x * w * side;
        this.pos[k + 1] = f.p.y + f.n.y * 0.14 * width + f.tu.y * w * side;
        this.pos[k + 2] = f.p.z + f.n.z * 0.14 * width + f.tu.z * w * side;
        this.uv[k] = p.travel; this.uv[k + 1] = side; this.uv[k + 2] = alive;
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.aData.needsUpdate = true;
  }
}
