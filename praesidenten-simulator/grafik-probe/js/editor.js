// Szene "Kandidat erstellen": Figur auf einer Buehne vor dem Rathaus, Tiefenunschaerfe, Studiolicht.
import * as THREE from "three";
import { createRenderer, createComposer, pbr, params, QUALITY, setStatus } from "./core.js";
import { buildCity } from "./city.js";
import { createPerson, clipsFor, AVATARS } from "./people.js";
import { setupStimmung, addCityLights } from "./platz.js";

export const FIGUREN = ["Business_Male_02", "Business_Male_01", "Business_Male_03", "Business_Female_01", "Business_Female_02"];
export const FARBEN = [
  { id: "blau", name: "Blau", hex: "#2f6fdb" },
  { id: "rot", name: "Rot", hex: "#d23a3a" },
  { id: "gruen", name: "Grün", hex: "#2f9e62" },
  { id: "gelb", name: "Gelb", hex: "#e0aa2e" },
  { id: "lila", name: "Lila", hex: "#8a5cd6" },
  { id: "tuerkis", name: "Türkis", hex: "#18a8a3" },
];
export const STAERKEN = [
  { id: "rhetorik", name: "Rhetorik", text: "Gespräche mit Passanten bringen doppelt so viel Beliebtheit." },
  { id: "wirtschaft", name: "Wirtschaft", text: "Du startest mit mehr Wahlkampfgeld: 4.000 € statt 2.450 €." },
  { id: "volk", name: "Volksnähe", text: "Du startest beliebter: 18 % statt 12 %." },
];
const NAMEN = { m: "Alexander Brandt", f: "Alexandra Brandt" };

// Banner mit Stern und Nachname in Parteifarbe
function bannerCanvas() {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 692;
  return c;
}
function drawBanner(c, color, name) {
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, 692);
  const col = new THREE.Color(color);
  const dark = col.clone().multiplyScalar(0.42);
  g.addColorStop(0, "#" + col.clone().multiplyScalar(0.92).getHexString());
  g.addColorStop(1, "#" + dark.getHexString());
  x.fillStyle = g; x.fillRect(0, 0, 256, 692);
  x.strokeStyle = "#e7c27a"; x.lineWidth = 10; x.strokeRect(14, 14, 228, 664);
  x.fillStyle = "#f1d08a";
  x.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 30 : 74, a = -Math.PI / 2 + i * Math.PI / 5; x.lineTo(128 + Math.cos(a) * r, 150 + Math.sin(a) * r); }
  x.closePath(); x.fill();
  const nach = (name.trim().split(/\s+/).pop() || "").toUpperCase().slice(0, 12);
  x.textAlign = "center"; x.textBaseline = "middle";
  let size = 64;
  x.font = `700 ${size}px Georgia, serif`;
  while (x.measureText(nach).width > 200 && size > 26) { size -= 2; x.font = `700 ${size}px Georgia, serif`; }
  x.fillStyle = "#ffffff"; x.fillText(nach, 128, 330);
  x.font = "600 26px Georgia, serif"; x.fillStyle = "#f1d08a";
  x.fillText("FÜR UNSERE", 128, 430); x.fillText("STADT", 128, 466);
}

