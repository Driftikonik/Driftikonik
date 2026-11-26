// Präsidenten-Sim · Echtzeit-Server für die 3D-Stadt (Socket.io)
import { createServer } from "node:http";
import { Server } from "socket.io";

const PORT = Number(process.env.PORT || 3001);
const ORIGINS = (process.env.ALLOWED_ORIGINS || "http://localhost:8080").split(",").map((s) => s.trim());
const TICK_HZ = 15; // Positions-Updates pro Sekunde an alle
const MAX_SPEED = 8; // Welt-Einheiten pro Sekunde (Anti-Cheat)
const WORLD = 120; // Weltgrenze: -120 … +120
const EMOTES = ["winken", "jubeln", "applaus", "kopfschuetteln"];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clean = (s, n) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);
const pub = (p) => ({ id: p.id, name: p.name, rank: p.rank, color: p.color, x: p.x, z: p.z, ry: p.ry, anim: p.anim });

const http = createServer((req, res) => {
  res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
  res.end(`Präsidenten-Sim-Server läuft · ${players.size} Spieler online`);
});
const io = new Server(http, { cors: { origin: ORIGINS } });
const players = new Map();

io.on("connection", (socket) => {
  socket.on("join", (profile, ack) => {
    const p = {
      id: socket.id,
      name: clean(profile?.name, 24) || "Gast",
      rank: clamp(Number(profile?.rank) || 0, 0, 9),
      color: /^#[0-9a-f]{6}$/i.test(profile?.color || "") ? profile.color : "#e2bd5a",
      x: (Math.random() - 0.5) * 6, z: (Math.random() - 0.5) * 6, ry: 0, anim: "idle",
      t: Date.now(), chatT: 0, emoteT: 0,
    };
    players.set(socket.id, p);
    socket.join("welt");
    if (typeof ack === "function") ack({ id: p.id, you: pub(p), players: [...players.values()].map(pub) });
    socket.to("welt").emit("player:join", pub(p));
  });

  socket.on("move", (m) => {
    const p = players.get(socket.id);
    if (!p) return;
    const now = Date.now();
    const dt = Math.min(1, (now - p.t) / 1000);
    p.t = now;
    let x = Number(m?.x), z = Number(m?.z);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    const dx = x - p.x, dz = z - p.z, dist = Math.hypot(dx, dz), max = MAX_SPEED * dt + 0.5;
    if (dist > max) {
      x = p.x + (dx / dist) * max;
      z = p.z + (dz / dist) * max;
    }
    p.x = clamp(x, -WORLD, WORLD);
    p.z = clamp(z, -WORLD, WORLD);
    p.ry = Number.isFinite(Number(m?.ry)) ? Number(m.ry) : p.ry;
    p.anim = m?.anim === "walk" ? "walk" : "idle";
  });

  socket.on("chat", (text) => {
    const p = players.get(socket.id);
    const now = Date.now();
    if (!p || now - p.chatT < 1000) return;
    const msg = clean(text, 200);
    if (!msg) return;
    p.chatT = now;
    io.to("welt").emit("chat", { from: p.id, name: p.name, text: msg, t: now });
  });

  socket.on("emote", (e) => {
    const p = players.get(socket.id);
    const now = Date.now();
    if (!p || !EMOTES.includes(e) || now - p.emoteT < 1500) return;
    p.emoteT = now;
    io.to("welt").emit("emote", { from: p.id, e });
  });

  socket.on("disconnect", () => {
    if (players.delete(socket.id)) io.to("welt").emit("player:leave", socket.id);
  });
});

setInterval(() => {
  if (!players.size) return;
  io.to("welt").volatile.emit("snapshot", { t: Date.now(), p: [...players.values()].map((p) => [p.id, +p.x.toFixed(2), +p.z.toFixed(2), +p.ry.toFixed(2), p.anim]) });
}, 1000 / TICK_HZ);

http.listen(PORT, () => console.log(`Präsidenten-Sim-Server auf Port ${PORT} (erlaubt: ${ORIGINS.join(", ")})`));
