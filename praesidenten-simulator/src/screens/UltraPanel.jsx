// =====================================================================
//  Einstellungen → Ultra-Pakete: einlesen, ansehen, entfernen
//  Spieleentwickler: Niyadim
// =====================================================================
import React, { useEffect, useRef, useState } from "react";
import { Btn, Icon } from "../ui.jsx";
import { ultraInit, importUltraPack, removeUltraPack, ultraSummary, fmtBytes, onUltraChange } from "../world/ultra.js";

export function UltraPanel({ quality, onUltra }) {
  const [sum, setSum] = useState(() => ultraSummary());
  const [busy, setBusy] = useState(null); // { name, p }
  const [msg, setMsg] = useState(null); // { ok, text }
  const [ask, setAsk] = useState(null); // Paket-ID, das entfernt werden soll
  const input = useRef(null);
  useEffect(() => {
    let live = true;
    ultraInit().then(() => live && setSum(ultraSummary()));
    const off = onUltraChange(() => live && setSum(ultraSummary()));
    return () => {
      live = false;
      off();
    };
  }, []);
  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setMsg(null);
    setBusy({ name: f.name, p: 0 });
    try {
      const p = await importUltraPack(f, (x) => setBusy({ name: f.name, p: x }));
      setMsg({ ok: true, text: `Eingelesen: „${p.title}“ (${fmtBytes(p.bytes)}).` });
    } catch (err) {
      setMsg({ ok: false, text: err?.message || String(err) });
    } finally {
      setBusy(null);
      setSum(ultraSummary());
    }
  };
  const remove = async (id) => {
    setAsk(null);
    setBusy({ name: "", p: -1, removing: true });
    try {
      await removeUltraPack(id);
      setMsg({ ok: true, text: "Paket entfernt. Der Speicher ist wieder frei." });
    } catch (err) {
      setMsg({ ok: false, text: err?.message || String(err) });
    } finally {
      setBusy(null);
      setSum(ultraSummary());
    }
  };
  return (
    <div className="card-flat grid gap-2" id="ultra-panel">
      <div className="flex items-center gap-2">
        <Icon name="star" size={15} className="text-acc" />
        <span className="font-semibold text-[14px]">Ultra-Pakete</span>
        {sum.count > 0 && <span className="text-[12px] text-mute ml-auto" id="ultra-total">{sum.count} {sum.count === 1 ? "Paket" : "Pakete"} · {fmtBytes(sum.bytes)}</span>}
      </div>
      <p className="text-[12px] text-mute leading-snug">
        Große Zusatzdateien für die Grafikstufe „Ultra“: Originalbilder der Menschen und der Gegenstände in Stadt und Räumen, dazu 59 echte Himmel für Tag, Abend und Nacht und doppelt so scharfe Wände und Böden. Paketdatei (*.prsultra) herunterladen und hier einlesen – sie wird ins Spiel kopiert, danach kannst du die Datei löschen.
      </p>
      {sum.packs.map((p) => (
        <div key={p.id} className="flex items-center gap-2 text-[13px]" id={`ultra-pack-${p.id}`}>
          <Icon name="check" size={14} className="text-good shrink-0" />
          <span className="min-w-0 flex-1 truncate">{p.title}</span>
          <span className="text-mute text-[12px] num">{fmtBytes(p.bytes)}</span>
          {ask === p.id ? (
            <>
              <Btn kind="danger" small onClick={() => remove(p.id)} id={`ultra-del-ok-${p.id}`}>Ja, entfernen</Btn>
              <Btn kind="ghost" small onClick={() => setAsk(null)}>Nein</Btn>
            </>
          ) : (
            <Btn kind="ghost" small onClick={() => setAsk(p.id)} disabled={!!busy} id={`ultra-del-${p.id}`}>Entfernen</Btn>
          )}
        </div>
      ))}
      {busy && (
        <div className="grid gap-1" id="ultra-busy">
          <span className="text-[12px] text-mute">{busy.removing ? "Entferne …" : busy.p < 0 ? `Speichere ${busy.name} … (kann bei großen Paketen einige Minuten dauern)` : `Lese ${busy.name} ein … ${Math.floor(busy.p * 100)} %`}</span>
          <div className="bar" style={{ height: 6 }}>
            <div className="bar-fill" style={{ width: `${busy.p < 0 ? 100 : Math.round(busy.p * 100)}%`, background: "var(--c-acc)", opacity: busy.p < 0 ? 0.5 : 1 }} />
          </div>
        </div>
      )}
      {msg && <p className={`text-[12.5px] ${msg.ok ? "text-good" : "text-bad"}`} id="ultra-msg" role="status">{msg.text}</p>}
      <input ref={input} type="file" className="hidden" id="ultra-file" onChange={pick} />
      <div className="flex gap-2 flex-wrap">
        <Btn kind="ghost" small onClick={() => input.current?.click()} disabled={!!busy} id="ultra-import">
          <Icon name="download" size={14} /> Ultra-Paket einlesen
        </Btn>
        {sum.count > 0 && quality !== "ultra" && (
          <Btn kind="primary" small onClick={onUltra} id="ultra-on">
            Grafik auf Ultra stellen
          </Btn>
        )}
      </div>
      {quality === "ultra" && sum.count === 0 && <p className="text-[12px] text-warn">„Ultra“ ist gewählt, aber noch kein Paket eingelesen – Spiegelungen, Licht und Schatten sind schon auf Ultra, nur Menschen, Gegenstände, Himmel, Wände und Böden haben noch die kleineren Bilder.</p>}
    </div>
  );
}
