// =====================================================================
//  3D-Stadt · Wasser für den Kesselsee
//  Wellen (Summe von Sinuswellen), Spiegelung des Himmels nach Fresnel,
//  Sonnenglitzern, Lichtreflexe der Laternen bei Nacht, Ringe um die Enten.
//  quality 1 = mehr Wellen (Grafikstufe „Hoch“), 0 = sparsam
// =====================================================================
import { ShaderMaterial, Color, Vector3, Vector2 } from "three";

export function makeWaterMaterial(quality = 0) {
  return new ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      skyTop: { value: new Color("#4a8ad0") },
      skyBottom: { value: new Color("#d3e8f8") },
      sunDir: { value: new Vector3(0.4, 0.8, 0.3) },
      sunStrength: { value: 1 },
      night: { value: 0 },
      deep: { value: new Color("#1d4f73") },
      shallow: { value: new Color("#3f8cab") },
      center: { value: new Vector2(0, 63) },
      radius: { value: 13 },
      ducks: { value: [new Vector2(), new Vector2(), new Vector2(), new Vector2()] },
    },
    defines: { HQ: quality ? 1 : 0 },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform float time; uniform vec3 skyTop; uniform vec3 skyBottom; uniform vec3 sunDir; uniform float sunStrength;
      uniform float night; uniform vec3 deep; uniform vec3 shallow; uniform vec2 center; uniform float radius; uniform vec2 ducks[4];
      varying vec3 vWorld;
      vec2 wave(vec2 p, vec2 d, float f, float sp, float a) {
        float ph = dot(p, d) * f + time * sp;
        return d * cos(ph) * a * f;
      }
      void main() {
        vec2 p = vWorld.xz;
        vec2 g = wave(p, normalize(vec2(1.0, 0.3)), 0.9, 1.6, 0.035) + wave(p, normalize(vec2(-0.4, 1.0)), 1.7, 2.3, 0.02);
        #if HQ == 1
          g += wave(p, normalize(vec2(0.7, -0.8)), 3.1, 3.1, 0.01) + wave(p, normalize(vec2(-1.0, -0.2)), 5.3, 4.2, 0.005);
        #endif
        // Ringe um die Enten
        for (int i = 0; i < 4; i++) {
          vec2 dd = p - ducks[i];
          float r = length(dd);
          float ring = sin(r * 9.0 - time * 5.0) * exp(-r * 1.6) * 0.08;
          g += (r > 0.001 ? dd / r : vec2(0.0)) * ring;
        }
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 v = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
        vec3 r = reflect(-v, n);
        vec3 sky = mix(skyBottom, skyTop, clamp(r.y, 0.0, 1.0));
        float dEdge = length(p - center) / radius;
        vec3 base = mix(deep, shallow, smoothstep(0.55, 1.0, dEdge));
        base *= mix(1.0, 0.25, night);
        vec3 col = mix(base, sky, 0.18 + 0.7 * fres);
        // Sonnenglitzern
        float spec = pow(max(dot(r, normalize(sunDir)), 0.0), 180.0) * sunStrength;
        col += vec3(1.0, 0.93, 0.78) * spec * 1.6;
        // nachts: warmes Laternenlicht als Glitzern am Ufer
        float lamp = smoothstep(0.82, 1.0, dEdge) * (0.5 + 0.5 * sin(p.x * 4.0 + time * 2.0) * sin(p.y * 3.0 - time * 1.5));
        col += vec3(1.0, 0.75, 0.4) * lamp * night * 0.22;
        // Uferlinie etwas heller (flaches Wasser, Schaum)
        col = mix(col, vec3(0.85, 0.9, 0.92), smoothstep(0.965, 1.0, dEdge) * 0.35 * (1.0 - night));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function updateWater(mat, { t, sky, night, ducks }) {
  const u = mat.uniforms;
  u.time.value = t;
  if (sky) {
    u.skyTop.value.copy(sky.top);
    u.skyBottom.value.copy(sky.bottom);
    u.sunDir.value.copy(sky.sunDir);
    u.sunStrength.value = sky.mat?.uniforms?.sunStrength?.value ?? 1;
  }
  u.night.value = night;
  if (ducks) ducks.forEach((d, i) => i < 4 && u.ducks.value[i].set(d.g.position.x, d.g.position.z));
}
