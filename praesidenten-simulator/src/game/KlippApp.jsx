// =====================================================================
//  Klipp-App im Ingame-Handy: Clips drehen, Statistik, Geld, Ausrüstung
//  Spieleentwickler: Niyatim
// =====================================================================
import React, { useEffect, useMemo, useState } from "react";
import { fmtEUR, fmtDay } from "../util.js";
import { useGame, Card, Icon, Btn, Seg, Chip, Spark, Row } from "../ui.jsx";
import * as K from "../social.js";
import * as L from "../world/layout.js";
import { worldStatus, worldClock } from "./status.js";
import { clockOf } from "../time.js";
import { postClip as netPostClip } from "../online/net.js";

// Drehort: Gebäude in der Nähe der letzten Position in der 3D-Stadt
function placeOf(g) {
  const w = g.world;
  if (!w || !Number.isFinite(w.x)) return null;
  let best = null, bd = 22;
  for (const b of L.BUILDINGS) {
    const d = L.door(b);
    const dist = Math.hypot(d.x - w.x, d.z - w.z);
    if (dist < bd) {
      bd = dist;
      best = b.id;
    }
  }
  return best;
}
function hourNow(g) {
  return Math.max(clockOf(g), worldClock.hours || 0) % 24;
}

export function KlippApp() {
  const ctx = useGame();
  const { g, run, toast, sfx } = ctx;
  const S = g.social || {};
  const p = g.player;
  const [tab, setTab] = useState("drehen");
  const [topic, setTopic] = useState(() => K.trends(g).topics[0]);
  const [hook, setHook] = useState("frage");
  const [len, setLen] = useState(30);
  const [label, setLabel] = useState(true);
  const [last, setLast] = useState(null);
  const loc = placeOf(g);
  const hour = hourNow(g);
  const tr = K.trends(g);
  // Konto beim ersten Öffnen anlegen
  useEffect(() => {
    if (!g.social) run((d) => K.ensureSocial(d));
  }, [!!g.social]);

  const doIt = (fn, hours = 0) => {
    const r = run((d) => {
      K.ensureSocial(d);
      const res = fn(d);
      // Drehen und Live-Streams kosten Zeit
      if (res && !res.error && hours) d.clock = Math.round((Math.max(clockOf(d), worldClock.hours || 0) + hours) * 100) / 100;
      return res;
    });
    if (!r) return null;
    if (r.error) {
      toast({ msg: r.error, tone: "bad" });
      sfx?.("fail");
    } else {
      toast({ title: r.title, msg: r.msg, tone: r.tone, deltas: r.deltas });
      sfx?.(r.tone === "bad" ? "fail" : "success");
    }
    return r;
  };
  const fc = useMemo(() => (g.social ? K.forecast(g, { topic, hook, len, loc, hour }) : { q: 0.3, low: 0, high: 0 }), [g, topic, hook, len, loc, hour]);
  const can = g.social ? K.canPost(g, { len }) : "Klipp wird eingerichtet …";
  const views30 = S.clips ? K.views30(g) : 0;
  const hist = (S.hist || []).map((x) => x.f);

  return (
    <div className="stack klipp">
      <div className="klipp-profile">
        <span className="klipp-logo" aria-hidden="true">
          <Icon name="video" size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <b className="block truncate">{S.handle || "@" + p.vorname.toLowerCase()}</b>
          <span className="block text-[12px] text-mute">Klipp · Kurzvideos aus Kesselbach</span>
        </div>
        <Spark data={hist.length > 1 ? hist : [0, p.followers]} w={84} h={30} />
      </div>
      <div className="klipp-stats">
        <div>
          <b className="num">{K.fmtNumS(Math.round(p.followers))}</b>
          <span>Follower</span>
        </div>
        <div>
          <b className="num">{K.fmtNumS(S.likes || 0)}</b>
          <span>Likes</span>
        </div>
        <div>
          <b className="num">{K.fmtNumS(views30)}</b>
          <span>Aufrufe 30 T.</span>
        </div>
        <div>
          <b className="num">{fmtEUR((S.balance || 0) + 0, true)}</b>
          <span>Guthaben</span>
        </div>
      </div>
      <Seg
        id="seg-klipp"
        value={tab}
        onChange={setTab}
        items={[
          { id: "drehen", label: "Drehen", icon: "video" },
          { id: "clips", label: "Clips", icon: "chart", badge: (S.clips || []).filter((c) => c.age < 2).length || 0 },
          { id: "geld", label: "Geld", icon: "wallet", badge: (S.offers || []).length || 0 },
          { id: "shop", label: "Ausrüstung", icon: "cart" },
        ]}
      />

      {tab === "drehen" && (
        <>
          <Card title="Heute im Trend" icon="trending">
            <div className="flex flex-wrap gap-1.5">
              {tr.topics.map((t) => (
                <Chip key={t} toneName="warn">
                  🔥 {K.TOPICS[t].name}
                </Chip>
              ))}
              <Chip toneName="mute">♪ {tr.sound}</Chip>
              <Chip toneName="mute">{tr.hashtag}</Chip>
            </div>
            <p className="text-[12px] text-mute mt-2">Beste Zeit zum Posten: 18–22 Uhr. Jetzt: {String(Math.floor(hour)).padStart(2, "0")} Uhr. Drehort: {loc ? L.byId[loc].name : "unterwegs"}.</p>
          </Card>
          <Card title="Thema" icon="star">
            <div className="klipp-topics">
              {Object.entries(K.TOPICS).map(([id, t]) => (
                <button key={id} className={`pick ${topic === id ? "on" : ""}`} onClick={() => setTopic(id)} id={`klipp-topic-${id}`}>
                  <span className="flex items-center gap-1.5 font-semibold text-[13.5px]">
                    <Icon name={t.icon} size={14} /> {t.name} {tr.topics.includes(id) && "🔥"}
                  </span>
                  <span className="text-[11.5px] text-mute leading-snug">{t.desc}</span>
                </button>
              ))}
            </div>
          </Card>
          <Card title="Einstieg und Länge" icon="video">
            <span className="field-label block mb-1">Hook (die ersten 2 Sekunden)</span>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {Object.entries(K.HOOKS).map(([id, h]) => (
                <button key={id} className={`chip-btn ${hook === id ? "on" : ""}`} onClick={() => setHook(id)} id={`klipp-hook-${id}`}>
                  {h.name}
                </button>
              ))}
            </div>
            <span className="field-label block mb-1">Länge</span>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(K.LENGTHS).map(([id, l]) => (
                <button key={id} className={`chip-btn ${String(len) === id ? "on" : ""}`} onClick={() => setLen(Number(id))} id={`klipp-len-${id}`}>
                  {l.name} · ⚡{l.energie}
                </button>
              ))}
            </div>
            <p className="text-[11.5px] text-mute mt-2">Nur Clips über einer Minute werden im Creator-Programm bezahlt. Kurze Clips bringen mehr Reichweite.</p>
          </Card>
          {S.deal && (
            <Card title={`Kooperation: ${S.deal.brand}`} icon="award" accent>
              <p className="text-[13px] mb-2">Dein nächster Clip wird der Werbeclip. Honorar: {fmtEUR(S.deal.pay)}.</p>
              <label className="toggle-row" htmlFor="klipp-label">
                <span>
                  <span className="block font-semibold text-[14px]">Als „Werbung“ kennzeichnen</span>
                  <span className="block text-[12px] text-mute">Pflicht nach § 5a UWG. Ohne Kennzeichnung drohen Abmahnungen.</span>
                </span>
                <input id="klipp-label" type="checkbox" className="toggle" checked={label} onChange={(e) => setLabel(e.target.checked)} />
              </label>
            </Card>
          )}
          <div className="klipp-post">
            <div className="text-[12.5px] text-mute">
              Qualität <b className="text-fg num">{Math.round(fc.q * 100)} %</b> · erwartet <b className="text-fg num">{K.fmtNumS(fc.low)}–{K.fmtNumS(fc.high)}</b> Aufrufe
            </div>
            <Btn
              className="w-full"
              id="klipp-post"
              disabled={can !== true}
              onClick={() => {
                const r = doIt((d) => K.postClip(d, { topic, hook, len, loc, hour, sponsored: !!d.social?.deal, label }), K.LENGTHS[len].hours);
                if (r && !r.error) {
                  setLast(r.clip);
                  // online: Beitrag für Trends und Moderation spiegeln
                  if (r.clip) netPostClip({ id: r.clip.id, title: `${K.TOPICS[r.clip.topic]?.name || "Clip"} · ${g.social?.handle || ""}`, tags: [K.trends(g).hashtag], views: r.clip.views });
                }
              }}
            >
              <Icon name="video" /> Clip drehen und posten
            </Btn>
            {can !== true && <p className="text-[12px] text-bad mt-1">{can}</p>}
          </div>
          {last && <ClipRow c={(S.clips || []).find((x) => x.id === last.id) || last} />}
        </>
      )}

      {tab === "clips" && (
        <Card title="Deine Clips" icon="chart" sub={`${(S.clips || []).length} veröffentlicht`}>
          {(S.clips || []).length === 0 && <p className="text-mute text-[13px]">Noch keine Clips. Dreh deinen ersten im Tab „Drehen“.</p>}
          <div className="grid gap-2">
            {(S.clips || []).slice(0, 25).map((c) => (
              <ClipRow key={c.id} c={c} />
            ))}
          </div>
        </Card>
      )}

      {tab === "geld" && <Money g={g} S={S} doIt={doIt} views30={views30} />}

      {tab === "shop" && (
        <Card title="Ausrüstung" icon="cart" sub={`Qualität jetzt: ${g.social ? Math.round(K.quality(g) * 100) : 28} %`}>
          <div className="grid gap-2">
            {Object.entries(K.GEAR).map(([id, it]) => (
              <div key={id} className="klipp-gear">
                <div className="min-w-0 flex-1">
                  <b className="block text-[14px]">{it.name}</b>
                  <span className="block text-[12px] text-mute">
                    {it.desc} · +{Math.round(it.q * 100)} % Qualität
                  </span>
                </div>
                {S.gear?.[id] ? (
                  <Chip toneName="good">Gekauft</Chip>
                ) : (
                  <Btn small kind="ghost" onClick={() => doIt((d) => K.buyGear(d, id))} id={`klipp-buy-${id}`}>
                    {fmtEUR(it.price, it.price % 1 !== 0)}
                  </Btn>
                )}
              </div>
            ))}
          </div>
          <p className="text-[12px] text-mute mt-2">Erfahrung als Creator: {Math.round(S.skill || 0)} / 100 – steigt mit jedem Clip.</p>
        </Card>
      )}
    </div>
  );
}

