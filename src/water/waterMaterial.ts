import * as THREE from 'three';
import { HAZE, SKY_GLSL, SUN_DIR } from '../scene/sky';

export function createWaterMaterial(noise: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uNoise: { value: noise }, uSun: { value: SUN_DIR }, uHaze: { value: HAZE }, uTime: { value: 0 },
      uOffset: { value: new THREE.Vector2() }, uShore: { value: 150 }, uHeight: { value: 6 }, uFogDensity: { value: 0.0011 },
    },
    vertexShader: /* glsl */ `
      attribute vec2 aFlow; attribute vec2 aFoam;
      varying vec3 vPos; varying vec3 vN; varying vec2 vFlow; varying vec2 vFoam;
      void main(){
        vPos = position; vN = normal; vFlow = aFlow; vFoam = aFoam;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vPos; varying vec3 vN; varying vec2 vFlow; varying vec2 vFoam;
      uniform sampler2D uNoise; uniform vec3 uSun, uHaze; uniform vec2 uOffset;
      uniform float uTime, uShore, uHeight, uFogDensity;
      ${SKY_GLSL}
      void main(){
        vec2 uv = vFlow + uOffset;
        vec3 V = cameraPosition - vPos; float dist = length(V); V /= dist;
        vec3 N = normalize(vN);
        // Ondulações em três escalas; as finas somem com a distância.
        vec2 a = texture2D(uNoise, uv * 0.021 + uTime * vec2(0.006, 0.004)).rg - 0.5;
        vec2 b = texture2D(uNoise, uv * vec2(0.083, 0.061) - uTime * vec2(0.011, 0.017)).rg - 0.5;
        vec2 c = texture2D(uNoise, uv.yx * 0.27 + uTime * vec2(0.03, 0.02)).rg - 0.5;
        vec2 e = texture2D(uNoise, uv * 0.71 - uTime * vec2(0.05, 0.08)).rg - 0.5;
        vec2 rip = a * 0.55 + b * 0.6 * exp(-dist * 0.004) + c * 0.55 * exp(-dist * 0.018) + e * 0.4 * exp(-dist * 0.05);
        vec3 T = normalize(vec3(1.0, 0.0, 0.0) - N * N.x);
        vec3 Bt = cross(N, T);
        vec3 n = normalize(N + (T * rip.x + Bt * rip.y) * 0.62);
        float facing = dot(n, V);
        if (facing < 0.03) n = normalize(n + V * (0.03 - facing));

        float rise = clamp(vPos.y / uHeight, 0.0, 1.1);
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
        vec3 R = reflect(-V, n); R.y = abs(R.y);
        vec3 refl = skyColor(R, uSun);

        // Cor do corpo da água: azul profundo, turquesa onde a onda é fina e no raso.
        float toShore = uShore - vPos.z;
        float shallow = exp(-max(toShore, 0.0) * 0.022);
        vec3 deep = vec3(0.003, 0.055, 0.11), mid = vec3(0.006, 0.17, 0.23), glow = vec3(0.07, 0.62, 0.52);
        vec3 body = mix(deep, mid, 0.35 + 0.65 * max(dot(n, V), 0.0) * smoothstep(0.0, 0.6, rise + 0.2));
        float back = pow(max(dot(-V, normalize(uSun * vec3(1.0, 0.2, 1.0))), 0.0), 2.0);
        float thin = smoothstep(0.25, 1.0, rise) * smoothstep(0.75, 0.0, N.y);
        body += glow * thin * (0.16 + 0.8 * back) * (0.75 + (a.x + b.x + c.x * 0.6) * 1.1);
        body += glow * 0.12 * max(rip.y + 0.25, 0.0) * smoothstep(0.02, 0.3, rise);
        body = mix(body, vec3(0.10, 0.52, 0.50), shallow * 0.75);
        body = mix(body, vec3(0.62, 0.52, 0.36), smoothstep(16.0, 0.0, toShore) * 0.7);

        vec3 col = mix(body, refl, fres * 0.8);
        float spec = max(dot(R, uSun), 0.0);
        col += vec3(1.0, 0.78, 0.5) * (pow(spec, 350.0) * 5.0 + pow(spec, 40.0) * 0.22);

        // Espuma: rede fina quando há pouca, massa branca quando há muita.
        float web = texture2D(uNoise, uv * 0.085).b * 0.6 + texture2D(uNoise, uv * 0.23 + a * 0.05).b * 0.4;
        float puff = texture2D(uNoise, uv * 0.11 + uTime * 0.02).a * 0.5 + texture2D(uNoise, uv * 0.41 - uTime * 0.03).a * 0.5;
        float amount = vFoam.x;
        float swash = toShore + sin(vPos.x * 0.06 + uTime * 0.5) * 3.0 + (puff - 0.5) * 12.0;
        float line = fract(swash / 24.0 + uTime * 0.055);
        amount += smoothstep(0.80, 0.97, line) * smoothstep(1.0, 0.985, line) * smoothstep(60.0, 8.0, toShore) * 0.75;
        amount += smoothstep(7.0, 1.0, swash) * 0.8;
        float grain = texture2D(uNoise, uv * 1.3).a - 0.5;
        float foam = smoothstep(1.06 - amount, 1.24 - amount, web * 0.78 + puff * 0.22 + grain * 0.28) * (0.75 + grain);
        foam = max(foam, smoothstep(0.72, 1.0, amount) * (0.55 + 0.45 * smoothstep(0.35, 0.55, puff)));
        float light = 0.5 + 0.5 * dot(normalize(N + vec3(rip.x, puff - 0.5, rip.y) * 1.1), normalize(uSun + vec3(0.0, 0.7, 0.3)));
        vec3 foamCol = mix(vec3(0.42, 0.58, 0.66), vec3(1.0, 0.95, 0.88), smoothstep(0.35, 0.95, light + (puff - 0.5) * 0.5));
        col = mix(col, foamCol, clamp(foam, 0.0, 1.0) * 0.95);

        // Sombra suave dentro do tubo.
        col *= 1.0 - vFoam.y * 0.35;
        col = mix(uHaze, col, exp(-pow(dist * uFogDensity, 1.4)));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
