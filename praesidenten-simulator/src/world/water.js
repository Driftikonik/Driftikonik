// =====================================================================
//  3D-Stadt · Wasser für den Kesselsee
//  Wellen (Summe von Sinuswellen), Spiegelung des Himmels nach Fresnel,
//  Sonnenglitzern, Lichtreflexe der Laternen bei Nacht, Ringe um die Enten.
//  quality 1 = mehr Wellen (Grafikstufe „Hoch“), 0 = sparsam
// =====================================================================
import { ShaderMaterial, Color, Vector3, Vector2, MeshPhysicalMaterial, MeshStandardMaterial } from "three";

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

// PBR-Wasser (Hoch/Mittel): echte Umgebungs-Spiegelung, Sonnenreflex und Schatten,
// Wellen-Normalen im Shader, flaches Ufer heller, Ringe um die Enten
// refl (nur „hoch“ am Desktop): { texture, matrix } eines Reflector-Spiegelbilds – der See
// spiegelt dann Ufer, Bäume und Häuser statt nur den dunstigen Himmel
export function makeWaterPBR(quality = 1, refl = null) {
  const u = { time: { value: 0 }, night: { value: 0 }, center: { value: new Vector2(0, 63) }, radius: { value: 13 }, ducks: { value: [new Vector2(), new Vector2(), new Vector2(), new Vector2()] } };
  if (refl) Object.assign(u, { tReflect: { value: refl.texture }, uReflMat: { value: refl.matrix } });
  const m = new MeshPhysicalMaterial({ color: "#1d4a5e", roughness: 0.04, metalness: 0, ior: 1.33, reflectivity: 0.6, envMapIntensity: 1.3 });
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;" + (refl ? "\nuniform mat4 uReflMat; varying vec4 vReflUv;" : ""))
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;" + (refl ? "\nvReflUv = uReflMat * vec4(transformed, 1.0);" : ""));
    if (refl)
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform sampler2D tReflect; varying vec4 vReflUv;")
        .replace(
          "#include <opaque_fragment>",
          `// Spiegelbild, von den Wellen verzerrt, nach Fresnel eingemischt (flach: viel, steil: wenig)
          vec2 ruv = vReflUv.xy / vReflUv.w + g * 0.22;
          vec3 refl = texture2D(tReflect, ruv).rgb;
          float cosT = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
          float fres = clamp(0.06 + 0.94 * pow(1.0 - cosT, 4.0), 0.0, 1.0);
          outgoingLight = mix(outgoingLight, refl * vec3(0.86, 0.93, 0.95), fres * 0.92);
          #include <opaque_fragment>`
        );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vWPos; uniform float time; uniform float night; uniform vec2 center; uniform float radius; uniform vec2 ducks[4];
        vec2 wave(vec2 p, vec2 d, float f, float sp, float a) { float ph = dot(p, d) * f + time * sp; return d * cos(ph) * a * f; }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float dEdge = length(vWPos.xz - center) / radius;
        // Wasser streut kaum Licht zurück: tief fast schwarz-grün, am flachen Ufer etwas Sandton
        diffuseColor.rgb = mix(vec3(0.012, 0.04, 0.05), vec3(0.09, 0.14, 0.12), smoothstep(0.72, 1.0, dEdge));
        diffuseColor.rgb *= mix(1.0, 0.3, night);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec2 p = vWPos.xz;
        vec2 g = wave(p, normalize(vec2(1.0, 0.3)), 0.9, 1.6, 0.03) + wave(p, normalize(vec2(-0.4, 1.0)), 1.7, 2.3, 0.018);
        ${quality ? "g += wave(p, normalize(vec2(0.7, -0.8)), 3.1, 3.1, 0.009) + wave(p, normalize(vec2(-1.0, -0.2)), 5.3, 4.2, 0.005) + wave(p, normalize(vec2(0.2, 1.0)), 8.7, 5.5, 0.0025);" : ""}
        for (int i = 0; i < 4; i++) { vec2 dd = p - ducks[i]; float r = length(dd); float ring = sin(r * 9.0 - time * 5.0) * exp(-r * 1.6) * 0.06; g += (r > 0.001 ? dd / r : vec2(0.0)) * ring; }
        vec3 wn = normalize(vec3(-g.x, 1.0, -g.y));
        normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);`);
  };
  m.customProgramCacheKey = () => "wasser" + quality + (refl ? "-spiegel" : "");
  return m;
}
export function updateWaterPBR(mat, { t, ducks, night = 0 }) {
  const u = mat.userData.u;
  u.time.value = t;
  // nachts spiegelt der See vor allem Mond und Laternen, nicht den hellen Himmel
  u.night.value = night;
  mat.envMapIntensity = 1.3 - night * 0.9;
  if (ducks) ducks.forEach((d, i) => i < 4 && u.ducks.value[i].set(d.g.position.x, d.g.position.z));
}

// Brunnenwasser (seit 2.8): flaches, klares Wasser über hellem Steingrund. Lichtnetz (Kaustik) am Grund,
// Wellenringe und Schaum dort, wo der Wasservorhang bzw. die Fontäne auftrifft (Radius rI), zum Rand hin
// dunkler (Schatten der Beckenwand). Nachts leuchten Unterwasserscheinwerfer das Wasser von unten an.
// Koordinaten: lokale Ebene der CircleGeometry (vor der Drehung), also unabhängig von der Lage des Brunnens.
export function makeFountainWater(rI, rOut, quality = 1) {
  const u = { time: { value: 0 }, night: { value: 0 }, rI: { value: rI }, rOut: { value: rOut } };
  const m = new MeshStandardMaterial({ color: "#ffffff", roughness: 0.06, metalness: 0, envMapIntensity: 1.25 });
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vLP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLP = position.xy;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec2 vLP; uniform float time; uniform float night; uniform float rI; uniform float rOut;
        float fwHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float fwNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(fwHash(i), fwHash(i + vec2(1.0, 0.0)), f.x), mix(fwHash(i + vec2(0.0, 1.0)), fwHash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        // Lichtnetz: zwei verzerrte, gegeneinander gedrehte Linienscharen (kein regelmäßiges Gitter)
        float fwCaustic(vec2 p, float t) {
          vec2 q = p;
          for (int i = 0; i < 3; i++) q += 0.55 * vec2(sin(q.y * 1.37 + t * 0.9 + float(i) * 1.7), sin(q.x * 1.21 - t * 0.7 + float(i) * 2.3));
          vec2 w = mat2(0.6, -0.8, 0.8, 0.6) * q * 1.31 + vec2(sin(t * 0.5), cos(t * 0.4));
          float a = pow(1.0 - abs(sin(q.x * 2.2 + sin(q.y * 0.9))), 9.0);
          float b = pow(1.0 - abs(sin(w.y * 2.0 + sin(w.x * 1.1 + t * 0.6))), 9.0);
          return (a + b) * 0.7;
        }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float fr = length(vLP);
        float fd = fr - rI;
        float fang = atan(vLP.y, vLP.x);
        // heller Steingrund durch 40 cm Wasser, am Rand im Schatten der Wand
        vec3 fcol = mix(vec3(0.15, 0.2, 0.18), vec3(0.06, 0.085, 0.085), smoothstep(rOut - 0.55, rOut, fr));
        ${quality ? "fcol += vec3(0.05, 0.06, 0.052) * fwCaustic(vLP * 2.4, time) * (1.0 - night) * (1.0 - smoothstep(rOut - 0.5, rOut, fr));" : ""}
        // Schaum, wo das Wasser auftrifft: aufgewühlt, in Flecken
        float fn = fwNoise(vLP * 9.0 + vec2(time * 0.7, -time * 0.5)) * 0.6 + fwNoise(vLP * 23.0 - time * 1.3) * 0.4;
        float foam = exp(-pow(fd / 0.18, 2.0)) * smoothstep(0.3, 0.75, fn + 0.12);
        fcol = mix(fcol, vec3(0.86, 0.9, 0.9), clamp(foam, 0.0, 1.0) * 0.62);
        diffuseColor.rgb = fcol * mix(1.0, 0.35, night);`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        // Unterwasserscheinwerfer: warmes Licht um die Mitte und im Schaum
        totalEmissiveRadiance += vec3(1.0, 0.86, 0.62) * night * (0.16 * exp(-pow((fr - rI * 0.8) / (rI * 0.4), 2.0)) + 0.38 * clamp(foam, 0.0, 1.0));`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec2 fdir = fr > 0.001 ? vLP / fr : vec2(0.0);
        // Wellenringe laufen vom Auftreffkreis nach innen und außen
        float fring = cos(abs(fd) * 15.0 - time * 7.5) * exp(-abs(fd) * 1.6) * 0.07;
        vec2 fg = fdir * sign(fd) * fring;
        fg += vec2(sin(vLP.x * 5.0 + time * 1.7 + vLP.y * 2.0), cos(vLP.y * 6.0 - time * 1.9)) * 0.012;
        fg += (vec2(fwNoise(vLP * 14.0 + time * 2.0), fwNoise(vLP * 14.0 - time * 2.0 + 5.0)) - 0.5) * 0.14 * exp(-pow(fd / 0.22, 2.0));
        // Ebene liegt gedreht (−90° um x): lokales y zeigt in Welt −z
        vec3 fwn = normalize(vec3(-fg.x, 1.0, fg.y));
        normal = normalize((viewMatrix * vec4(fwn, 0.0)).xyz);`);
  };
  m.customProgramCacheKey = () => "brunnenwasser" + quality;
  return m;
}
export function updateFountainWater(mat, t, night) {
  mat.userData.u.time.value = t;
  mat.userData.u.night.value = night;
  mat.envMapIntensity = 1.25 - night * 0.85;
}
