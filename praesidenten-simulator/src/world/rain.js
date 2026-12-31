// =====================================================================
//  3D-Stadt · Regen
//  Echter Regen ist kein Vorhang aus gleich hellen weißen Strichen: Man
//  sieht die Tropfen vor allem dort, wo Licht auf sie fällt. Am Tag als
//  feine, unterschiedlich lange Schlieren, nachts fast nur im Schein der
//  Laternen und bei Blitzen. Direkt vor der Kamera sind sie zu nah und
//  verschwommen, in der Ferne gehen sie im Dunst unter.
//  Die Tropfen fallen jetzt auf der Grafikkarte (vorher schob der
//  Hauptprozessor jedes Bild 2600 Striche einzeln nach unten).
//  Spieleentwickler: Niyadim
// =====================================================================
import { BufferGeometry, Float32BufferAttribute, LineSegments, ShaderMaterial, AdditiveBlending, Vector3, Color, Group } from "three";

const BOX = 44, HGT = 30;

// Striche: je zwei Punkte mit gleichem Zufallswert, aEnd 0 oben, 1 unten (Tropfenkopf)
function streaks(n, lampIdx) {
  const seed = new Float32Array(n * 8), end = new Float32Array(n * 2), pos = new Float32Array(n * 6), lamp = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const s = [Math.random(), Math.random(), Math.random(), Math.random()];
    seed.set(s, i * 8);
    seed.set(s, i * 8 + 4);
    end[i * 2 + 1] = 1;
    if (lampIdx) lamp[i * 2] = lamp[i * 2 + 1] = i % 8;
  }
  const geom = new BufferGeometry();
  geom.setAttribute("position", new Float32BufferAttribute(pos, 3));
  geom.setAttribute("aSeed", new Float32BufferAttribute(seed, 4));
  geom.setAttribute("aEnd", new Float32BufferAttribute(end, 1));
  if (lampIdx) geom.setAttribute("aLamp", new Float32BufferAttribute(lamp, 1));
  return geom;
}

const VERT = `
  uniform float uT;
  uniform vec3 uCam;
  uniform vec3 uLamp[8];
  attribute vec4 aSeed;
  attribute float aEnd;
  #ifdef LAMPCLOUD
  attribute float aLamp;
  #endif
  varying float vA;
  varying float vEnd;
  varying vec3 vW;
  void main() {
    float speed = 22.0 + 6.0 * aSeed.w;
    float len = 0.25 + 0.4 * fract(aSeed.w * 7.13);
    #ifdef LAMPCLOUD
      // dichte Tropfenwolke im Lichtkegel einer Laterne: von knapp über dem Kopf bis 4,5 m darunter
      vec3 L = uLamp[int(aLamp + 0.5)];
      vec2 xz = L.xz + (aSeed.xy - 0.5) * 4.2;
      float y = L.y + 0.6 - mod(aSeed.z * 5.0 + uT * speed, 5.0);
    #else
      // Tropfen bleiben an ihrem Platz in der Welt; der Kasten um die Kamera wird nur umgelegt
      vec2 base = (aSeed.xy - 0.5) * ${BOX.toFixed(1)};
      vec2 xz = uCam.xz + mod(base - uCam.xz + ${(BOX / 2).toFixed(1)}, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
      float y = uCam.y - 8.0 + mod(aSeed.z * ${HGT.toFixed(1)} - uT * speed, ${HGT.toFixed(1)});
    #endif
    y -= aEnd * len;
    xz += vec2(0.035, 0.012) * aEnd * len;
    vW = vec3(xz.x, y, xz.y);
    vA = aSeed.w;
    vEnd = aEnd;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }`;
const FRAG = `
  uniform vec3 uCol;
  uniform vec3 uLamp[8];
  uniform float uLampK;
  uniform float uFlash;
  varying float vA;
  varying float vEnd;
  varying vec3 vW;
  void main() {
    if (vW.y < 0.0) discard;
    float d = distance(vW, cameraPosition);
    float a = (0.22 + 0.6 * fract(vA * 3.71)) * smoothstep(0.8, 3.0, d) * (1.0 - smoothstep(16.0, 30.0, d));
    a *= mix(0.25, 1.0, vEnd); // oben schwach, Tropfenkopf unten am hellsten
    vec3 c = uCol;
    #ifdef LAMPCLOUD
      a *= uLampK;
      c *= 0.0;
    #endif
    // Schein der Laternen: Tropfen in ihrer Nähe leuchten warm auf
    if (uLampK > 0.01)
      for (int i = 0; i < 8; i++) {
        vec3 dl = vW - uLamp[i];
        dl.y *= 0.55; // Lichtkegel nach unten länger
        c += vec3(1.0, 0.8, 0.52) * uLampK * 1.25 / (1.0 + dot(dl, dl) * 0.6);
      }
    c += vec3(0.75, 0.8, 0.95) * uFlash;
    gl_FragColor = vec4(c * a, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// n: Tropfen im Kasten um die Kamera, nl: Tropfen je Laterne
export function makeRain(n, lamps, nl = 120) {
  const uniforms = {
    uT: { value: 0 },
    uCam: { value: new Vector3() },
    uCol: { value: new Color(0.3, 0.34, 0.4) },
    uLamp: lamps?.p || { value: Array.from({ length: 8 }, () => new Vector3(0, -100, 0)) },
    uLampK: { value: 0 },
    uFlash: { value: 0 },
  };
  const mk = (geom, defines) => {
    const m = new LineSegments(geom, new ShaderMaterial({ uniforms, defines, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: AdditiveBlending }));
    m.frustumCulled = false;
    m.renderOrder = 5;
    return m;
  };
  const mesh = new Group();
  mesh.add(mk(streaks(n, false), {}));
  if (lamps?.p) mesh.add(mk(streaks(nl * 8, true), { LAMPCLOUD: "" }));
  const day = new Color(0.3, 0.34, 0.4), dusk = new Color(0.035, 0.04, 0.05);
  return {
    mesh,
    uniforms,
    // hemi: das Himmelslicht der Szene – die Tropfen sind so hell wie das Licht, das auf sie fällt
    update(t, camera, night, lampK, flash, hemi) {
      const u = uniforms;
      u.uT.value = t;
      u.uCam.value.copy(camera.position);
      if (hemi) u.uCol.value.copy(hemi.color).multiplyScalar(Math.min(0.45, hemi.intensity * 0.1));
      else u.uCol.value.copy(day).lerp(dusk, Math.min(1, night || 0));
      u.uLampK.value = lampK || 0;
      u.uFlash.value = flash || 0;
    },
  };
}
