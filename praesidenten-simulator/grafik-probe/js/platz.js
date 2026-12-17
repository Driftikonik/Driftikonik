// Szene "Rathausplatz": Spielfigur in der dritten Person, Passanten, Tag/Abend/Nacht.
import * as THREE from "three";
import { createRenderer, createComposer, loadSky, params, QUALITY, setStatus } from "./core.js";
import { buildCity } from "./city.js";
import { createPerson, clipsFor, AVATARS } from "./people.js";

// Lichtstimmungen: Himmel (Poly Haven), Helligkeit, Sonne/Mond, Nebel, Leuchten
export const MOODS = {
  tag: { sky: "kloofendal_48d_partly_cloudy_puresky_2k.hdr", bg: 1.0, env: 0.5, exp: 0.95, sun: 5.6, sunMaxY: 0.55, sunCol: 0xfff1e0, fog: [0xb9c6d6, 0.0028], bloom: [0.12, 0.6, 2.2], spot: 0, lamp: 0 },
  abend: { sky: "qwantani_dusk_2_puresky_2k.hdr", bg: 0.42, env: 0.45, exp: 1.0, sun: 0.9, sunCol: 0xffb98a, fog: [0x6f6a78, 0.0042], bloom: [0.5, 0.5, 1.1], spot: 1, lamp: 0.8 },
  nacht: { sky: "kloppenheim_02_puresky_2k.hdr", bg: 0.22, env: 0.25, exp: 1.15, sun: 0.35, sunCol: 0x9fb6ff, fog: [0x141a26, 0.005], bloom: [0.6, 0.5, 1.0], spot: 1, lamp: 1 },
};

export async function setupStimmung(renderer, scene, time) {
  const M = MOODS[time];

  setStatus("Himmel wird geladen …");
  const sky = await loadSky(renderer, "assets/sky/" + M.sky);
  scene.background = sky.background;
  scene.environment = sky.env;
  scene.environmentIntensity = M.env;
  scene.backgroundIntensity = M.bg;
  renderer.toneMappingExposure = M.exp;
  scene.fog = new THREE.FogExp2(M.fog[0], M.fog[1]);

  // Sonne / Mond aus der Richtung des hellsten Himmelspunkts
  const sun = new THREE.DirectionalLight(M.sunCol, M.sun);
  const dir = sky.sunDir.clone();
  if (dir.y < 0.12) dir.y = 0.12;
  dir.normalize();
  if (M.sunMaxY && dir.y > M.sunMaxY) { // etwas tiefere Sonne = laengere, sichtbare Schatten
    const h = Math.hypot(dir.x, dir.z), k = Math.sqrt(1 - M.sunMaxY ** 2) / h;
    dir.set(dir.x * k, M.sunMaxY, dir.z * k);
  }
  sun.position.copy(dir).multiplyScalar(120);
  sun.target.position.set(0, 0, -10);
  sun.castShadow = true;
  const sm = QUALITY === "hoch" ? 4096 : 2048;
  sun.shadow.mapSize.set(sm, sm);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 320 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  return { M, sky, sun };
}

export function addCityLights(scene, city, M, { n = QUALITY === "hoch" ? 12 : 6, fx = 0, fz = 6 } = {}) {
  // Laternenlicht (nur die naechsten bekommen echtes Licht)
  if (city.night > 0) {
    const sorted = city.lights.slice().sort((a, b) => Math.abs(a.z - fz) + Math.abs(a.x - fx) * 0.3 - (Math.abs(b.z - fz) + Math.abs(b.x - fx) * 0.3));
    for (const p of sorted.slice(0, n)) {
      const l = new THREE.PointLight(0xffb06a, 14 * M.lamp, 16, 1.8);
      l.position.copy(p);
      scene.add(l);
    }
    // Fassaden-Anstrahlung des Rathauses: von unten, warm, an jeder Saeule
    for (const x of city.rathaus.colXs) {
      const sp = new THREE.SpotLight(0xffcf94, 60 * M.spot, 22, 0.28, 0.8, 1.5);
      sp.position.set(x, 1.9, city.rathaus.colZ + 2.2);
      sp.target.position.set(x, 12, city.rathaus.colZ - 0.5);
      scene.add(sp, sp.target);
    }
    for (const sx of [-1, 1]) {
      const sp = new THREE.SpotLight(0xffd7a8, 140 * M.spot, 50, 0.5, 0.9, 1.5);
      sp.position.set(sx * 20, 0.3, city.rathaus.frontZ + 12);
      sp.target.position.set(sx * 21, 12, city.rathaus.frontZ);
      scene.add(sp, sp.target);
    }
    const domeL = new THREE.SpotLight(0xfff0d8, 180 * M.spot, 80, 0.22, 0.8, 1.3);
    domeL.position.set(0, 2, city.rathaus.frontZ + 34);
    domeL.target.position.set(0, city.rathaus.domeY + 8, city.rathaus.frontZ - 13);
    scene.add(domeL, domeL.target);
  }
}

