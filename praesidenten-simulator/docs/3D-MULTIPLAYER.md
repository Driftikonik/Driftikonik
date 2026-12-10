# 3D-Stadt und Echtzeit-Multiplayer: Schritt für Schritt

**Präsidenten-Simulator · Spieleentwickler: Niyadim**

Diese Anleitung beschreibt, wie wir eine begehbare 3D-Stadt (Three.js) mit echten Mitspielern (Socket.io) an das Spiel anbinden. Das Server-Gerüst aus Schritt 1 liegt fertig und getestet im Ordner `server/`.

```
Handy / PC (PWA oder Capacitor-App)            Node.js-Server (server/index.js)
┌──────────────────────────────┐   wss://   ┌──────────────────────────────────┐
│ 3D-Stadt (Three.js)           │ ─────────► │ Spielerliste                       │
│  · eigene Figur, Kamera       │ ◄───────── │ Positionen an alle, 15× pro Sekunde│
│  · andere Spieler (interpol.) │            │ Chat und Emotes mit Spam-Schutz    │
│ Chat-Fenster                  │            │ Anti-Cheat: Tempo- und Weltgrenzen │
│ src/net/multiplayer.js        │            └──────────────────────────────────┘
└──────────────────────────────┘
```

## Vorab: Was wo funktioniert

- **Im claude.ai-Artifact geht Multiplayer nicht.** Dort blockiert der Browser jede Verbindung zu fremden Servern. Die 3D-Stadt selbst (ohne Mitspieler) läuft dort, Multiplayer nur in der selbst gehosteten PWA (`dist/pwa`) oder in der Capacitor-App.
- **Welche Technik?**

| Technik | Vorteil | Nachteil | Empfehlung |
| --- | --- | --- | --- |
| **Socket.io** (eigener Node-Server) | volle Kontrolle, Anti-Cheat und Admin serverseitig möglich | Server muss gehostet werden | **unsere Wahl** |
| Supabase Realtime | kein eigener Server, eingebaute Anmeldung | Spiellogik schwer abzusichern | gut für schnelle Prototypen |
| Firebase Realtime Database | einfach, gute Mobil-SDKs | Positionen 15× pro Sekunde werden teuer | eher für Chat und Profile |
| PeerJS (Peer-to-Peer) | kein Server für Daten | ab ca. 4 Spielern unbrauchbar, keine Autorität | nicht empfohlen |

---

## Schritt 1: Server lokal starten

```bash
cd praesidenten-simulator/server
npm install
npm start                      # → "Präsidenten-Sim-Server auf Port 3001"
# zweites Terminal:
npm test                       # zwei Test-Spieler laufen, chatten, winken
```

Was der Server (`server/index.js`) kann:

| Nachricht | Richtung | Inhalt |
| --- | --- | --- |
| `join` | Client → Server | `{ name, rank, color }`, Antwort: eigene ID und alle Spieler |
| `move` | Client → Server | `{ x, z, ry, anim }` höchstens 15× pro Sekunde |
| `snapshot` | Server → alle | `[[id, x, z, ry, anim], …]` 15× pro Sekunde |
| `player:join` / `player:leave` | Server → alle | Spieler kommt / geht |
| `chat` | beide Richtungen | Text, max. 200 Zeichen, höchstens 1 Nachricht pro Sekunde |
| `emote` | beide Richtungen | `winken`, `jubeln`, `applaus`, `kopfschuetteln` |

Schutzmechanismen: maximale Laufgeschwindigkeit (Teleport-Versuche werden abgeschnitten), Weltgrenzen, Längen- und Zeichenfilter für Namen und Chat, Spam-Bremse, erlaubte Herkunftsadressen (CORS).

## Schritt 2: Server ins Internet bringen

