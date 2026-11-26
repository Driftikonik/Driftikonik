import React, { useEffect, useState } from "react";
import * as D from "../data.js";
import { fmtEUR, fmtNum, fmtDay } from "../util.js";
import { useGame, Card, Meter, Icon, ActionBtn, Seg, Chip, Row, Bar, Btn, Empty, Modal, Avatar, PartyChip } from "../ui.jsx";
import { fullName, rankTitle, wealth } from "../engine.js";
import { assetImage } from "../sound.js";
import { World3D } from "../world/World3D.jsx";

const BG_LABEL = { none: "kein Antrag", eingereicht: "Antrag eingereicht", pruefung: "Antrag in Prüfung", nachforderung: "Nachforderung", bewilligt: "Bürgergeld bewilligt", abgelehnt: "abgelehnt", beendet: "beendet", aufgehoben: "aufgehoben" };
const MOOD = { gestresst: ["gestresst", "warn"], pleite: ["pleite", "bad"], freundlich: ["freundlich zu dir", "good"], feindselig: ["feindselig", "bad"], neutral: ["neutral", "mute"] };

function ago(t) {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  return s < 60 ? `vor ${s} s` : `vor ${Math.round(s / 60)} min`;
}

export function WeltTab() {
  const { g, sub, setSub } = useGame();
  const s = sub.welt || "stadt";
  return (
    <div className="stack">
      <Seg
        id="seg-welt"
        value={s}
        onChange={(v) => setSub("welt", v)}
        items={[
          { id: "stadt", label: "3D-Stadt", icon: "globe" },
          { id: "mitspieler", label: "Mitspieler", icon: "users" },
          { id: "live", label: "Live", icon: "activity" },
          { id: "rangliste", label: "Rangliste", icon: "trophy" },
          { id: "medien", label: "Medien", icon: "megaphone" },
        ]}
      />
      {s === "stadt" && <World3D />}
      {s === "mitspieler" && <Players />}
      {s === "live" && <Live />}
      {s === "rangliste" && <Ranking />}
      {s === "medien" && <Media />}
    </div>
  );
}

