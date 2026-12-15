// =====================================================================
//  Handy-Apps „Online“ (Supabase-Verbindung, Cloud-Spielstand, globale
//  Wahlen) und „Support“ (Ticket-Chat mit dem Admin-Team)
//  Spieleentwickler: Niyadim
// =====================================================================
import React, { useEffect, useState, useSyncExternalStore } from "react";
import * as D from "../data.js";
import { useGame, Card, Btn, Icon, Chip, Field, Empty } from "../ui.jsx";
import { netState, netBus, onlineConfig, saveOnlineConfig, connect, disconnect, cloudSave, cloudLoad, openElections, runForOffice, castVote, listTickets, openTicket, replyTicket, isOnline, sendReport, REPORT_KINDS } from "../online/net.js";
import { PRAESIDENT_MIN_ALTER } from "../actions.js";

export const useNet = () => useSyncExternalStore(netState.sub, netState.get, netState.get);

export function OnlineBadge() {
  const n = useNet();
  const on = n.mode === "online";
  return (
    <span className={`net-badge ${n.mode}`} id="net-badge" title={n.reason}>
      <Icon name="wifi" size={12} /> {on ? `Online · ${n.players.length + 1}` : n.mode === "connecting" ? "Verbinde …" : n.mode === "banned" ? "Gesperrt" : "Offline"}
    </span>
  );
}

