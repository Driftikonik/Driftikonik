// =====================================================================
//  Live-Admin-Leiste: die zehn Live-Werkzeuge über der laufenden Stadt
//   1 Ghost-Modus · 2 Breaking News · 3 Admin-Polizei (Radar, Zuschauer-
//   kamera, Warnung, Freeze, Kick, Bann) · 4 Belohnungen · 5 Teleport ·
//   6 Anti-Cheat · 7 Wetter & Ereignisse · 8 Klipp-Zensur & Trends ·
//   9 Support-Chat · 10 Wartungsmodus
//  Offline wirken sie auf die KI-Mitspieler, online über Supabase.
//  Spieleentwickler: Niyadim
// =====================================================================
import React, { useEffect, useRef, useState } from "react";
import * as D from "../data.js";
import { fmtEUR } from "../util.js";
import { useGame, Icon } from "../ui.jsx";
import { fullName, person } from "../engine.js";
import * as L from "../world/layout.js";
import { WEATHER, CITY_EVENTS } from "../effects.js";
import { TOPICS as KTOPICS } from "../social.js";
import { useNet } from "../game/OnlineApps.jsx";
import * as net from "../online/net.js";
import { applyAdminEvent, ensureServer, isSuspicious, BOT_TICKETS } from "./live.js";

const TOOLS = [
  ["ghost", "Ghost-Modus", "ghost"],
  ["news", "Breaking News", "megaphone"],
  ["police", "Admin-Polizei", "shield"],
  ["reward", "Belohnungen", "gift"],
  ["teleport", "Teleport", "globe"],
  ["ac", "Anti-Cheat", "radar"],
  ["weather", "Wetter & Events", "cloud"],
  ["klipp", "Klipp-Zensur", "video"],
  ["support", "Support-Chat", "chat"],
  ["maint", "Wartung", "settings"],
];

// Alle steuerbaren Spieler: du, KI-Mitspieler, Online-Spieler
function useTargets() {
  const { g } = useGame();
  const n = useNet();
  const S = g.server || {};
  const local = [{ id: "p", name: `${fullName(g.player)} (du)`, rank: g.player.rank, kind: "du" }, ...g.bots.map((b) => ({ id: b.id, name: fullName(b), rank: b.rank, kind: "bot", banned: !!S.banned?.[b.id], frozen: !!S.frozen?.[b.id], kicked: S.kicked?.[b.id] === g.day, warnings: b.warnings || 0 }))];
  const online = n.players.map((x) => ({ id: x.id, name: x.name, rank: x.rank, kind: "online", x: x.x, z: x.z, frozen: !!S.frozen?.[x.id], kicked: S.kicked?.[x.id] === g.day, banned: !!S.banned?.[x.id], warnings: S.warnCount?.[x.id] || 0 }));
  return [...local, ...online];
}
function worldPos(id) {
  const w = window.__praesimWorld;
  if (!w) return null;
  if (id === "p") return w.player?.position;
  return w.npcs?.get(id)?.mesh?.position || w.remotes?.get(id)?.mesh?.position || null;
}

