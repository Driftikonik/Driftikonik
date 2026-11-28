// =====================================================================
//  3D-Hintergrund für Titelbild und Charaktererstellung
//  Die Kamera kreist über Kesselbach, die Tageszeit läuft im Zeitraffer.
// =====================================================================
import React, { useEffect, useRef, useState } from "react";
import { CityWorld, resolveQuality, webglAvailable } from "./CityWorld.js";
import { AvatarPreview } from "./avatar.js";
import { isTouch } from "./World3D.jsx";

export function CityBackdrop({ className = "", clock = 17.2 }) {
  const ref = useRef(null);
  const [ok, setOk] = useState(() => webglAvailable());
  useEffect(() => {
    if (!ok) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let w;
    try {
      w = new CityWorld(ref.current, { showcase: true, quality: resolveQuality(isTouch() ? "niedrig" : "mittel"), clock });
    } catch (e) {
      console.warn(e);
      setOk(false);
      return;
    }
    let raf = 0, last = performance.now();
    const frame = (t) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      if (!document.hidden) {
        w.update(dt, null);
        w.render();
      }
      if (!reduce) raf = requestAnimationFrame(frame);
    };
    let alive = true;
    Promise.race([w.precompile(), new Promise((r) => setTimeout(r, 5000))]).then(() => {
      if (alive) raf = requestAnimationFrame(frame);
    });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => {
      w.resize();
      if (reduce) w.render();
    }) : null;
    ro?.observe(ref.current);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro?.disconnect();
      w.dispose();
    };
  }, [ok]);
  if (!ok) return null;
  return <canvas ref={ref} className={`backdrop-3d ${className}`} aria-hidden="true" />;
}

export function AvatarCanvas({ look, rank = 0, name = "", className = "" }) {
  const ref = useRef(null);
  const prev = useRef(null);
  const [ok] = useState(() => webglAvailable());
  useEffect(() => {
    if (!ok) return;
    let a;
    try {
      a = new AvatarPreview(ref.current, { look, rank, name });
    } catch (e) {
      console.warn(e);
      return;
    }
    prev.current = a;
    let raf = 0, last = performance.now();
    const frame = (t) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      if (!document.hidden) a.update(dt);
    };
    raf = requestAnimationFrame(frame);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => a.resize()) : null;
    ro?.observe(ref.current);
    // Figur mit dem Finger drehen
    let down = null;
    const pd = (e) => (down = e.clientX);
    const pm = (e) => {
      if (down == null) return;
      a.spin((e.clientX - down) * 0.012);
      down = e.clientX;
    };
    const pu = () => (down = null);
    const c = ref.current;
    c.addEventListener("pointerdown", pd);
    window.addEventListener("pointermove", pm);
    window.addEventListener("pointerup", pu);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      c.removeEventListener("pointerdown", pd);
      window.removeEventListener("pointermove", pm);
      window.removeEventListener("pointerup", pu);
      a.dispose();
      prev.current = null;
    };
  }, [ok]);
  useEffect(() => {
    prev.current?.set(look, rank, name);
  }, [JSON.stringify(look), rank]);
  if (!ok) return <div className={`avatar-3d avatar-3d-off ${className}`}>3D-Vorschau nicht verfügbar</div>;
  return <canvas ref={ref} className={`avatar-3d ${className}`} aria-label="3D-Vorschau deiner Figur. Zum Drehen ziehen." />;
}