export async function startPlatz() {
  const time = params.get("zeit") || "abend";
  const canvas = document.getElementById("c");
  const renderer = createRenderer(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 700);
  const { M, sky, sun } = await setupStimmung(renderer, scene, time);

  setStatus("Stadt wird gebaut …");
  const city = await buildCity(scene, { time });

  addCityLights(scene, city, M);

  setStatus("Menschen kommen …");
  // Spielfigur und Auswahl aus dem Editor
  const FIG = ["Business_Male_02", "Business_Male_01", "Business_Male_03", "Business_Female_01", "Business_Female_02"];
  const figur = FIG.includes(params.get("figur")) ? params.get("figur") : FIG[0];
  const heroClips = clipsFor(figur);
  const staerke = params.get("staerke") || "rhetorik";
  const FARBE = { blau: "#2f6fdb", rot: "#d23a3a", gruen: "#2f9e62", gelb: "#e0aa2e", lila: "#8a5cd6", tuerkis: "#18a8a3" };
  document.documentElement.style.setProperty("--partei", FARBE[params.get("farbe")] || FARBE.blau);
  const nameEl = document.getElementById("hud-name");
  if (nameEl) nameEl.textContent = (params.get("name") || (AVATARS[figur].sex === "f" ? "Alexandra Brandt" : "Alexander Brandt")).slice(0, 24);
  const werte = { geld: staerke === "wirtschaft" ? 4000 : 2450, beliebt: staerke === "volk" ? 18 : 12, plus: staerke === "rhetorik" ? 2 : 1 };
  const zeigeWerte = () => {
    document.getElementById("geld").textContent = werte.geld.toLocaleString("de-DE");
    document.getElementById("beliebt").textContent = werte.beliebt + " %";
  };
  zeigeWerte();
  const hero = await createPerson(figur, { hero: true });
  hero.root.position.set(0, 0, 9);
  hero.root.rotation.y = Math.PI; // Blick zum Rathaus
  scene.add(hero.root);
  await hero.play(heroClips.walk, { time: 0.35 });

  // Passanten
  const crowd = [
    { n: "Business_Female_01", x: -5.5, z: -6, ry: 0.3, a: "f_walk_neutral_01", t: 0.2 },
    { n: "Male_Adult_08", x: 4.2, z: -14, ry: Math.PI - 0.2, a: "m_walk_neutral_02", t: 0.7 },
    { n: "Business_Male_01", x: 9.0, z: 0.5, ry: -Math.PI / 2 + 0.3, a: "m_idle_neutral_02", t: 2.5 },
    { n: "Female_Adult_01", x: 8.2, z: 1.2, ry: Math.PI / 2 + 0.6, a: "f_idle_neutral_02", t: 1.0 },
    { n: "Business_Female_02", x: -2.8, z: -22, ry: Math.PI + 0.1, a: "f_walk_slow_01", t: 0.9 },
    { n: "Male_Adult_12", x: -9.5, z: 4, ry: 0.9, a: "m_walk_slow_01", t: 0.1 },
    { n: "Police_Male_01", x: 3.6, z: -29.5, ry: 0.15, a: "m_idle_neutral_01", t: 4 },
    { n: "Business_Male_03", x: -6.2, z: -31, ry: 0.4, a: "m_gestic_talk_neutral_01", t: 3 },
  ];
  const people = [hero];
  for (const c of crowd) if (c.n === figur) c.n = FIG.find((f) => f !== figur && !crowd.some((d) => d.n === f) && AVATARS[f].sex === AVATARS[figur].sex) || (AVATARS[figur].sex === "f" ? "Female_Adult_01" : "Male_Adult_08");
  for (const c of crowd) {
    const p = await createPerson(c.n);
    p.root.position.set(c.x, 0, c.z);
    p.root.rotation.y = c.ry;
    scene.add(p.root);
    await p.play(c.a, { time: c.t });
    p.walkSpeed = c.a.includes("walk") ? (c.a.includes("slow") ? 0.9 : 1.35) : 0;
    people.push(p);
  }

  // Kamera hinter der Figur
  const camOff = new THREE.Vector3(0.9, 2.15, 5.2);
  const look = new THREE.Vector3();
  function placeCamera() {
    const yaw = hero.root.rotation.y;
    const off = camOff.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw + Math.PI);
    camera.position.copy(hero.root.position).add(off);
    look.copy(hero.root.position).add(new THREE.Vector3(0, 1.7, 0)).add(new THREE.Vector3(0, 0, -8).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw + Math.PI));
    camera.lookAt(look);
  }
  placeCamera();

  const { composer } = createComposer(renderer, scene, camera, { ao: true, bloom: M.bloom });

  // Steuerung: Joystick (Touch) oder WASD/Pfeile
  const input = { x: 0, y: 0 };
  const keys = new Set();
  addEventListener("keydown", (e) => keys.add(e.key.toLowerCase()));
  addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
  const stick = document.getElementById("stick");
  const knob = stick?.querySelector("i");
  let sid = null, sc = null;
  stick?.addEventListener("pointerdown", (e) => { sid = e.pointerId; const r = stick.getBoundingClientRect(); sc = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; stick.setPointerCapture(sid); });
  stick?.addEventListener("pointermove", (e) => {
    if (e.pointerId !== sid) return;
    let dx = (e.clientX - sc.x) / 50, dy = (e.clientY - sc.y) / 50;
    const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    input.x = dx; input.y = dy; knob.style.transform = `translate(${dx * 30}px, ${dy * 30}px)`;
  });
  const endStick = () => { sid = null; input.x = input.y = 0; if (knob) knob.style.transform = ""; };
  stick?.addEventListener("pointerup", endStick);
  stick?.addEventListener("pointercancel", endStick);

  // ---------- Auftrag und Knoepfe ----------
  const ziel = new THREE.Vector3(0, 0, city.rathaus.frontZ + 9); // vor der Treppe zum Haupteingang
  const meldEl = document.getElementById("meldung");
  let meldTimer = 0;
  const melde = (html) => {
    meldEl.innerHTML = html; meldEl.classList.add("an");
    clearTimeout(meldTimer); meldTimer = setTimeout(() => meldEl.classList.remove("an"), 3200);
  };
  let geschafft = false;
  const zielEl = document.getElementById("auftrag-ziel");
  const zeigeAbstand = () => {
    if (geschafft) return;
    const d = Math.max(0, Math.round(hero.root.position.distanceTo(ziel)));
    zielEl.innerHTML = d <= 3 ? "<b>Du stehst am Eingang</b> · tippe auf „Rathaus betreten“" : `<b>${d} m</b> bis zum Haupteingang`;
  };
  zeigeAbstand();
  const SAETZE = ["„Viel Erfolg bei der Wahl!“", "„Endlich mal ein neues Gesicht.“", "„Kümmern Sie sich um bezahlbare Wohnungen!“", "„Mehr Busse in die Vororte, bitte.“", "„Ich höre mir Ihr Programm an.“", "„Der Platz hier braucht mehr Bänke.“"];
  let satz = 0;
  document.getElementById("sprechen").onclick = async () => {
    let best = null, bd = 3.5;
    for (const p of people) {
      if (p === hero) continue;
      const d = p.root.position.distanceTo(hero.root.position);
      if (d < bd) { bd = d; best = p; }
    }
    if (!best) { melde("Niemand in der Nähe. Geh näher an eine Person heran (unter 3,5 m)."); return; }
    if (best.gesprochen) { melde("Mit dieser Person hast du schon gesprochen."); return; }
    best.gesprochen = true;
    best.walkSpeed = 0;
    const dx = hero.root.position.x - best.root.position.x, dz = hero.root.position.z - best.root.position.z;
    best.root.rotation.y = Math.atan2(dx, dz); // zur Spielfigur drehen
    const c = clipsFor(best.name);
    await best.play(c.wave, { fade: 0.3 });
    setTimeout(() => best.play(c.idle, { fade: 0.5 }), 2600);
    werte.beliebt = Math.min(100, werte.beliebt + werte.plus);
    zeigeWerte();
    melde(`${SAETZE[satz++ % SAETZE.length]}<br><b>+${werte.plus} % Beliebtheit</b>`);
  };
  document.getElementById("betreten").onclick = () => {
    if (geschafft) { melde("Kapitel 1 ist geschafft. Mehr gibt es in dieser Grafik-Probe noch nicht."); return; }
    const d = Math.round(hero.root.position.distanceTo(ziel));
    if (d > 3) { melde(`Noch <b>${d} m</b> bis zum Eingang. Lauf mit dem Steuerkreis (oder W/A/S/D) hin.`); return; }
    geschafft = true;
    document.querySelector(".auftrag").classList.add("geschafft");
    document.getElementById("auftrag-kicker").textContent = "Kapitel 1 · geschafft";
    document.getElementById("auftrag-titel").textContent = "Kandidatur eingereicht!";
    zielEl.textContent = "Ende der Grafik-Probe";
    werte.beliebt = Math.min(100, werte.beliebt + 3);
    zeigeWerte();
    melde("<b>Kandidatur eingereicht!</b> Die Stadt kennt jetzt deinen Namen: +3 % Beliebtheit");
  };

  let walking = true; // erstes Bild: mitten im Schritt
  const clock = new THREE.Clock();
  const live = !params.has("foto");
  async function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    let ix = input.x, iy = input.y;
    if (keys.has("w") || keys.has("arrowup")) iy = -1;
    if (keys.has("s") || keys.has("arrowdown")) iy = 1;
    if (keys.has("a") || keys.has("arrowleft")) ix = -1;
    if (keys.has("d") || keys.has("arrowright")) ix = 1;
    const moving = Math.hypot(ix, iy) > 0.15;
    if (moving) {
      hero.root.rotation.y -= ix * dt * 1.8;
      const sp = -iy * 1.45;
      const fwd = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), hero.root.rotation.y);
      hero.root.position.addScaledVector(fwd, sp * dt);
      hero.root.position.x = THREE.MathUtils.clamp(hero.root.position.x, -17, 17);
      hero.root.position.z = THREE.MathUtils.clamp(hero.root.position.z, -31, 40);
    }
    if (moving !== walking) { walking = moving; hero.play(moving ? heroClips.walk : heroClips.idle, { fade: 0.25 }); }
    for (const p of people) {
      p.update(dt);
      if (p !== hero && p.walkSpeed) {
        const fwd = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), p.root.rotation.y);
        p.root.position.addScaledVector(fwd, p.walkSpeed * dt);
        if (Math.abs(p.root.position.z) > 34 || Math.abs(p.root.position.x) > 16) p.root.rotation.y += Math.PI;
      }
    }
    placeCamera();
    zeigeAbstand();
    composer.render(dt);
    const clockEl = document.getElementById("uhr");
    if (clockEl) clockEl.textContent = time === "tag" ? "10:42" : time === "abend" ? "19:18" : "22:05";
    if (live) requestAnimationFrame(frame);
  }
  const clockEl0 = document.getElementById("uhr");
  if (clockEl0) clockEl0.textContent = time === "tag" ? "10:42" : time === "abend" ? "19:18" : "22:05";
  setStatus(null);
  window.__spiel = { hero, people, werte }; // fuer automatische Tests
  if (live) {
    walking = false;
    hero.play(heroClips.idle, { fade: 0 });
    requestAnimationFrame(frame);
  } else {
    // Foto: zwei Bilder rechnen (Spiegelung + Nachbearbeitung eingeschwungen)
    composer.render(0.016);
    composer.render(0.016);
    window.__info = { cap: +sky.cap.toFixed(2), cut: sky.cut, peak: +sky.peak.toFixed(0), sunDir: sky.sunDir.toArray().map((v) => +v.toFixed(3)), sunPos: sun.position.toArray().map((v) => +v.toFixed(1)) };
    window.__ready = true;
  }
}