export function LiveTools({ open, onClose, ghost, setGhost, onSpectate }) {
  const ctx = useGame();
  const { g, run, toast, sfx, saveNow } = ctx;
  const n = useNet();
  const [tool, setTool] = useState("police");
  const [target, setTarget] = useState("all");
  const targets = useTargets();
  if (!open) return null;
  const online = n.mode === "online" && n.isAdmin;
  // Ein Admin-Ereignis: lokal anwenden (KI/du) und online an alle/Zielspieler senden
  const send = async (type, payload = {}, tgt = target) => {
    const isRemote = targets.find((t) => t.id === tgt)?.kind === "online";
    // lokal anwenden bzw. (bei Online-Spielern) den Zustand für die Anzeige merken
    run((d) => applyAdminEvent(d, { type, payload, target: tgt, byAdmin: true }));
    if (online && (tgt === "all" || isRemote)) {
      const r = await net.adminSend(type, payload, tgt);
      if (!r.ok && r.reason) toast({ msg: `Server: ${r.reason}`, tone: "bad" });
    }
    sfx?.("tap");
  };
  const T = (id) => targets.find((t) => t.id === id);
  const targetSel = (allowAll = true, id = "live-target") => (
    <select id={id} className="admin-input" value={target} onChange={(e) => setTarget(e.target.value)}>
      {allowAll && <option value="all">ALLE SPIELER</option>}
      {targets.map((t) => (
        <option key={t.id} value={t.id}>
          {t.name} · {D.RANKS[t.rank]?.short}
          {t.kind === "online" ? " · online" : ""}
        </option>
      ))}
    </select>
  );
  return (
    <div className="live-admin" role="dialog" aria-label="Live-Admin-Werkzeuge" id="live-admin">
      <div className="live-head">
        <Icon name="terminal" size={15} />
        <b>LIVE-ADMIN</b>
        <span className={`net-badge ${n.mode}`}>{online ? `online · ${n.players.length} Spieler` : n.mode === "online" ? "online · nur mit Admin-Konto" : "offline · KI-Mitspieler"}</span>
        <span className="flex-1" />
        <button className="icon-btn" onClick={onClose} aria-label="Schließen" id="live-close">
          <Icon name="x" size={16} />
        </button>
      </div>
      <div className="live-tabs">
        {TOOLS.map(([id, label, icon], i) => (
          <button key={id} className={`live-tab ${tool === id ? "on" : ""}`} onClick={() => setTool(id)} id={`live-tab-${id}`} title={label}>
            <span className="num">{i + 1}</span>
            <Icon name={icon} size={14} />
            <span className="live-tab-l">{label}</span>
          </button>
        ))}
      </div>
      <div className="live-body">
        {tool === "ghost" && (
          <div className="grid gap-2">
            <p className="adm-note">Unsichtbar für alle Spieler, keine Kollisionen (durch Wände gehen), keine Positionsdaten an den Server.</p>
            <button className={`admin-send ${ghost ? "on" : ""}`} onClick={() => { setGhost(!ghost); net.setGhost(!ghost); }} id="live-ghost">
              <Icon name="ghost" /> Ghost-Modus {ghost ? "AUS" : "AN"}
            </button>
          </div>
        )}
        {tool === "news" && <NewsTool send={send} />}
        {tool === "police" && <PoliceTool targets={targets} send={send} online={online} onSpectate={onSpectate} />}
        {tool === "reward" && <RewardTool targetSel={targetSel} target={target} send={send} />}
        {tool === "teleport" && <TeleportTool targets={targets} />}
        {tool === "ac" && <AntiCheat online={online} />}
        {tool === "weather" && <WeatherTool send={send} online={online} />}
        {tool === "klipp" && <KlippTool send={send} online={online} />}
        {tool === "support" && <SupportTool />}
        {tool === "maint" && <MaintTool send={send} online={online} saveNow={saveNow} />}
      </div>
    </div>
  );
}

function NewsTool({ send }) {
  const { g } = useGame();
  const [text, setText] = useState("");
  const S = g.server || {};
  return (
    <div className="grid gap-2">
      <label className="field" htmlFor="live-news">
        <span className="text-[12px] opacity-75">Eilmeldung an alle Bildschirme</span>
        <textarea id="live-news" className="admin-input" rows={2} maxLength={160} value={text} onChange={(e) => setText(e.target.value)} placeholder="z. B. Regierung tritt geschlossen zurück!" />
      </label>
      <button className="admin-send" onClick={() => { if (!text.trim()) return; send("news", { text: text.trim() }, "all"); net.adminServer({ news: text.trim(), news_at: new Date().toISOString() }); setText(""); }} id="live-news-send">
        <Icon name="megaphone" /> BREAKING NEWS SENDEN
      </button>
      {S.news && <p className="adm-note">Zuletzt: „{S.news.text}“ ({new Date(S.news.at).toLocaleTimeString("de-DE")})</p>}
    </div>
  );
}