export async function startEditor() {
  const time = params.get("zeit") || "abend";
  const canvas = document.getElementById("c");
  const renderer = createRenderer(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 0.1, 700);

  const { M } = await setupStimmung(renderer, scene, time);
  setStatus("Stadt wird gebaut …");
  const city = await buildCity(scene, { time });
  const HZ = 8; // Buehne mitten auf dem Platz
  addCityLights(scene, city, M, { fz: HZ - 6 });

  // Auswahl (auch aus der Adresse, damit Fotos reproduzierbar sind)
  const state = {
    figur: FIGUREN.includes(params.get("figur")) ? params.get("figur") : FIGUREN[0],
    farbe: FARBEN.find((f) => f.id === params.get("farbe")) || FARBEN[0],
    staerke: STAERKEN.find((s) => s.id === params.get("staerke")) || STAERKEN[0],
    name: params.get("name") || "",
  };
  const nameEl = document.getElementById("name");
  if (state.name) nameEl.value = state.name;
  else nameEl.value = NAMEN[AVATARS[state.figur].sex];

  // Buehne: weisser Marmor, goldener Rand, Leuchtring in Parteifarbe
  const podium = new THREE.Group();
  podium.position.set(0, 0, HZ);
  scene.add(podium);
  const marmor = pbr("marble_01", "2k", [1.2, 1.2], { color: new THREE.Color(0.92, 0.9, 0.86) });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.42, 0.26, 72), marmor);
  top.position.y = 0.13; top.castShadow = top.receiveShadow = true; podium.add(top);
  const step = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.8, 0.1, 72), marmor);
  step.position.y = 0.05; step.receiveShadow = true; podium.add(step);
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9ad5f, metalness: 1, roughness: 0.28 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.385, 0.025, 10, 96), gold);
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.255; podium.add(rim);
  const glowMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveIntensity: 2.2 * Math.max(city.night, 0.35) });
  const glow = new THREE.Mesh(new THREE.TorusGeometry(1.79, 0.022, 8, 120), glowMat);
  glow.rotation.x = Math.PI / 2; glow.position.y = 0.1; podium.add(glow);

  // Zwei Banner hinter der Figur
  const bannerC = bannerCanvas();
  const bannerTex = new THREE.CanvasTexture(bannerC);
  bannerTex.colorSpace = THREE.SRGBColorSpace;
  bannerTex.anisotropy = 8;
  const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.75, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: bannerTex, emissiveIntensity: 0.05 * city.night });
  // Zwei Roll-up-Aufsteller links und rechts hinter der Figur
  const aufsteller = [];
  const kasseMat = new THREE.MeshStandardMaterial({ color: 0x2a2c33, metalness: 0.85, roughness: 0.3 });
  for (const [bx, bz, ry] of [[-1.85, HZ - 1.5, 0.32], [1.95, HZ - 1.7, -0.28]]) {
    const g = new THREE.Group();
    g.position.set(bx, 0, bz); g.rotation.y = ry;
    const kasse = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.09, 0.22), kasseMat);
    kasse.position.y = 0.045; kasse.castShadow = kasse.receiveShadow = true; g.add(kasse);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 2.3), bannerMat);
    b.position.y = 0.09 + 1.15; b.castShadow = true; g.add(b);
    const stange = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 2.3, 6), kasseMat);
    stange.position.set(0, 1.24, -0.03); g.add(stange);
    scene.add(g);
    aufsteller.push(g);
  }

  // Licht wie im Fotostudio: warmes Hauptlicht, Kante in Parteifarbe, weiche Aufhellung
  const key = new THREE.SpotLight(0xffe6cc, 42, 14, 0.42, 0.75, 1.6);
  key.position.set(3.1, 3.5, HZ + 2.5);
  key.target.position.set(0, 1.25, HZ);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0002; key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const rimL = new THREE.SpotLight(0xffffff, 42, 12, 0.5, 0.6, 1.6);
  rimL.position.set(-1.9, 3.3, HZ - 2.6);
  rimL.target.position.set(0, 1.4, HZ);
  scene.add(rimL, rimL.target);
  const rimR = new THREE.SpotLight(0xffd9a8, 30, 12, 0.5, 0.6, 1.6);
  rimR.position.set(2.2, 2.6, HZ - 2.4);
  rimR.target.position.set(0, 1.3, HZ);
  scene.add(rimR, rimR.target);
  const fill = new THREE.PointLight(0x9fb4ff, 1.2, 8, 1.5);
  fill.position.set(-2.4, 1.4, HZ + 3);
  scene.add(fill);

  // Kamera: Figur rechts vom Bedienfeld, ganzer Koerper im Bild
  const look = new THREE.Vector3();
  const bokehRef = { pass: null };
  function placeCamera() {
    const panel = document.querySelector("#editor .panel");
    const pw = panel && !document.getElementById("editor").hidden ? panel.getBoundingClientRect().right / innerWidth : 0;
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1.2 ? 44 : 30;
    camera.updateProjectionMatrix();
    const dist = 5.0;
    const halfW = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dist * camera.aspect;
    const shift = pw * halfW * 0.95; // Figur in die Mitte des freien Bereichs
    camera.position.set(-shift, 1.32, HZ + dist);
    look.set(-shift, 1.13, HZ);
    camera.lookAt(look);
    if (bokehRef.pass) bokehRef.pass.uniforms.focus.value = Math.hypot(shift, dist) + 0.05;
  }
  placeCamera();

  // Ein paar Menschen weit hinten (unscharf) fuer Leben auf dem Platz
  const people = [];
  const extras = [
    { n: "Male_Adult_08", x: -6.5, z: -9, ry: 0.6, a: "m_walk_neutral_02", t: 0.2, sp: 1.3 },
    { n: "Female_Adult_01", x: 5.5, z: -4, ry: -0.5, a: "f_idle_neutral_02", t: 1.1, sp: 0 },
    { n: "Police_Male_01", x: 7.8, z: -2.5, ry: -2.2, a: "m_idle_neutral_02", t: 2.0, sp: 0 },
    { n: "Male_Adult_12", x: -3.2, z: -18, ry: Math.PI - 0.3, a: "m_walk_slow_01", t: 0.6, sp: 0.9 },
  ];
  setStatus("Menschen kommen …");
  for (const e of extras) {
    const p = await createPerson(e.n);
    p.root.position.set(e.x, 0, e.z); p.root.rotation.y = e.ry;
    scene.add(p.root);
    await p.play(e.a, { time: e.t });
    p.walkSpeed = e.sp;
    people.push(p);
  }

  // Spielfigur
  let hero = null, yaw = -0.32, yawZiel = -0.32, loadId = 0;
  async function setFigur(id) {
    const my = ++loadId;
    const p = await createPerson(id, { hero: true });
    if (my !== loadId) return;
    p.root.position.set(0, 0.26, HZ);
    p.root.rotation.y = yaw;
    await p.play(clipsFor(id).idle, { time: 1.2 });
    if (hero) scene.remove(hero.root);
    hero = p;
    scene.add(p.root);
  }

  const dof = QUALITY === "niedrig" ? null : { focus: 4.9, aperture: 0.00042, maxblur: 0.0065 };
  const { composer, bokeh } = createComposer(renderer, scene, camera, { ao: true, bloom: [0.45, 0.5, 1.3], dof });
  bokehRef.pass = bokeh;
  placeCamera();

  // ---------- Bedienfeld ----------
  const figEl = document.getElementById("figuren");
  for (const id of FIGUREN) {
    const b = document.createElement("button");
    b.className = "karte"; b.dataset.id = id;
    b.style.backgroundImage = `url(assets/people/bild_${id}.jpg)`;
    b.innerHTML = `<span>${AVATARS[id].label}</span>`;
    b.setAttribute("aria-label", `Figur ${AVATARS[id].sex === "f" ? "weiblich" : "männlich"}, ${AVATARS[id].label}`);
    b.onclick = async () => {
      if (state.figur === id) return;
      const alt = state.figur;
      state.figur = id;
      // Name mitwechseln, solange er noch der Vorschlag ist
      if (nameEl.value === NAMEN[AVATARS[alt].sex] && AVATARS[alt].sex !== AVATARS[id].sex) { nameEl.value = NAMEN[AVATARS[id].sex]; updateBanner(); }
      markiere();
      b.classList.add("laedt");
      await setFigur(id);
      b.classList.remove("laedt");
    };
    figEl.appendChild(b);
  }
  const farbEl = document.getElementById("farben");
  for (const f of FARBEN) {
    const b = document.createElement("button");
    b.className = "farbe"; b.style.background = f.hex; b.title = f.name;
    b.setAttribute("aria-label", "Parteifarbe " + f.name);
    b.onclick = () => { state.farbe = f; markiere(); faerbe(); };
    b.dataset.id = f.id;
    farbEl.appendChild(b);
  }
  const stEl = document.getElementById("staerken");
  for (const s of STAERKEN) {
    const b = document.createElement("button");
    b.className = "chip"; b.textContent = s.name; b.dataset.id = s.id;
    b.onclick = () => { state.staerke = s; markiere(); };
    stEl.appendChild(b);
  }
  function markiere() {
    figEl.querySelectorAll(".karte").forEach((b) => b.classList.toggle("an", b.dataset.id === state.figur));
    farbEl.querySelectorAll(".farbe").forEach((b) => b.classList.toggle("an", b.dataset.id === state.farbe.id));
    stEl.querySelectorAll(".chip").forEach((b) => b.classList.toggle("an", b.dataset.id === state.staerke.id));
    document.getElementById("staerke-text").textContent = state.staerke.text;
  }
  function faerbe() {
    const c = new THREE.Color(state.farbe.hex);
    glowMat.emissive.copy(c);
    rimL.color.copy(c).lerp(new THREE.Color(0xffffff), 0.35);
    drawBanner(bannerC, state.farbe.hex, nameEl.value || "Kandidat");
    bannerTex.needsUpdate = true;
    document.documentElement.style.setProperty("--partei", state.farbe.hex);
  }
  function updateBanner() { drawBanner(bannerC, state.farbe.hex, nameEl.value || "Kandidat"); bannerTex.needsUpdate = true; }
  nameEl.addEventListener("input", updateBanner);
  markiere(); faerbe();

  // Drehen: Knoepfe oder auf der Figur wischen
  document.getElementById("links").onclick = () => (yawZiel -= Math.PI / 4);
  document.getElementById("rechts").onclick = () => (yawZiel += Math.PI / 4);
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: yawZiel }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => { if (drag) yawZiel = drag.y + (e.clientX - drag.x) * 0.012; });
  const ende = () => (drag = null);
  canvas.addEventListener("pointerup", ende);
  canvas.addEventListener("pointercancel", ende);

  document.getElementById("los").onclick = () => {
    const q = new URLSearchParams({ szene: "platz", zeit: time, figur: state.figur, name: (nameEl.value.trim() || NAMEN[AVATARS[state.figur].sex]).slice(0, 24), farbe: state.farbe.id, staerke: state.staerke.id });
    if (params.get("q")) q.set("q", params.get("q"));
    location.href = "index.html?" + q.toString();
  };

  setStatus("Figur wird angezogen …");
  await setFigur(state.figur);
  addEventListener("resize", placeCamera);

  const clock = new THREE.Timer();
  const live = !params.has("foto");
  function frame(ts) {
    clock.update(ts);
    const dt = Math.min(clock.getDelta(), 0.05);
    yaw += (yawZiel - yaw) * Math.min(1, dt * 7);
    if (hero) { hero.root.rotation.y = yaw; hero.update(dt); }
    for (const p of people) {
      p.update(dt);
      if (p.walkSpeed) {
        const fwd = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), p.root.rotation.y);
        p.root.position.addScaledVector(fwd, p.walkSpeed * dt);
        if (p.root.position.z > 2 || p.root.position.z < -32 || Math.abs(p.root.position.x) > 16) p.root.rotation.y += Math.PI;
      }
    }
    composer.render(dt);
    if (live) requestAnimationFrame(frame);
  }
  setStatus(null);
  if (live) requestAnimationFrame(frame);
  else {
    if (params.has("dreh")) { yaw = yawZiel = +params.get("dreh"); hero.root.rotation.y = yaw; }
    if (params.get("bild")) {
      // Portraet fuer die Auswahlkarte: Kopf und Schultern, nur die Figur scharf
      document.getElementById("editor").hidden = true;
      camera.fov = 22; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
      if (camera.aspect > 1.3) {
        // Breites Nahfoto: Figur im rechten Drittel, Platz und Rathaus unscharf dahinter
        aufsteller.forEach((a) => (a.visible = false));
        rimL.intensity = 14; rimR.intensity = 12;
        camera.position.set(-0.32, 1.8, HZ + 2.05);
        camera.lookAt(-0.32, 1.64, HZ);
      } else {
        camera.position.set(0.25, 1.95, HZ + 1.9);
        camera.lookAt(0, 1.72, HZ);
      }
      if (bokeh) { bokeh.uniforms.focus.value = 1.95; bokeh.uniforms.aperture.value = 0.0016; }
    }
    composer.render(0.016);
    composer.render(0.016);
    window.__ready = true;
  }
}