Beispiel mit [Render](https://render.com) (Railway oder Fly.io funktionieren genauso):

1. Neuer **Web Service** aus dem GitHub-Repository.
2. Root Directory: `praesidenten-simulator/server` · Build: `npm install` · Start: `npm start`.
3. Umgebungsvariable `ALLOWED_ORIGINS` = Adresse deiner PWA, z. B. `https://dein-spiel.netlify.app` (mehrere mit Komma).
4. Du erhältst eine Adresse wie `https://praesidenten-sim.onrender.com`. Der Client verbindet sich darüber automatisch per `wss://`.

Hinweis: Kostenlose Server schlafen bei Inaktivität ein und brauchen beim ersten Verbinden einige Sekunden.

## Schritt 3: Bibliotheken ins Spiel holen

```bash
cd praesidenten-simulator
npm install three socket.io-client
```

esbuild bündelt beide automatisch in `dist/`. Damit die normale 2D-Oberfläche schnell bleibt, laden wir die 3D-Stadt erst beim Öffnen des Tabs (Build-Format auf `esm` mit `splitting: true` umstellen, dann `import("./world/World3D.jsx")`).

## Schritt 4: Netzwerkschicht `src/net/multiplayer.js`

Eine kleine, austauschbare Schicht. Die 3D-Stadt kennt nur diese Funktionen, nicht Socket.io selbst. So könnten wir später auf Supabase wechseln, ohne die Stadt umzubauen.

```js
import { io } from "socket.io-client";

export function connectWorld(url, profile, on) {
  const socket = io(url, { transports: ["websocket"], reconnection: true });
  socket.on("connect", () => socket.emit("join", profile, (welcome) => on.welcome?.(welcome)));
  socket.on("disconnect", () => on.status?.("getrennt"));
  socket.on("player:join", (p) => on.join?.(p));
  socket.on("player:leave", (id) => on.leave?.(id));
  socket.on("snapshot", (s) => on.snapshot?.(s));
  socket.on("chat", (c) => on.chat?.(c));
  socket.on("emote", (e) => on.emote?.(e));
  let last = 0;
  return {
    move(state) {
      const now = performance.now();
      if (now - last < 66) return; // höchstens 15× pro Sekunde senden
      last = now;
      socket.volatile.emit("move", state);
    },
    chat: (text) => socket.emit("chat", text),
    emote: (e) => socket.emit("emote", e),
    close: () => socket.disconnect(),
  };
}
```

Profil aus dem Spiel: `{ name: fullName(g.player), rank: g.player.rank, color: rangfarbe }`. Die Server-Adresse kommt in `src/data.js` als Konstante `WORLD_SERVER`.

## Schritt 5: Die 3D-Stadt `src/world/` (umgesetzt)

Phase 1 und 2 sind fertig: `layout.js` (Stadtplan), `CityWorld.js` (Three.js-Szene), `controls.js` (Joystick, WASD, Kamera), `World3D.jsx` (Oberfläche). Für Schritt 6 sind in `CityWorld` bereits `upsertRemote(id, name, look, rank)`, `remoteState(id, x, z, ry, anim)` und `removeRemote(id)` samt Interpolation eingebaut; der Netzwerkcode muss diese nur noch aufrufen.

Aufbau:

1. **Szene:** `THREE.Scene`, Himmel als Hintergrundfarbe, Nebel, `HemisphereLight` + `DirectionalLight`.
2. **Stadt Kesselbach:** Boden (`PlaneGeometry` 240 × 240), Straßenraster, einfache Gebäude aus Quadern mit Schildern: Jobcenter, Rathaus, Getränkemarkt, Parteizentrale, Bundestag, Präsidialamt. Gebäude passend zum Spiel: Wer Bürgermeister ist, sieht ein Fähnchen am Rathaus.
3. **Spielfigur:** Kapsel (`CapsuleGeometry`) in der Rangfarbe, Namensschild als Sprite darüber.
4. **Kamera:** Third-Person, folgt der Figur mit weicher Nachführung (`camera.position.lerp(ziel, 0.12)`).
5. **Steuerung PC:** WASD bzw. Pfeiltasten, Maus ziehen dreht die Kamera.
6. **Steuerung Handy:** virtueller Joystick links unten (Touch-Punkt minus Startpunkt, auf Radius 60 px begrenzt, ergibt Richtung und Tempo), rechte Bildschirmhälfte ziehen dreht die Kamera. `touch-action: none` auf dem Canvas.
7. **Spielschleife:** `requestAnimationFrame` → Eingabe lesen → Figur bewegen (Tempo × Zeitschritt) → `net.move({ x, z, ry, anim })` → andere Spieler interpolieren → rendern.
8. **Aufräumen:** beim Verlassen des Tabs Schleife stoppen, `renderer.dispose()`, `net.close()`.

Leistung auf dem Handy: `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`, wenige Polygone, Schatten nur für die eigene Figur, Rendern pausieren, wenn die App im Hintergrund ist (`document.visibilityState`).

## Schritt 6: Andere Spieler flüssig darstellen

Positionen kommen nur 15× pro Sekunde. Damit niemand ruckelt, zeigen wir andere Spieler 100 ms „in der Vergangenheit“ und interpolieren zwischen zwei Schnappschüssen:

```js
// Beim Empfang: snapshot.p = [[id, x, z, ry, anim], …]
for (const [id, x, z, ry, anim] of snap.p) {
  if (id === meineId) continue;
  const r = remotes.get(id) ?? createRemote(id);
  r.buffer.push({ t: snap.t, x, z, ry, anim });
  if (r.buffer.length > 20) r.buffer.shift();
}
// In jedem Frame:
const renderT = Date.now() - 100;
for (const r of remotes.values()) {
  const b = r.buffer;
  let i = b.findIndex((s) => s.t > renderT);
  if (i <= 0) continue;
  const a = b[i - 1], c = b[i], k = (renderT - a.t) / (c.t - a.t);
  r.mesh.position.set(a.x + (c.x - a.x) * k, 0, a.z + (c.z - a.z) * k);
  r.mesh.rotation.y = a.ry + (c.ry - a.ry) * k;
}
```

Hinweis: Server- und Gerätezeit weichen leicht ab. Für den Anfang reicht die Empfangszeit (`Date.now()` beim Ankommen) statt `snap.t`.

## Schritt 7: Chat und Interaktion

- **Chat-Fenster** als Overlay über dem 3D-Bild: letzte 30 Nachrichten, Eingabefeld, Senden mit Enter. Neue Nachrichten zusätzlich als Sprechblase über der Figur (5 Sekunden).
- **Nähe-Interaktion:** Steht ein anderer Spieler näher als 3 Meter, erscheint ein Knopf „Interagieren“: Winken, Profil ansehen (Name, Rang, Partei), privat anschreiben.
- **Gebäude betreten:** Läufst du vor das Jobcenter, öffnet ein Knopf direkt den Bürgergeld-Antrag; vor dem Rathaus den Amt-Bereich. So wird die 3D-Stadt zur zweiten Bedienoberfläche für das bestehende Spiel.

## Schritt 8: Einbau ins Spiel

- Neuer Unterbereich **„3D-Stadt“** im Tab „Welt“ mit Vollbild-Knopf.
- Die Tagesleiste (Dock) bleibt sichtbar, damit „Tag beenden“ auch aus der Stadt heraus geht.
- Ohne Serververbindung (Artifact, offline) läuft die Stadt mit den zehn KI-Mitspielern als Figuren, die sich passend zu ihrer aktuellen Aktion bewegen (z. B. Nadine Vogt steht im Jobcenter). Mit Verbindung kommen echte Spieler dazu.

## Schritt 9: Sicherheit, sobald echte Spieler mitmachen

- **Alles, was im Browser läuft, kann manipuliert werden.** Solange Geld, Rang und Werte nur auf dem eigenen Gerät liegen, betrifft das nur den eigenen Spielstand. Sobald Spieler etwas miteinander austauschen (Handel, Ranglisten, Wahlen gegeneinander), müssen diese Werte auf dem Server liegen und dort berechnet werden.
- **Die Admin-Konsole muss dann auf den Server.** Das jetzige Passwort steckt im ausgelieferten Code und ist für echte Mitspieler keine Sicherheit. Für den Online-Betrieb: Admin-Anmeldung über den Server (z. B. Token in einer Umgebungsvariable), Admin-Aktionen als eigene Socket-Nachrichten, die nur angemeldete Admins senden dürfen. Die rote Warnung wird dann zu einer Server-Nachricht an echte Spieler.
- **Chat:** Wortfilter, Melden-Knopf, Stummschalten, Sperren.
- **Rechtliches in Deutschland:** Eine öffentliche Website mit Chat braucht ein Impressum und eine Datenschutzerklärung (Server-Logs, IP-Adressen, Chat-Inhalte).

## Schritt 10: Testen

1. `npm start` im Ordner `server/`, dann `npm run build && npm run serve` im Spielordner.
2. Zwei Browserfenster öffnen: beide Figuren sollten sich gegenseitig sehen.
3. Handy im selben WLAN: `http://<IP-deines-PCs>:8080` öffnen (`ALLOWED_ORIGINS` um diese Adresse ergänzen). Installation als App braucht erst beim Hosting HTTPS.
4. Lasttest: `npm test` mehrfach parallel starten.

## Reihenfolge der Umsetzung

| Phase | Inhalt | Ergebnis |
| --- | --- | --- |
| 1 ✓ | 3D-Stadt offline mit Figur, Joystick, WASD, Gebäuden | begehbare Stadt im Welt-Tab |
| 2 ✓ | KI-Mitspieler als Figuren | lebendige Stadt auch ohne Server |
| 3 | `src/net/multiplayer.js` + Server-Anbindung | echte Spieler sichtbar |
| 4 | Chat, Emotes, Nähe-Interaktion | Kommunikation |
| 5 | Admin und gemeinsame Werte auf den Server | betrugssicherer Online-Betrieb |
