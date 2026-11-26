// Test: zwei Spieler verbinden sich, laufen, chatten, winken. Server vorher mit `npm start` starten.
import { io } from "socket.io-client";
const url = process.env.SERVER_URL || "http://localhost:3001";
const mk = (name) => new Promise((res) => { const s = io(url, { transports: ["websocket"], extraHeaders: {} }); s.on("connect", () => s.emit("join", { name, rank: 3, color: "#3fbcac" }, (w) => res({ s, w }))); });
const A = await mk("Alex"); const B = await mk("Kim");
let snap = null, chat = null, emote = null, left = null;
B.s.on("snapshot", (d) => (snap = d)); B.s.on("chat", (c) => (chat = c)); B.s.on("emote", (e) => (emote = e)); B.s.on("player:leave", (id) => (left = id));
for (let i = 0; i < 10; i++) { A.s.emit("move", { x: 100, z: 0, ry: 1.2, anim: "walk" }); await new Promise((r) => setTimeout(r, 70)); }
A.s.emit("chat", "Hallo <b>Kesselbach</b>!"); A.s.emit("emote", "winken"); A.s.emit("emote", "hacken");
await new Promise((r) => setTimeout(r, 400));
const a = snap.p.find((x) => x[0] === A.w.id);
console.log("B sieht", snap.p.length, "Spieler · A bei x =", a[1], "(Teleport auf 100 wurde begrenzt:", a[1] < 20, ")");
console.log("Chat:", JSON.stringify(chat.text), "· Emote:", emote?.e);
A.s.disconnect(); await new Promise((r) => setTimeout(r, 200));
console.log("Abmeldung erkannt:", left === A.w.id);
B.s.disconnect(); process.exit(0);
