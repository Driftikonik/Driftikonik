// =====================================================================
//  Server-Einblendungen: Breaking News, Wartungs-Countdown und -Sperre,
//  eingefroren, gekickt, gebannt (online und offline)
//  Spieleentwickler: Niyatim
// =====================================================================
import React, { useEffect, useRef, useState } from "react";
import { useGame, Icon, Btn } from "../ui.jsx";
import { useNet } from "./OnlineApps.jsx";
import { cloudSave, adminServer } from "../online/net.js";
import { adminSession } from "../admin/AdminLogin.jsx";
import { applyAdminEvent } from "../admin/live.js";

const mmss = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

export function ServerOverlays({ onTitle }) {
  const { g, run, saveNow } = useGame();
  const n = useNet();
  const [now, setNow] = useState(Date.now());
  const savedRef = useRef(0);
  const S = g.server || {};
  const news = S.news && Date.now() - S.news.at < 30000 ? S.news : null;
  const M = S.maintenance;
  useEffect(() => {
    if (!news && !M) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [!!news, !!M]);
  const left = M ? M.at - now : 0;
  const locked = M && left <= 0;
  useEffect(() => {
    if (locked && savedRef.current !== M.at) {
      savedRef.current = M.at;
      saveNow?.();
      cloudSave(g, true);
    }
  }, [locked]);
  const frozen = !!S.frozen?.p;
  const kicked = S.kicked?.p === g.day;
  const banned = S.banned?.p || (n.mode === "banned" ? n.reason : null);
  const isAdmin = adminSession.active();
  return (
    <>
      {news && (
        <div className="breaking" role="alert" id="breaking-news">
          <span className="breaking-k">EILMELDUNG</span>
          <span className="breaking-t">
            <span>{news.text}</span>
          </span>
        </div>
      )}
      {M && !locked && (
        <div className="maint-bar" role="status" id="maint-bar">
          <Icon name="settings" size={14} /> Wartung in <b className="num">{mmss(left)}</b> · {M.msg} · Dein Spiel wird automatisch gespeichert.
        </div>
      )}
      {(locked || frozen || kicked || banned) && (
        <div className="server-lock" role="alertdialog" id="server-lock">
          <div className="server-lock-box">
            <Icon name={locked ? "settings" : frozen ? "lock" : "alert"} size={40} />
            <b className="block text-[20px] mt-2">{banned ? "Gesperrt" : kicked ? "Vom Server geworfen" : frozen ? "Eingefroren" : "Server-Wartung"}</b>
            <p className="text-[14px] mt-2">
              {banned
                ? `Dein Konto wurde von der Administration gesperrt: ${banned}`
                : kicked
                ? "Die Admin-Polizei hat dich aus der Stadt entfernt. Du kannst morgen (nächster Spieltag) wieder in die Stadt."
                : frozen
                ? "Die Admin-Polizei hat deine Figur eingefroren. Bitte warte, bis ein Admin dich wieder freigibt."
                : `${M.msg}. Dein Spielstand wurde gespeichert. Gleich geht es weiter.`}
            </p>
            <div className="flex gap-2 justify-center mt-3 flex-wrap">
              {(kicked || banned) && <Btn onClick={onTitle}>Zum Hauptmenü</Btn>}
              {isAdmin && (locked || frozen) && (
                <Btn
                  kind="ghost"
                  onClick={() => {
                    run((d) => applyAdminEvent(d, locked ? { type: "maintenance", payload: { off: true }, target: "all", byAdmin: true } : { type: "unfreeze", target: "p", byAdmin: true }));
                    if (locked) adminServer({ maintenance: false, maintenance_at: null });
                  }}
                  id="lock-admin-end"
                >
                  {locked ? "Wartung beenden (Admin)" : "Auftauen (Admin)"}
                </Btn>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
