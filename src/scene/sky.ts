import * as THREE from 'three';

// Sol baixo, sobre o mar e à frente: deixa a crista translúcida e ilumina a praia.
export const SUN_DIR = new THREE.Vector3(0.74, 0.3, -0.5).normalize();
export const HAZE = new THREE.Color('#f7bf8c');

/** Cor do céu em GLSL, usada pelo domo e pelo reflexo da água. */
export const SKY_GLSL = /* glsl */ `
vec3 skyColor(vec3 d, vec3 sun) {
  float h = max(d.y, 0.0);
  vec3 c = mix(vec3(0.95, 0.50, 0.24), vec3(0.42, 0.60, 0.76), smoothstep(0.0, 0.26, h));
  c = mix(c, vec3(0.06, 0.25, 0.56), smoothstep(0.12, 0.7, h));
  float s = max(dot(d, sun), 0.0);
  c += vec3(1.0, 0.55, 0.22) * (pow(s, 6.0) * 0.28 + pow(s, 60.0) * 0.35);
  return c;
}`;

export function createSky(noise: THREE.Texture): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uSun: { value: SUN_DIR }, uNoise: { value: noise }, uTime: { value: 0 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir; uniform vec3 uSun; uniform sampler2D uNoise; uniform float uTime;
      ${SKY_GLSL}
      void main(){
        vec3 d = normalize(vDir);
        vec3 c = skyColor(d, uSun);
        float s = dot(d, uSun);
        c += vec3(1.0, 0.86, 0.6) * smoothstep(0.9989, 0.9994, s) * 1.6;
        // Nuvens projetadas em um plano alto.
        vec2 uv = d.xz / (max(d.y, 0.0) + 0.16);
        float n = texture2D(uNoise, uv * 0.11 + uTime * 0.0009).a * 0.65 + texture2D(uNoise, uv * vec2(0.31, 0.37) - uTime * 0.0006).a * 0.35;
        float cl = smoothstep(0.52, 0.72, n) * smoothstep(0.03, 0.2, d.y);
        vec3 cc = mix(vec3(1.0, 0.80, 0.66), vec3(1.0, 0.96, 0.92), smoothstep(0.6, 0.8, n)) + vec3(0.4, 0.2, 0.05) * pow(max(s, 0.0), 8.0);
        c = mix(c, cc, cl * 0.75);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), mat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}