function ClipRow({ c }) {
  const t = K.TOPICS[c.topic];
  return (
    <div className={`klipp-clip ${c.flag ? "flag" : ""}`}>
      <span className="klipp-thumb" aria-hidden="true">
        <Icon name={t.icon} size={18} />
        <span className="num">{c.len === 60 ? "1:12" : "0:" + c.len}</span>
      </span>
      <div className="min-w-0 flex-1">
        <b className="block text-[13.5px] truncate">
          {t.name} {c.viral && "🚀 viral"} {c.sponsored && <span className="text-mute">· {c.label ? "Werbung" : "ohne Kennzeichnung"}</span>}
        </b>
        <span className="block text-[12px] text-mute num">
          {fmtDay(c.day)} · ▶ {K.fmtNumS(c.views)} · ♥ {K.fmtNumS(c.likes)} · 💬 {K.fmtNumS(c.comments)} · +{K.fmtNumS(Math.max(0, c.gained))} Follower
          {c.earned > 0 ? ` · ${fmtEUR(c.earned, true)}` : ""}
        </span>
        {c.flag === "removed" && <span className="block text-[12px] text-bad">Entfernt: Verstoß gegen die Community-Richtlinien</span>}
        {c.flag === "shitstorm" && <span className="block text-[12px] text-bad">Shitstorm in den Kommentaren</span>}
        {c.comm?.length > 0 && <span className="block text-[12px] mt-0.5 truncate">💬 „{c.comm[0]}“</span>}
      </div>
    </div>
  );
}