function Radar({ targets, sel, onSel }) {
  const ref = useRef(null);
  const { g } = useGame();
  useEffect(() => {
    let raf;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const cv = ref.current;
      if (!cv) return;
      const s = cv.clientWidth || 220;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (cv.width !== s * dpr) {
        cv.width = cv.height = s * dpr;
      }
      const x = cv.getContext("2d");
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      const k = s / (L.HALF * 2);
      const P = (v) => (v + L.HALF) * k;
      x.fillStyle = "#071a10";
      x.fillRect(0, 0, s, s);
      x.strokeStyle = "rgba(80,255,140,.18)";
      for (let r = 1; r <= 3; r++) {
        x.beginPath();
        x.arc(s / 2, s / 2, (r * s) / 6.5, 0, Math.PI * 2);
        x.stroke();
      }
      const a = (performance.now() / 1200) % (Math.PI * 2);
      x.fillStyle = "rgba(80,255,140,.12)";
      x.beginPath();
      x.moveTo(s / 2, s / 2);
      x.arc(s / 2, s / 2, s * 0.7, a, a + 0.5);
      x.fill();
      x.fillStyle = "rgba(200,210,220,.25)";
      for (const b of L.BUILDINGS) if (!b.spot) x.fillRect(P(b.x - b.w / 2), P(b.z - b.d / 2), b.w * k, b.d * k);
      for (const t of targets) {
        const pos = worldPos(t.id) || (t.x != null ? { x: t.x, z: t.z } : null);
        if (!pos) continue;
        const sus = isSuspicious(g, t.id);
        x.fillStyle = t.id === sel ? "#ffd36b" : sus || t.banned ? "#ff4d4d" : t.kind === "online" ? "#6fb6ff" : t.kind === "du" ? "#ffffff" : "#58ff8c";
        x.beginPath();
        x.arc(P(pos.x), P(pos.z), t.id === sel ? 4.5 : 3, 0, Math.PI * 2);
        x.fill();
        if (sus) {
          x.strokeStyle = "#ff4d4d";
          x.beginPath();
          x.arc(P(pos.x), P(pos.z), 7 + Math.sin(performance.now() / 150) * 2, 0, Math.PI * 2);
          x.stroke();
        }
      }
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [targets, sel]);
  return <canvas ref={ref} className="live-radar" id="live-radar" aria-label="Live-Radar aller Spieler" onClick={() => onSel?.(null)} />;
}

function PoliceTool({ targets, send, online, onSpectate }) {
  const { g, toast, run } = useGame();
  const [sel, setSel] = useState(null);
  const [reason, setReason] = useState("Verstoß gegen die Spielregeln");
  const S = g.server || {};
  const list = targets.filter((t) => t.kind !== "du");
  const cur = list.find((t) => t.id === sel);
  return (
    <div className="live-police">
      <Radar targets={targets} sel={sel} onSel={setSel} />
      <div className="grid gap-1.5 min-w-0">
        <div className="live-list">
          {list.map((t) => (
            <button key={t.id} className={`live-row ${sel === t.id ? "on" : ""} ${isSuspicious(g, t.id) ? "sus" : ""}`} onClick={() => setSel(t.id)} id={`live-p-${t.id}`}>
              <span className="truncate">{t.name}</span>
              <span className="num text-[11px]">
                {(S.warnCount?.[t.id] || t.warnings || 0) > 0 && <span className="live-warn">⚠ {S.warnCount?.[t.id] || t.warnings}</span>}
                {t.frozen && " ❄"}
                {t.kicked && " ⏏"}
                {t.banned && " ⛔"}
                {t.kind === "online" && " ●"}
              </span>
            </button>
          ))}
        </div>
        {cur ? (
          <div className="grid gap-1.5">
            <input className="admin-input" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Grund" />
            <div className="adm-btnrow">
              <button className="admin-btn" onClick={() => onSpectate(cur.id, cur.name)} id="live-spectate">
                <Icon name="eye" size={13} /> Zuschauen
              </button>
              <button className="admin-btn warn" onClick={() => { if (cur.kind === "online") { net.adminAddWarning(cur.id, reason); run((d) => { const S = ensureServer(d); S.warnCount[cur.id] = (S.warnCount[cur.id] || 0) + 1; }); } else send("warn", { reason }, cur.id); }} id="live-warn">
                <Icon name="alert" size={13} /> Rote Warnung
              </button>
              <button className="admin-btn" onClick={() => send(cur.frozen ? "unfreeze" : "freeze", {}, cur.id)} id="live-freeze">
                ❄ {cur.frozen ? "Auftauen" : "Freeze"}
              </button>
              <button className="admin-btn" onClick={() => send("kick", { reason }, cur.id)} id="live-kick">
                ⏏ Kick
              </button>
              <button className="admin-btn warn" onClick={async () => { if (cur.kind === "online") { await net.adminBan(cur.id, reason, 0); run((d) => (ensureServer(d).banned[cur.id] = reason)); } else send("ban", { reason }, cur.id); toast({ msg: `${cur.name} gebannt.`, tone: "bad" }); }} id="live-ban">
                ⛔ Bann
              </button>
            </div>
          </div>
        ) : (
          <p className="adm-note">Spieler im Radar oder in der Liste wählen. Rote Punkte = Anti-Cheat-Verdacht.</p>
        )}
      </div>
    </div>
  );
}

function RewardTool({ targetSel, target, send }) {
  const [money, setMoney] = useState(1000);
  const [followers, setFollowers] = useState(0);
  const [material, setMaterial] = useState(0);
  return (
    <div className="grid gap-2">
      <label className="field">
        <span className="text-[12px] opacity-75">Empfänger</span>
        {targetSel(true, "reward-target")}
      </label>
      <div className="adm-grid3">
        <label className="field"><span className="text-[12px] opacity-75">Geld (€)</span><input id="reward-money" className="admin-input" type="number" value={money} onChange={(e) => setMoney(+e.target.value)} /></label>
        <label className="field"><span className="text-[12px] opacity-75">Follower</span><input id="reward-followers" className="admin-input" type="number" value={followers} onChange={(e) => setFollowers(+e.target.value)} /></label>
        <label className="field"><span className="text-[12px] opacity-75">Baumaterial (€)</span><input id="reward-material" className="admin-input" type="number" value={material} onChange={(e) => setMaterial(+e.target.value)} /></label>
      </div>
      <div className="adm-btnrow">
        {[[500, 0, 0, "Kleines Paket"], [5000, 500, 400, "Konjunkturpaket"], [50000, 5000, 2500, "Großes Paket"]].map(([m, f, b, l]) => (
          <button key={l} className="admin-btn" onClick={() => { setMoney(m); setFollowers(f); setMaterial(b); }}>{l}</button>
        ))}
      </div>
      <button className="admin-send" onClick={() => send("reward", { money: Math.max(-1e7, Math.min(1e7, money || 0)), followers: Math.max(0, Math.min(1e7, followers || 0)), material: Math.max(0, Math.min(1e6, material || 0)) })} id="reward-send">
        <Icon name="gift" /> AUSZAHLEN {target === "all" ? "AN ALLE" : ""}
      </button>
    </div>
  );
}

function TeleportTool({ targets }) {
  const { toast } = useGame();
  const tp = (x, z, label) => {
    const w = window.__praesimWorld;
    if (!w) return toast({ msg: "3D-Welt nicht aktiv.", tone: "bad" });
    w.teleport(x, z);
    toast({ msg: `Teleportiert: ${label}`, tone: "neutral" });
  };
  return (
    <div className="grid gap-2">
      <b className="text-[12px] opacity-75">GEBÄUDE</b>
      <div className="adm-btnrow">
        {L.BUILDINGS.map((b) => {
          const d = L.door(b);
          return (
            <button key={b.id} className="admin-btn" onClick={() => tp(d.x, d.z + (b.face || 1) * 1.2, b.name)} id={`tp-${b.id}`}>
              {b.name}
            </button>
          );
        })}
      </div>
      <b className="text-[12px] opacity-75">SPIELER</b>
      <div className="adm-btnrow">
        {targets.filter((t) => t.kind !== "du").map((t) => (
          <button key={t.id} className="admin-btn" onClick={() => { const p = worldPos(t.id) || (t.x != null ? { x: t.x, z: t.z } : null); p ? tp(p.x + 1.2, p.z + 1.2, t.name) : toast({ msg: `${t.name} ist gerade nicht in der Stadt.`, tone: "neutral" }); }}>
            {t.name}
          </button>
        ))}
      </div>
    </div>
  );
}

function AntiCheat({ online }) {
  const { g } = useGame();
  const [rows, setRows] = useState([]);
  useEffect(() => {
    if (!online) return;
    let on = true;
    const load = () => net.adminSuspicions().then((r) => on && setRows(r));
    load();
    const fn = () => load();
    net.netBus.addEventListener("suspicion", fn);
    return () => {
      on = false;
      net.netBus.removeEventListener("suspicion", fn);
    };
  }, [online]);
  const local = (g.acFlags || []).map((f) => ({ id: f.id, name: fullName(person(g, f.who)), kind: f.kind, delta: f.delta, seconds: f.secs, at: f.t }));
  const all = [...rows.map((r) => ({ id: "o" + r.id, name: r.name + " (online)", kind: r.kind, delta: r.delta, seconds: r.seconds, at: Date.parse(r.created_at) })), ...local];
  return (
    <div className="grid gap-1.5">
      <p className="adm-note">Markiert unnatürliche Sprünge: mehr als 100.000 € oder 20.000 Follower in wenigen Minuten (online: Server-Trigger auf player_stats).</p>
      {all.length === 0 ? (
        <p className="adm-note">Keine Auffälligkeiten.</p>
      ) : (
        all.map((r) => (
          <div key={r.id} className="live-row sus" id="ac-row">
            <span className="truncate">⚠ {r.name}</span>
            <span className="num text-[11px]">
              {r.kind === "geld" ? fmtEUR(r.delta) : `+${r.delta.toLocaleString("de-DE")} ${r.kind === "rang" ? "Ränge" : "Follower"}`} in {r.seconds} s
            </span>
          </div>
        ))
      )}
    </div>
  );
}

function WeatherTool({ send, online }) {
  const { g, toast } = useGame();
  const go = (type, payload) => {
    send(type, payload, "all");
    if (online) net.adminServer(type === "weather" ? { weather: payload.type } : { event: payload.type === "aus" ? null : payload.type });
  };
  return (
    <div className="grid gap-2">
      <b className="text-[12px] opacity-75">WETTER (jetzt: {WEATHER[g.weather?.type || "klar"]?.name})</b>
      <div className="adm-btnrow">
        {Object.entries(WEATHER).map(([k, W]) => (
          <button key={k} className={`admin-btn ${g.weather?.type === k ? "on" : ""}`} onClick={() => go("weather", { type: k, days: 1 })} id={`w-${k}`}>
            {W.icon} {W.name}
          </button>
        ))}
      </div>
      <b className="text-[12px] opacity-75">EREIGNISSE (jetzt: {g.cityEvent ? CITY_EVENTS[g.cityEvent.type]?.name : "keins"})</b>
      <div className="adm-btnrow">
        {Object.entries(CITY_EVENTS).map(([k, E]) => (
          <button key={k} className={`admin-btn ${g.cityEvent?.type === k ? "on" : ""}`} onClick={() => go("event", { type: k, days: 2 })} id={`ev-${k}`}>
            {E.name}
          </button>
        ))}
        <button className="admin-btn" onClick={() => go("event", { type: "aus" })} id="ev-aus">Beenden</button>
      </div>
      {online && (
        <>
          <b className="text-[12px] opacity-75">GLOBALE WAHL (ALLE SPIELER)</b>
          <div className="adm-btnrow">
            {[["buergermeister", "Bürgermeisterwahl Kesselbach"], ["praesident", "Präsidentschaftswahl"]].map(([o, t]) => (
              <button key={o} className="admin-btn" onClick={async () => { const r = await net.adminElection(o, t, 24); toast({ msg: r.ok ? `${t} läuft 24 Stunden.` : `Nicht gestartet: ${r.reason}`, tone: r.ok ? "good" : "bad" }); }} id={`elect-${o}`}>
                {t} starten
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function KlippTool({ send, online }) {
  const { g, toast } = useGame();
  const [tag, setTag] = useState("#kesselbach");
  const [topic, setTopic] = useState("");
  const [remote, setRemote] = useState([]);
  useEffect(() => {
    if (online) net.adminClips().then(setRemote);
  }, [online]);
  const clips = (g.social?.clips || []).filter((c) => c.flag !== "removed").slice(0, 12);
  return (
    <div className="grid gap-2">
      <b className="text-[12px] opacity-75">TREND PUSHEN</b>
      <div className="flex gap-1.5 flex-wrap">
        <input className="admin-input flex-1" value={tag} onChange={(e) => setTag(e.target.value)} id="trend-tag" aria-label="Hashtag" />
        <select className="admin-input" value={topic} onChange={(e) => setTopic(e.target.value)} aria-label="Thema">
          <option value="">(nur Hashtag)</option>
          {Object.entries(KTOPICS).map(([k, t]) => (
            <option key={k} value={k}>{t.name}</option>
          ))}
        </select>
        <button className="admin-btn" onClick={() => { const t = tag.startsWith("#") ? tag : "#" + tag; if (!/^#[\wäöüÄÖÜß]{2,30}$/.test(t)) return toast({ msg: "Ungültiger Hashtag", tone: "bad" }); send("trend", { tag: t, topic: topic || null, days: 2 }, "all"); if (online) net.adminPushTrend(t, 48); }} id="trend-push">
          In die Trends
        </button>
      </div>
      <b className="text-[12px] opacity-75">VIDEOS LÖSCHEN</b>
      {clips.length === 0 && remote.length === 0 && <p className="adm-note">Keine Videos.</p>}
      {clips.map((c) => (
        <div key={c.id} className="live-row">
          <span className="truncate">{g.social.handle} · {KTOPICS[c.topic]?.name} · Tag {c.day}</span>
          <button className="admin-btn warn" onClick={() => send("klipp_delete", { id: c.id }, "p")} id="klipp-del">Löschen</button>
        </div>
      ))}
      {remote.map((c) => (
        <div key={c.id} className="live-row">
          <span className="truncate">{c.title} · {c.views} Aufrufe</span>
          <button className="admin-btn warn" onClick={async () => { await net.adminDeleteClip(c.id); setRemote((r) => r.filter((x) => x.id !== c.id)); }}>Löschen</button>
        </div>
      ))}
    </div>
  );
}

function SupportTool() {
  const { g } = useGame();
  const [list, setList] = useState([]);
  const [reply, setReply] = useState({});
  const load = async () => {
    let l = await net.listTickets(true);
    if (!l.length && !net.isOnline()) {
      for (const [i, t] of BOT_TICKETS.entries()) await net.openTicket(t.subject, t.body, fullName(g.bots[(i * 3 + 1) % g.bots.length]));
      l = await net.listTickets(true);
    }
    setList(l);
  };
  useEffect(() => {
    load();
    const fn = () => load();
    net.netBus.addEventListener("ticket", fn);
    return () => net.netBus.removeEventListener("ticket", fn);
  }, []);
  return (
    <div className="grid gap-2" id="live-support">
      {list.map((t) => (
        <div key={t.id} className="admin-card">
          <div className="flex justify-between gap-2">
            <b className="text-[13px]">{t.subject}</b>
            <span className="text-[11px] opacity-70">{t.status} · {String(t.user_id).slice(0, 18)}</span>
          </div>
          <div className="grid gap-1 my-1">
            {(t.messages || []).map((m) => (
              <p key={m.id} className={`text-[12.5px] ${m.is_admin ? "text-acc" : ""}`}>
                {m.is_admin ? "Support: " : "Spieler: "}
                {m.body}
              </p>
            ))}
          </div>
          {t.status !== "geschlossen" && (
            <div className="flex gap-1.5">
              <input className="admin-input flex-1" value={reply[t.id] || ""} onChange={(e) => setReply((r) => ({ ...r, [t.id]: e.target.value }))} placeholder="Antwort …" aria-label="Antwort" id="support-reply" />
              <button className="admin-btn" onClick={async () => { if (!reply[t.id]?.trim()) return; await net.replyTicket(t.id, reply[t.id].trim(), true); setReply((r) => ({ ...r, [t.id]: "" })); load(); }} id="support-send">Senden</button>
              <button className="admin-btn" onClick={async () => { await net.closeTicket(t.id); load(); }}>Schließen</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function MaintTool({ send, online, saveNow }) {
  const { g } = useGame();
  const [min, setMin] = useState(5);
  const [msg, setMsg] = useState("Server-Update: neue Gebäude und Fehlerbehebungen");
  const M = g.server?.maintenance;
  return (
    <div className="grid gap-2">
      <p className="adm-note">Alle Spieler sehen einen Countdown. Bei null wird automatisch gespeichert (lokal und in der Cloud) und das Spiel gesperrt, bis die Wartung beendet ist.</p>
      <div className="adm-grid3">
        <label className="field"><span className="text-[12px] opacity-75">Minuten</span><input id="maint-min" className="admin-input" type="number" min={0} max={120} value={min} onChange={(e) => setMin(+e.target.value)} /></label>
        <label className="field" style={{ gridColumn: "span 2" }}><span className="text-[12px] opacity-75">Nachricht</span><input className="admin-input" value={msg} onChange={(e) => setMsg(e.target.value)} /></label>
      </div>
      <div className="adm-btnrow">
        <button className="admin-send" onClick={() => { const at = Date.now() + Math.max(0, Math.min(120, min || 0)) * 60000; send("maintenance", { at, msg }, "all"); if (online) net.adminServer({ maintenance: true, maintenance_at: new Date(at).toISOString(), maintenance_msg: msg }); }} id="maint-start">
          <Icon name="settings" /> WARTUNG ANKÜNDIGEN
        </button>
        {M && (
          <button className="admin-btn" onClick={() => { send("maintenance", { off: true }, "all"); if (online) net.adminServer({ maintenance: false, maintenance_at: null }); saveNow?.(); }} id="maint-stop">
            Wartung beenden
          </button>
        )}
      </div>
      {M && <p className="adm-note">Aktiv: „{M.msg}“ um {new Date(M.at).toLocaleTimeString("de-DE")}</p>}
    </div>
  );
}
