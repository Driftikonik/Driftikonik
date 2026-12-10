// Login für die Admin-Konsole im Spiel.
// • Online: NUR mit dem Admin-Konto (E-Mail + Passwort). Die Rechte prüft der Server (is_admin).
// • Offline: lokales Passwort – öffnet nur die lokalen Werkzeuge (wirken nur in diesem Spiel
//   und auf die KI-Mitspieler). Es gibt online keinerlei Rechte.
// Nach erfolgreicher Anmeldung gilt sie für die laufende Browsersitzung.
import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon, Modal } from "../ui.jsx";
import { netState, adminAccountLogin } from "../online/net.js";

const KEY = ["nid", "irab", "23"].join("");
const SESSION = "praesim-admin-session";

export const adminSession = {
  active() {
    try {
      return sessionStorage.getItem(SESSION) === "1";
    } catch (e) {
      return false;
    }
  },
  start() {
    try {
      sessionStorage.setItem(SESSION, "1");
    } catch (e) {
      /* ohne Sitzungsspeicher: jedes Mal anmelden */
    }
  },
  end() {
    try {
      sessionStorage.removeItem(SESSION);
    } catch (e) {
      /* egal */
    }
  },
};

export function AdminLogin({ open, onClose, onOk }) {
  const n = useSyncExternalStore(netState.sub, netState.get, netState.get);
  const online = n.mode === "online";
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [fails, setFails] = useState(0);
  const [lock, setLock] = useState(0);
  const [now, setNow] = useState(Date.now());
  const ref = useRef(null);
  useEffect(() => {
    if (open) setTimeout(() => ref.current?.focus(), 50);
    else {
      setPw("");
      setErr("");
    }
  }, [open]);
  useEffect(() => {
    if (!lock) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [lock]);
  if (!open) return null;
  const locked = lock > now;
  const fail = (msg) => {
    const f = fails + 1;
    setFails(f);
    setErr(f >= 3 ? "Zugriff verweigert. Konsole für 30 Sekunden gesperrt." : `${msg} (${f}/3)`);
    if (f >= 3) {
      setLock(Date.now() + 30000);
      setFails(0);
    }
    setPw("");
  };
  const submit = async (e) => {
    e.preventDefault();
    if (locked || busy) return;
    if (online) {
      setBusy(true);
      setErr("");
      const r = await adminAccountLogin(email, pw);
      setBusy(false);
      if (r.ok) {
        setFails(0);
        setPw("");
        adminSession.start();
        onOk();
      } else fail(r.reason || "Anmeldung fehlgeschlagen.");
      return;
    }
    if (pw === KEY) {
      setFails(0);
      adminSession.start();
      onOk();
      return;
    }
    fail("Zugriff verweigert.");
  };
  return (
    <Modal open={open} onClose={onClose} title={online ? "Admin-Konto" : "Admin-Login (offline)"}>
      <form onSubmit={submit} className="grid gap-3">
        <div className="sys-login">
          <Icon name={online ? "shield" : "terminal"} size={18} />
          <span className="num text-[12.5px]">{online ? "Server-Anmeldung · Rechte prüft der Server" : "root@kesselbach-gov:~$ authenticate"}</span>
        </div>
        {online && (
          <label className="field" htmlFor="admin-email">
            <span className="field-label">E-Mail des Admin-Kontos</span>
            <input id="admin-email" ref={ref} className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" disabled={locked || busy} />
          </label>
        )}
        <label className="field" htmlFor="admin-pw">
          <span className="field-label">Passwort</span>
          <input id="admin-pw" ref={online ? undefined : ref} className="input num" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={online ? "current-password" : "off"} disabled={locked || busy} />
        </label>
        {err && (
          <p className="text-[13px] text-bad" id="admin-msg" role="alert">
            {locked ? `Gesperrt: noch ${Math.ceil((lock - now) / 1000)} s` : err}
          </p>
        )}
        <button type="submit" className="btn btn-primary" disabled={locked || busy} id="admin-submit">
          <Icon name="key" /> {busy ? "Prüfe …" : "Anmelden"}
        </button>
        <p className="text-[12px] text-mute">
          {online
            ? "Online gibt es Admin-Rechte nur mit dem Admin-Konto. Für die Übersicht aller Spieler gibt es die Admin-Seite (admin.html)."
            : "Offline öffnet das Passwort nur die lokalen Werkzeuge – sie wirken nur in diesem Spiel. Die Anmeldung gilt, bis du den Browser schließt oder dich abmeldest."}
        </p>
      </form>
    </Modal>
  );
}