export function OnlineApp() {
  const { g, run, toast, settings } = useGame();
  const n = useNet();
  const cfg = onlineConfig();
  const [url, setUrl] = useState(cfg.source === "Spiel" ? cfg.url : "");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [elections, setElections] = useState([]);
  const p = g.player;
  const profile = { name: `${p.vorname} ${p.nachname}`, rank: p.rank, look: p.look };
  const refresh = async () => setElections(await openElections());
  useEffect(() => {
    if (n.mode === "online") refresh();
  }, [n.mode]);
  const save = async () => {
    if (url && !/^https?:\/\//.test(url)) return toast({ msg: "Die URL muss mit https:// beginnen.", tone: "bad" });
    saveOnlineConfig({ url: url.trim(), ...(key.trim() ? { key: key.trim() } : {}), enabled: true });
    setBusy(true);
    await connect(profile);
    setBusy(false);
  };
  const up = async () => {
    const r = await cloudSave(g, true);
    toast({ msg: r.ok ? "Spielstand in der Cloud gesichert." : `Nicht gesichert: ${r.reason}`, tone: r.ok ? "good" : "bad" });
  };
  const down = async () => {
    const r = await cloudLoad();
    if (!r.ok) return toast({ msg: r.reason, tone: "bad" });
    run((d) => Object.assign(d, r.data));
    toast({ msg: "Cloud-Spielstand geladen.", tone: "good" });
  };
  return (
    <div className="stack" id="online-app">
      <Card title="Verbindung" icon="wifi" accent right={<OnlineBadge />}>
        <p className="text-[13px] mb-2">{n.reason}</p>
        {n.mode !== "online" && <p className="text-[12px] text-mute mb-2">Offline läuft alles wie gewohnt: Die zehn KI-Mitspieler sind dabei und dein Spielstand bleibt auf diesem Gerät. Nur wer einen eigenen Online-Server betreibt, trägt ihn unten ein – dann verbindet sich das Spiel von selbst.</p>}
        <div className="grid gap-2">
          <Field label="SUPABASE_URL" id="sb-url" value={url} onChange={setUrl} placeholder={cfg.url && cfg.source !== "Spiel" ? `${cfg.url} (${cfg.source})` : "https://dein-projekt.supabase.co"} />
          <Field label="SUPABASE_ANON_KEY" id="sb-key" value={key} onChange={setKey} placeholder={cfg.key ? "•••••• (gespeichert)" : "eyJhbGciOi…"} />
          <div className="flex gap-1.5 flex-wrap">
            <Btn small onClick={save} disabled={busy} id="sb-connect">
              <Icon name="refresh" size={14} /> {busy ? "Verbinde …" : "Speichern und verbinden"}
            </Btn>
            {n.mode === "online" && (
              <Btn small kind="ghost" onClick={() => (saveOnlineConfig({ enabled: false }), disconnect())} id="sb-offline">
                Offline spielen
              </Btn>
            )}
          </div>
          <p className="text-[11.5px] text-mute">Den öffentlichen „anon“-Schlüssel findest du in Supabase unter Project Settings → API. Er ist für die App gedacht; geheime Schlüssel (service_role) gehören nie ins Spiel.</p>
        </div>
      </Card>
      {n.mode === "online" && (
        <>
          <Card title="Cloud-Spielstand" icon="cloud">
            <div className="flex gap-1.5 flex-wrap">
              <Btn small onClick={up} id="cloud-up">Jetzt hochladen</Btn>
              <Btn small kind="ghost" onClick={down} id="cloud-down">Aus der Cloud laden</Btn>
            </div>
            {n.lastSync && <p className="text-[11.5px] text-mute mt-1">Zuletzt synchronisiert: {new Date(n.lastSync).toLocaleTimeString("de-DE")}</p>}
          </Card>
          <Card title="Dein Konto" icon="user">
            <p className="text-[12.5px] text-mute mb-1">Spieler-ID (für Support oder ein Testkonto beim Admin):</p>
            <div className="flex items-center gap-2 flex-wrap">
              <code className="online-id num" id="online-player-id">{n.userId}</code>
              <Btn small kind="ghost" onClick={() => copyId(n.userId, toast)} id="online-copy-id">
                <Icon name="copy" size={14} /> Kopieren
              </Btn>
            </div>
            {n.testMode ? (
              <p className="online-testmode mt-2" id="online-testmode" role="status">
                <Icon name="eye" size={14} /> <b>Testkonto:</b> Der Admin sieht live, wo deine Figur in Kesselbach ist und was sie im Spiel macht. Übertragen werden nur Spieldaten – keine Passwörter, keine Gerätedaten.
              </p>
            ) : (
              <p className="text-[11.5px] text-mute mt-2">Gespeichert werden nur Spieldaten: Spielname, Rang, Spielgeld, Ort im Spiel und deine Aktionen im Spiel – keine Passwörter, keine Gerätedaten, kein Standort.</p>
            )}
          </Card>
          <ReportCard players={n.players} toast={toast} />
          <Card title={`Spieler online (${n.players.length + 1})`} icon="users">
            <div className="grid gap-1 text-[13px]">
              <span>• {profile.name} (du)</span>
              {n.players.map((x) => (
                <span key={x.id}>
                  • {x.name} <span className="text-mute">· {D.RANKS[x.rank]?.short}</span>
                </span>
              ))}
            </div>
          </Card>
          <Card title="Globale Wahlen" icon="vote" right={<button className="hud-mini-btn" onClick={refresh}>Aktualisieren</button>}>
            {elections.length === 0 ? (
              <Empty icon="vote">Gerade läuft keine globale Wahl.</Empty>
            ) : (
              elections.map((e) => (
                <div key={e.id} className="card-flat mb-2">
                  <b className="block">{e.title}</b>
                  <span className="text-[12px] text-mute">{e.status === "open" ? `läuft bis ${new Date(e.ends_at).toLocaleString("de-DE")}` : `Gewonnen: ${e.winner_name || "—"}`}</span>
                  <div className="grid gap-1 mt-1.5">
                    {(e.candidates || []).sort((a, b) => b.votes - a.votes).map((c) => (
                      <div key={c.id} className="flex items-center gap-2 text-[13px]">
                        <span className="flex-1">{c.name} {c.party && <span className="text-mute">({D.PARTIES[c.party]?.short || c.party})</span>}</span>
                        <b className="num">{c.votes}</b>
                        {e.status === "open" && (
                          <Btn small kind="ghost" onClick={async () => { const r = await castVote(c.id); toast({ msg: r.error || "Stimme abgegeben.", tone: r.error ? "bad" : "good" }); refresh(); }}>
                            Wählen
                          </Btn>
                        )}
                      </div>
                    ))}
                  </div>
                  {e.status === "open" && (
                    <Btn small className="mt-1.5" onClick={async () => { const alter = p.alter ?? 30; const min = e.office === "praesident" ? PRAESIDENT_MIN_ALTER : 18; if (alter < min) return toast({ msg: `Kandidieren kannst du hier erst ab ${min} Jahren.`, tone: "bad" }); const r = await runForOffice(e.id, profile.name, p.party); toast({ msg: r.error || "Du kandidierst!", tone: r.error ? "bad" : "good" }); refresh(); }}>
                      Selbst kandidieren
                    </Btn>
                  )}
                </div>
              ))
            )}
          </Card>
        </>
      )}
    </div>
  );
}

async function copyId(id, toast) {
  try {
    await navigator.clipboard.writeText(id);
    toast({ msg: "Spieler-ID kopiert.", tone: "good", ms: 1600 });
  } catch {
    toast({ msg: `Deine Spieler-ID: ${id}`, tone: "neutral", ms: 6000 });
  }
}

// Spieler melden oder Fehler melden – landet auf der Admin-Seite unter „Meldungen“
function ReportCard({ players, toast }) {
  const [kind, setKind] = useState("fehler");
  const [target, setTarget] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const aboutPlayer = kind !== "fehler" && kind !== "sonstiges";
  const send = async () => {
    setBusy(true);
    const r = await sendReport(kind, body, aboutPlayer ? target || null : null);
    setBusy(false);
    if (r.ok) {
      setBody("");
      setTarget("");
      toast({ title: "Meldung gesendet", msg: "Danke! Das Admin-Team schaut sich das an.", tone: "good" });
    } else toast({ msg: r.reason, tone: "bad" });
  };
  return (
    <Card title="Melden" icon="alert">
      <div className="grid gap-2">
        <label className="field" htmlFor="rep-kind">
          <span className="field-label">Worum geht es?</span>
          <select id="rep-kind" className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
            {REPORT_KINDS.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        {aboutPlayer && (
          <label className="field" htmlFor="rep-target">
            <span className="field-label">Welcher Spieler?</span>
            <select id="rep-target" className="input" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">– nicht dabei / weiß nicht –</option>
              {players.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="field" htmlFor="rep-body">
          <span className="field-label">Was ist passiert?</span>
          <textarea id="rep-body" className="input" rows={3} maxLength={500} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Kurz beschreiben – wo und wann?" />
        </label>
        <Btn small onClick={send} disabled={busy || body.trim().length < 3} id="rep-send">
          <Icon name="send" size={14} /> {busy ? "Sende …" : "Meldung senden"}
        </Btn>
      </div>
    </Card>
  );
}

export function SupportApp() {
  const { g, toast } = useGame();
  const [list, setList] = useState([]);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [reply, setReply] = useState({});
  const load = async () => setList(await listTickets(false));
  useEffect(() => {
    load();
    const on = () => load();
    netBus.addEventListener("ticket", on);
    return () => netBus.removeEventListener("ticket", on);
  }, []);
  const send = async () => {
    if (!subject.trim() || !body.trim()) return toast({ msg: "Bitte Betreff und Nachricht eingeben.", tone: "bad" });
    const r = await openTicket(subject.trim().slice(0, 120), body.trim().slice(0, 1000), `${g.player.vorname} ${g.player.nachname}`);
    if (r.error) return toast({ msg: r.error, tone: "bad" });
    setSubject("");
    setBody("");
    toast({ msg: isOnline() ? "Ticket gesendet. Das Support-Team meldet sich hier im Chat." : "Offline gespeichert: Das Ticket bleibt auf diesem Gerät, bis das Spiel online ist.", tone: "good" });
    load();
  };
  return (
    <div className="stack" id="support-app">
      <Card title="Neues Ticket" icon="chat" accent>
        {!isOnline() && <p className="text-[12px] text-mute mb-2" id="support-offline">Du spielst offline. Tickets werden auf diesem Gerät gespeichert. Eine Antwort vom Support-Team gibt es erst, wenn das Spiel mit einem Online-Server verbunden ist.</p>}
        <div className="grid gap-2">
          <Field label="Betreff" id="ticket-subject" value={subject} onChange={setSubject} placeholder="z. B. Mein Bescheid kommt nicht" />
          <label className="field" htmlFor="ticket-body">
            <span className="text-[12px] text-mute">Nachricht</span>
            <textarea id="ticket-body" className="input" rows={3} value={body} onChange={(e) => setBody(e.target.value)} maxLength={1000} />
          </label>
          <Btn small onClick={send} id="ticket-send">
            <Icon name="send" size={14} /> Senden
          </Btn>
        </div>
      </Card>
      {list.map((t) => (
        <Card key={t.id} title={t.subject} icon="chat" right={<Chip toneName={t.status === "beantwortet" ? "good" : t.status === "geschlossen" ? "mute" : "warn"}>{t.status}</Chip>}>
          <div className="talk-body">
            {(t.messages || []).map((m) => (
              <p key={m.id} className={`talk-line ${m.is_admin ? "npc" : "me"}`}>
                {m.is_admin && <b className="block text-[11px] text-acc">Support-Team</b>}
                {m.body}
              </p>
            ))}
          </div>
          {t.status !== "geschlossen" && (
            <div className="flex gap-1.5 mt-2">
              <input className="input flex-1" value={reply[t.id] || ""} onChange={(e) => setReply((r) => ({ ...r, [t.id]: e.target.value }))} placeholder="Antworten …" aria-label="Antwort" />
              <Btn small onClick={async () => { if (!reply[t.id]?.trim()) return; await replyTicket(t.id, reply[t.id].trim()); setReply((r) => ({ ...r, [t.id]: "" })); load(); }}>
                <Icon name="send" size={14} />
              </Btn>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}