function Players() {
  const { g } = useGame();
  const [open, setOpen] = useState(null);
  const b = open ? g.bots.find((x) => x.id === open) : null;
  const p = g.player;
  return (
    <>
      <p className="text-[12.5px] text-mute px-1 flex items-center gap-1.5">
        <span className="live-dot" /> 10 Mitspieler online · Aktionen aktualisieren sich in Echtzeit
      </p>
      {[...g.bots]
        .sort((a, b2) => b2.rank - a.rank)
        .map((x) => (
          <button key={x.id} className="player" onClick={() => setOpen(x.id)} id={`player-${x.id}`}>
            <Avatar p={x} size={44} img={assetImage(`portraits.${x.id}`)} />
            <span className="min-w-0 flex-1 text-left">
              <span className="flex items-center gap-1.5 flex-wrap">
                <b className="text-[14.5px] truncate">{fullName(x)}</b>
                <PartyChip party={x.party} />
                {x.warnedUntil > g.day && <Chip toneName="bad">⚠ Systemwarnung</Chip>}
                {x.ally && <Chip toneName="good">Bündnis</Chip>}
              </span>
              <span className="block text-[12px] text-mute truncate">
                {rankTitle(g, x)} · {x.alter} J. · {x.beruf}
              </span>
              <span className="block text-[12.5px] mt-0.5 truncate">
                <span className="live-dot" /> {x.current}
              </span>
              <span className="grid grid-cols-3 gap-2 mt-1.5">
                <span>
                  <span className="text-[10.5px] text-mute">Beliebtheit</span>
                  <Bar value={x.beliebtheit} h={3} toneName="good" />
                </span>
                <span>
                  <span className="text-[10.5px] text-mute">Stress</span>
                  <Bar value={x.stress} h={3} toneName={x.stress > 70 ? "bad" : "warn"} />
                </span>
                <span>
                  <span className="text-[10.5px] text-mute">Beziehung</span>
                  <Bar value={x.relation + 100} max={200} h={3} toneName={x.relation >= 0 ? "acc" : "bad"} />
                </span>
              </span>
            </span>
          </button>
        ))}
      <Modal open={!!b} onClose={() => setOpen(null)} title={b ? fullName(b) : ""}>
        {b && (
          <div className="grid gap-3">
            <div className="flex items-center gap-3">
              <Avatar p={b} size={56} img={assetImage(`portraits.${b.id}`)} />
              <div>
                <div className="font-semibold">{rankTitle(g, b)}</div>
                <div className="text-[12.5px] text-mute">
                  {b.alter} Jahre · {b.beruf} · {b.ort}
                </div>
                <div className="flex gap-1 mt-1 flex-wrap">
                  <PartyChip party={b.party} />
                  <Chip toneName={MOOD[b.mood]?.[1]}>{MOOD[b.mood]?.[0]}</Chip>
                </div>
              </div>
            </div>
            <div className="note">
              <span className="live-dot" /> {b.current}
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2">
              <Meter k="beliebtheit" value={b.beliebtheit} />
              <Meter k="ansehen" value={b.ansehen} />
              <Meter k="stress" value={b.stress} />
              <Meter k="netzwerk" value={b.netzwerk} />
            </div>
            <Row label="Beziehung zu dir" value={`${b.relation > 0 ? "+" : ""}${Math.round(b.relation)}`} />
            <Row label="Vermögen (geschätzt)" value={b.money > 100000 ? "wohlhabend" : b.money > 10000 ? "solide" : b.money > 0 ? "knapp" : "verschuldet"} />
            {b.rank <= 1 && <Row label="Jobcenter" value={BG_LABEL[b.bg.status]} />}
            <Row label="Follower" value={fmtNum(b.followers, 0)} />
            <div>
              <h4 className="h4 mb-1">Zuletzt</h4>
              {b.history.slice(0, 5).map((h, i) => (
                <Row key={i} label={fmtDay(Math.max(1, h.day))} value={h.t} />
              ))}
            </div>
            <div className="grid gap-2">
              <ActionBtn id="bot_kontakt" arg={b.id} icon="users" />
              <ActionBtn id="bot_kritik" arg={b.id} icon="megaphone" />
              {b.bg.status === "nachforderung" && <ActionBtn id="bot_hilfe" arg={b.id} icon="heart" />}
              {p.rank >= 6 && <ActionBtn id="mdb_anfrage" arg={b.id} icon="file" />}
              {(p.hidden.kompromat || []).includes(b.id) && (
                <>
                  <ActionBtn id="kompromat_nutzen" arg={{ botId: b.id, mode: "erpressen" }} icon="wallet" confirm />
                  <ActionBtn id="kompromat_nutzen" arg={{ botId: b.id, mode: "veroeffentlichen" }} icon="megaphone" confirm />
                </>
              )}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

function Live() {
  const { g } = useGame();
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 5000);
    return () => clearInterval(t);
  }, []);
  return (
    <Card title="Live-Aktivität" icon="activity" sub="Was die Mitspieler gerade tun">
      {g.live.length ? (
        <div className="grid gap-1.5">
          {g.live.map((e, i) => {
            const b = g.bots.find((x) => x.id === e.id);
            return (
              <div key={e.t + "-" + i} className={`feed ${e.alarm ? "feed-alarm" : ""}`}>
                <Avatar p={b} size={28} />
                <span className="flex-1 min-w-0 text-[13px]">
                  <b>{b ? fullName(b) : "?"}</b> {e.text}
                </span>
                <span className="text-[11px] text-mute num shrink-0">{ago(e.t)}</span>
              </div>
            );
          })}
        </div>
      ) : (
        <Empty icon="clock">Gleich geht es los …</Empty>
      )}
    </Card>
  );
}

function Ranking() {
  const { g } = useGame();
  const all = [g.player, ...g.bots].sort((a, b) => b.rank - a.rank || b.beliebtheit - a.beliebtheit);
  const rich = [g.player, ...g.bots].sort((a, b) => wealth(g, b) - wealth(g, a));
  return (
    <>
      <Card title="Machtrangliste" icon="trophy">
        {all.map((x, i) => (
          <div key={x.id} className={`rank-row ${x.isPlayer ? "me" : ""}`}>
            <span className="num w-6 text-mute">{i + 1}.</span>
            <Avatar p={x} size={28} />
            <span className="flex-1 min-w-0">
              <b className="block truncate text-[13.5px]">
                {fullName(x)}
                {x.isPlayer ? " (du)" : ""}
              </b>
              <span className="block text-[11.5px] text-mute truncate">{rankTitle(g, x)}</span>
            </span>
            <span className="num text-[12.5px]">{Math.round(x.beliebtheit)} %</span>
          </div>
        ))}
      </Card>
      <Card title="Vermögensrangliste (Schätzung)" icon="wallet">
        {rich.map((x, i) => (
          <div key={x.id} className={`rank-row ${x.isPlayer ? "me" : ""}`}>
            <span className="num w-6 text-mute">{i + 1}.</span>
            <span className="flex-1 truncate text-[13.5px]">
              {fullName(x)}
              {x.isPlayer ? " (du)" : ""}
            </span>
            <span className="num text-[12.5px]">{x.isPlayer ? fmtEUR(wealth(g, x)) : wealth(g, x) > 1e6 ? "Millionär" : wealth(g, x) > 1e5 ? "> 100.000 €" : wealth(g, x) > 1e4 ? "> 10.000 €" : wealth(g, x) > 0 ? "< 10.000 €" : "Schulden"}</span>
          </div>
        ))}
      </Card>
    </>
  );
}

function Media() {
  const { g } = useGame();
  const [mine, setMine] = useState(false);
  const list = g.news.filter((n) => !mine || n.about === "p");
  return (
    <Card title="Medienspiegel" icon="megaphone" right={<Btn small kind="ghost" onClick={() => setMine(!mine)}>{mine ? "Alle" : "Über mich"}</Btn>}>
      {list.length ? (
        <div className="grid gap-2">
          {list.slice(0, 40).map((n) => (
            <div key={n.id} className={`news news-${n.tone}`}>
              <span className="text-[11px] uppercase tracking-wider text-mute">
                {D.MEDIA[n.src] || n.src} · {fmtDay(n.day)}
              </span>
              <span className="text-[14px] font-semibold leading-snug">{n.text}</span>
            </div>
          ))}
        </div>
      ) : (
        <Empty>Noch keine Berichte über dich. Das ändert sich mit dem ersten Amt.</Empty>
      )}
    </Card>
  );
}