function Money({ g, S, doIt, views30 }) {
  const p = g.player;
  const status = S.clips ? K.programStatus(g) : [];
  const tax = S.clips ? K.taxHint(g) : { year: 0, reserve: 0, free: 12096 };
  return (
    <>
      <Card title="Creator-Programm" icon="award" sub={S.program ? "Aktiv: Clips über 1 Minute werden bezahlt" : "Bezahlung pro 1.000 qualifizierte Aufrufe"}>
        {!S.program && (
          <>
            <div className="grid gap-1 mb-2">
              {status.map((x) => (
                <Row key={x.label} label={x.label} value={x.ok ? "✓" : x.have.toLocaleString("de-DE")} />
              ))}
            </div>
            <Btn small onClick={() => doIt((d) => K.joinProgram(d))} disabled={!status.every((x) => x.ok)} id="klipp-join">
              Beitreten
            </Btn>
          </>
        )}
        <p className="text-[12px] text-mute mt-2">
          Vergütung ca. {K.RPM[0].toFixed(2).replace(".", ",")}–{K.RPM[1].toFixed(2).replace(".", ",")} € pro 1.000 qualifizierte Aufrufe. Auszahlung am Monatsanfang ab 10 € Guthaben. Live-Geschenke ab 1.000 Followern (Plattform behält ca. 50 %).
        </p>
        <div className="flex gap-2 mt-2 flex-wrap">
          <Btn small kind="ghost" onClick={() => doIt((d) => K.goLive(d), 1)} disabled={p.followers < 1000 || S.lastLive === g.day} id="klipp-live">
            <Icon name="activity" size={14} /> Live gehen (1 Std.)
          </Btn>
        </div>
      </Card>
      <Card title="Kooperationsanfragen" icon="mail" sub={p.followers < 5000 ? "Ab etwa 5.000 Followern melden sich Marken" : `${(S.offers || []).length} offen`}>
        {(S.offers || []).length === 0 && <p className="text-[13px] text-mute">Gerade keine Anfragen.</p>}
        <div className="grid gap-2">
          {(S.offers || []).map((o) => (
            <div key={o.id} className="klipp-gear">
              <div className="min-w-0 flex-1">
                <b className="block text-[14px]">
                  {o.brand} {o.shady && <span className="text-bad text-[12px]">· Glücksspiel</span>}
                </b>
                <span className="block text-[12px] text-mute">
                  {fmtEUR(o.pay)} für einen Werbeclip · gültig bis {fmtDay(o.until)}
                </span>
              </div>
              <div className="flex gap-1">
                <Btn small onClick={() => doIt((d) => K.acceptOffer(d, o.id))}>Annehmen</Btn>
                <Btn small kind="ghost" onClick={() => doIt((d) => K.declineOffer(d, o.id))}>
                  Nein
                </Btn>
              </div>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Steuern und Pflichten" icon="landmark">
        <Row label="Einnahmen dieses Jahr" value={fmtEUR(tax.year, true)} />
        <Row label="Einnahmen gesamt" value={fmtEUR(S.earnedTotal || 0, true)} />
        <Row label="Steuerrücklage (Schätzung)" value={fmtEUR(tax.reserve, true)} />
        <Row label="Gewerbe" value={S.gewerbe ? "angemeldet" : "nicht angemeldet"} />
        <p className="text-[12px] text-mute mt-2">
          Einnahmen über dem Grundfreibetrag ({fmtEUR(tax.free)}) sind steuerpflichtig. Regelmäßige Einnahmen brauchen eine Gewerbeanmeldung.
          {p.bg.status === "bewilligt" && " Wer Bürgergeld bekommt, muss Einnahmen dem Jobcenter melden – sie werden angerechnet."}
        </p>
        {!S.gewerbe && (
          <Btn small kind="ghost" className="mt-2" onClick={() => doIt((d) => K.registerGewerbe(d))} id="klipp-gewerbe">
            Gewerbe anmelden (26 €)
          </Btn>
        )}
        {p.bg.needsVM && (
          <p className="text-[12.5px] text-bad mt-2">
            <Icon name="alert" size={13} /> Veränderungsmitteilung fehlt – im Jobcenter abgeben (Karriere-App oder Schalter 1).
          </p>
        )}
      </Card>
    </>
  );
}
