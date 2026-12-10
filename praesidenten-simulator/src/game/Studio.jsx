// =====================================================================
//  Studio-Branding: Logo „Developer Niyatim“, Start-Intro
//  Spieleentwickler: Niyadim
// =====================================================================
import React, { useEffect, useState } from "react";
import * as D from "../data.js";

// Emblem: N-Monogramm im Sechseck mit goldenem Verlauf und Lichtreflex
export function StudioLogo({ size = 96, sweep = true, className = "" }) {
  return (
    <div className={`studio-logo ${sweep ? "sweep" : ""} ${className}`} style={{ "--s": size + "px" }} aria-label={`Developer ${D.DEVELOPER}`} role="img">
      <svg className="studio-emblem" viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <linearGradient id="sg-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff3c4" />
            <stop offset="0.45" stopColor="#e7c463" />
            <stop offset="1" stopColor="#9a6f1c" />
          </linearGradient>
          <linearGradient id="sg-dark" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1d2433" />
            <stop offset="1" stopColor="#0a0e16" />
          </linearGradient>
        </defs>
        <polygon points="50,4 90,27 90,73 50,96 10,73 10,27" fill="url(#sg-dark)" stroke="url(#sg-gold)" strokeWidth="3.5" />
        <polygon points="50,13 82,31.5 82,68.5 50,87 18,68.5 18,31.5" fill="none" stroke="url(#sg-gold)" strokeWidth="1" opacity="0.45" />
        <path d="M33 70 V30 L67 70 V30" fill="none" stroke="url(#sg-gold)" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="67" cy="30" r="4.5" fill="#fff3c4" className="studio-spark" />
      </svg>
      <div className="studio-word">
        <span className="studio-dev">Developer</span>
        <span className="studio-name" data-x={D.DEVELOPER}>
          {D.DEVELOPER}
        </span>
      </div>
    </div>
  );
}

// Start-Intro: einmal pro App-Start, antippen überspringt
export function StudioIntro({ onDone }) {
  const [out, setOut] = useState(false);
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const a = setTimeout(() => setOut(true), reduce ? 900 : 2300);
    const b = setTimeout(onDone, reduce ? 1200 : 2800);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);
  return (
    <div
      className={`studio-intro ${out ? "out" : ""}`}
      id="studio-intro"
      role="presentation"
      onClick={() => {
        setOut(true);
        setTimeout(onDone, 300);
      }}
    >
      <div className="studio-glow" aria-hidden="true" />
      <StudioLogo size={120} />
      <p className="studio-presents">präsentiert</p>
      <p className="studio-skip">Tippen zum Überspringen</p>
    </div>
  );
}
