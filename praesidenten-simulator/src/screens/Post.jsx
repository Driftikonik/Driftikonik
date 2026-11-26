import React, { useState } from "react";
import * as D from "../data.js";
import { fmtDate, fmtDay, fmtEUR } from "../util.js";
import { useGame, Card, Icon, Seg, Chip, Btn, Empty, Modal } from "../ui.jsx";
import { billTotal, plainName } from "../engine.js";

const CATS = { alle: "Alle", jobcenter: "Jobcenter", finanzen: "Finanzen", karriere: "Karriere", arbeit: "Arbeit", politik: "Politik", krise: "Krisen", mitspieler: "Mitspieler", reaktion: "Reaktionen", ereignis: "Ereignisse", leben: "Leben", bildung: "Bildung", system: "System" };

export function PostTab() {
  const { g, sub, setSub, openLetter, run } = useGame();
  const s = sub.post || "briefe";
  const [cat, setCat] = useState("alle");
  const unread = g.mail.filter((m) => !m.read).length;
  const logs = g.log.filter((l) => (cat === "alle" ? l.cat !== "geheim" : l.cat === cat));
  return (
    <div className="stack">
      <Seg
        id="seg-post"
        value={s}
        onChange={(v) => setSub("post", v)}
        items={[
          { id: "briefe", label: "Briefe", icon: "mail", badge: unread },
          { id: "log", label: "Protokoll", icon: "file" },
        ]}
      />
      {s === "briefe" && (
        <Card title="Briefkasten" icon="mail" right={unread ? <Btn small kind="ghost" onClick={() => run((d) => d.mail.forEach((m) => (m.read = true)))}>Alle gelesen</Btn> : null}>
          {g.mail.length ? (
            <div className="grid gap-1.5">
              {g.mail.map((m) => (
                <button key={m.id} className={`letter-row ${m.read ? "" : "unread"}`} onClick={() => openLetter(m.id)}>
                  <Icon name={m.kind === "rechnung" || m.kind === "mahnung" ? "wallet" : m.kind === "bescheid" ? "gavel" : m.kind === "konto" ? "card" : "mail"} size={16} className={m.important && !m.read ? "text-warn" : "text-mute"} />
                  <span className="flex-1 min-w-0 text-left">
                    <span className="block text-[11.5px] text-mute truncate">
                      {m.from} · {fmtDate(m.day)}
                    </span>
                    <span className="block text-[14px] truncate">{m.subject}</span>
                  </span>
                  {m.kind === "mahnung" && <Chip toneName="bad">Mahnung</Chip>}
                </button>
              ))}
            </div>
          ) : (
            <Empty icon="mail">Keine Post.</Empty>
          )}
        </Card>
      )}
      {s === "log" && (
        <Card title="Protokoll" icon="file">
          <div className="seg-wrap mb-2">
            <div className="seg seg-sm">
              {Object.entries(CATS).map(([k, l]) => (
                <button key={k} className={`seg-item ${cat === k ? "on" : ""}`} onClick={() => setCat(k)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-1">
            {logs.slice(0, 150).map((l) => (
              <div key={l.id} className={`log log-${l.tone}`}>
                <span className="num text-[11px] text-mute w-[70px] shrink-0">{fmtDate(l.day).slice(0, 6)}</span>
                <span className="text-[13px] leading-snug">{l.text}</span>
              </div>
            ))}
            {!logs.length && <Empty>Keine Einträge.</Empty>}
          </div>
        </Card>
      )}
    </div>
  );
}

export function LetterModal({ id, onClose }) {
  const { g, run, act } = useGame();
  const m = g?.mail.find((x) => x.id === id);
  React.useEffect(() => {
    if (m && !m.read) run((d) => {
      const x = d.mail.find((y) => y.id === id);
      if (x) x.read = true;
    });
  }, [id]);
  if (!m) return null;
  const bill = m.billId ? g.bills.find((b) => b.id === m.billId) : null;
  return (
    <Modal open={!!m} onClose={onClose} title={m.subject}>
      <article className="letter">
        <header className="letter-head">
          <div className="font-semibold">{m.from}</div>
          <div className="text-[12px] text-mute">Kesselbach, {fmtDate(m.day)}</div>
        </header>
        <div className="letter-addr">
          {plainName(g.player)}
          <br />
          {g.player.docs.strasse}
          <br />
          {D.PLZ} {D.ORT}
        </div>
        {m.az && <div className="letter-az">Aktenzeichen: {m.az}</div>}
        <h3 className="letter-subj">{m.subject}</h3>
        <pre className="letter-body">{m.body}</pre>
        {bill && !bill.paid && (
          <div className="mt-3">
            <Btn onClick={() => act("bill_pay", bill.id)} className="w-full">
              <Icon name="wallet" /> {fmtEUR(billTotal(bill), true)} bezahlen
            </Btn>
          </div>
        )}
        {bill?.paid && <Chip toneName="good">bezahlt</Chip>}
      </article>
    </Modal>
  );
}
