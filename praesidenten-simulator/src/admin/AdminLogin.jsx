// Login für die Admin-Konsole. Nach erfolgreicher Anmeldung gilt sie für die laufende Browsersitzung.
import React, { useEffect, useRef, useState } from "react";
import { Icon, Modal } from "../ui.jsx";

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
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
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
  const submit = (e) => {
    e.preventDefault();
    if (locked) return;
    if (pw === KEY) {
      setFails(0);
      adminSession.start();
      onOk();
      return;
    }
    const f = fails + 1;
    setFails(f);
    setErr(f >= 3 ? "Zugriff verweigert. Konsole für 30 Sekunden gesperrt." : `Zugriff verweigert (${f}/3).`);
    if (f >= 3) {
      setLock(Date.now() + 30000);
      setFails(0);
    }
    setPw("");
  };
  return (
    <Modal open={open} onClose={onClose} title="Admin-Login">
      <form onSubmit={submit} className="grid gap-3">
        <div className="sys-login">
          <Icon name="terminal" size={18} />
          <span className="num text-[12.5px]">root@kesselbach-gov:~$ authenticate</span>
        </div>
        <label className="field" htmlFor="admin-pw">
          <span className="field-label">Passwort</span>
          <input id="admin-pw" ref={ref} className="input num" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="off" disabled={locked} />
        </label>
        {err && <p className="text-[13px] text-bad">{locked ? `Gesperrt: noch ${Math.ceil((lock - now) / 1000)} s` : err}</p>}
        <button type="submit" className="btn btn-primary" disabled={locked} id="admin-submit">
          <Icon name="key" /> Anmelden
        </button>
        <p className="text-[12px] text-mute">Die Anmeldung gilt, bis du den Browser schließt oder dich in der Konsole abmeldest.</p>
      </form>
    </Modal>
  );
}
