import * as THREE from 'three';

const MAX = 1400;
/** Respingos e névoa: partículas recicladas em um único desenho. */
export class Spray {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Fração de partículas emitidas (qualidade). */
  density = 1;
  private pos = new Float32Array(MAX * 3);
  private look = new Float32Array(MAX * 2);
  private vel = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private span = new Float32Array(MAX).fill(1);
  private size = new Float32Array(MAX);
  private grav = new Float32Array(MAX);
  private next = 0;

  constructor(noise: THREE.Texture) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aLook', new THREE.BufferAttribute(this.look, 2).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSeed', new THREE.BufferAttribute(Float32Array.from({ length: MAX }, Math.random), 1));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uScale: { value: 500 }, uNoise: { value: noise } },
      vertexShader: `attribute vec2 aLook; attribute float aSeed; varying float vA; varying float vS; uniform float uScale;
        void main(){ vS = aSeed; vec4 m = viewMatrix * vec4(position, 1.0); vA = aLook.y * smoothstep(1.5, 6.0, -m.z);
          gl_PointSize = min(aLook.x * uScale / max(-m.z, 0.1), 220.0); gl_Position = projectionMatrix * m; }`,
      fragmentShader: `varying float vA; varying float vS; uniform sampler2D uNoise; void main(){
          float n = texture2D(uNoise, gl_PointCoord * 0.22 + vS).a, m = texture2D(uNoise, gl_PointCoord * 0.7 + vS).a;
          float d = length(gl_PointCoord - 0.5) * 2.0 + (n - 0.5) * 1.6 + (m - 0.5) * 0.9;
          float a = vA * smoothstep(0.75, 0.15, d) * smoothstep(1.0, 0.8, length(gl_PointCoord - 0.5) * 2.0); if (a < 0.004) discard;
          gl_FragColor = vec4(1.0, 0.96, 0.9, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
  }

  /** `count` pode ser fracionário: vira probabilidade. */
  emit(count: number, at: THREE.Vector3, spread: number, vel: THREE.Vector3, velSpread: number, size: number, span: number, gravity = 9): void {
    count *= this.density;
    const n = Math.floor(count) + (Math.random() < count % 1 ? 1 : 0);
    const r = () => Math.random() - 0.5;
    for (let j = 0; j < n; j++) {
      const i = this.next; this.next = (this.next + 1) % MAX;
      const k = i * 3;
      this.pos[k] = at.x + r() * spread; this.pos[k + 1] = at.y + r() * spread * 0.4; this.pos[k + 2] = at.z + r() * spread;
      this.vel[k] = vel.x + r() * velSpread; this.vel[k + 1] = vel.y + r() * velSpread; this.vel[k + 2] = vel.z + r() * velSpread;
      this.span[i] = this.life[i] = span * (0.6 + Math.random() * 0.7);
      this.size[i] = size * (0.5 + Math.random());
      this.grav[i] = gravity;
    }
  }

  clear(): void { this.life.fill(0); this.look.fill(0); }

  /** `scroll`: quanto o surfista avançou neste passo. */
  update(dt: number, scroll: number): void {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) { this.look[i * 2 + 1] = 0; continue; }
      const k = i * 3, t = (this.life[i] -= dt) / this.span[i];
      this.vel[k + 1] -= this.grav[i] * dt;
      this.pos[k] += this.vel[k] * dt - scroll;
      this.pos[k + 1] += this.vel[k + 1] * dt;
      this.pos[k + 2] += this.vel[k + 2] * dt;
      this.look[i * 2] = this.size[i] * (1.7 - t);
      this.look[i * 2 + 1] = Math.max(t, 0) * Math.min((1 - t) * 8, 1) * 0.55;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.aLook.needsUpdate = true;
  }
}
