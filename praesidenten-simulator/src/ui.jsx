// =====================================================================
//  UI-Bausteine
// =====================================================================
import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { STAT_LABEL, BAD_UP, PARTIES } from "./data.js";
import { fmtEUR, fmtNum } from "./util.js";
import { useWorldStatus } from "./game/status.js";
import { onsite, isHere, placeText } from "./places.js";

export const GameCtx = createContext(null);
export const useGame = () => useContext(GameCtx);

const P = {
  light: '<path d="M10 6C5.5 6 3 8.8 3 12s2.5 6 7 6h1.5V6z"/><path d="M15 8h6M15 12h6M15 16h6"/>',
  hazard: '<path d="M12 3 2 20h20z"/><path d="M12 9.5 7.5 17h9z"/>',
  wiper: '<path d="M3 19a13 13 0 0 1 18 0"/><path d="M12 19 6.5 8.5"/>',
  belt: '<circle cx="12" cy="4.8" r="2.2"/><path d="M8 21v-7a4 4 0 0 1 8 0v7"/><path d="m7.5 9.5 9 8.5"/>',
  power: '<path d="M12 3v8"/><path d="M6.3 7.2a8 8 0 1 0 11.4 0"/>',
  horn: '<path d="M3 10v4h4l6 4V6L7 10z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  package: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><path d="m3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7"/>',
  briefcase: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
  landmark: '<line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>',
  megaphone: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  wallet: '<path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/>',
  calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" x2="12" y1="9" y2="13"/><line x1="12" x2="12.01" y1="17" y2="17"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  file: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><line x1="16" x2="8" y1="13" y2="13"/><line x1="16" x2="8" y1="17" y2="17"/>',
  trending: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  forward: '<polygon points="13 19 22 12 13 5 13 19"/><polygon points="2 19 11 12 2 5 2 19"/>',
  maximize: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
  minimize: '<path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M16 21v-3a2 2 0 0 1 2-2h3"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  grad: '<path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/>',
  vote: '<path d="m9 12 2 2 4-4"/><path d="M5 7c0-1.1.9-2 2-2h10a2 2 0 0 1 2 2v12H5V7Z"/><path d="M22 19H2"/>',
  utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" x2="9.01" y1="9" y2="9"/><line x1="15" x2="15.01" y1="9" y2="9"/>',
  menu: '<line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  pause: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>',
  volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
  mute: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  building: '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  crown: '<path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14"/>',
  gavel: '<path d="m14.5 12.5-8 8a2.119 2.119 0 1 1-3-3l8-8"/><path d="m16 16 6-6"/><path d="m8 8 6-6"/><path d="m9 7 8 8"/><path d="m21 11-8-8"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
  bed: '<path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  chart: '<line x1="12" x2="12" y1="20" y2="10"/><line x1="18" x2="18" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="16"/>',
  phone: '<rect width="14" height="20" x="5" y="2" rx="2"/><path d="M12 18h.01"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
  terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" x2="20" y1="19" y2="19"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  card: '<rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/>',
  video: '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  car: '<path d="M5 17h14"/><path d="M3 17v-5l2.5-5h13L21 12v5"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M3 12h18"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><path d="M12 17v5"/><path d="M8 22h8"/>',
  cloud: '<path d="M17.5 19a4.5 4.5 0 0 0 0-9 6 6 0 0 0-11.6 1.5A4 4 0 0 0 6 19h11.5Z"/>',
  wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><path d="M12 20h.01"/>',
  ghost: '<path d="M9 10h.01M15 10h.01"/><path d="M12 2a8 8 0 0 0-8 8v12l3-3 2.5 3 2.5-3 2.5 3 2.5-3 3 3V10a8 8 0 0 0-8-8Z"/>',
  radar: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/><path d="M12 12 19 5"/>',
  hammer: '<path d="m15 12-8.5 8.5a2.12 2.12 0 1 1-3-3L12 9"/><path d="M17.64 15 22 10.64"/><path d="m20.91 11.7-1.25-1.25a2 2 0 0 1-.58-1.42V7.5L15.36 3.8a3 3 0 0 0-4.24 0L10 5l3 3v1.5l3.5 3.5h1.54a2 2 0 0 1 1.42.58l1.25 1.25"/>',
  tree: '<path d="M12 22v-5"/><path d="M9 17h6l3-4h-2l3-4h-2l-5-6-5 6H5l3 4H6z"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
  book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
  door: '<path d="M3 21h18"/><path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17"/><circle cx="14.5" cy="12" r="1"/>',
  hand: '<path d="M18 11V6a2 2 0 0 0-4 0v5"/><path d="M14 10V4a2 2 0 0 0-4 0v6"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-6-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
  baby: '<circle cx="12" cy="8" r="4"/><path d="M10.5 8h.01M13.5 8h.01"/><path d="M6 21v-2a6 6 0 0 1 12 0v2"/>',
  ring: '<circle cx="12" cy="15" r="6"/><path d="M9 4l3 4 3-4"/>',
  paw: '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.05Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/>',
  shirt: '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>',
  steer: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 14v7M10 12H3M14 12h7"/>',
  fuel: '<path d="M3 22h12"/><path d="M4 22V4a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v18"/><path d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9.8a2 2 0 0 0-.6-1.4L18 5"/><path d="M4 9h10"/>',
  drop: '<path d="M12 2.7s6 6.6 6 11.3a6 6 0 0 1-12 0c0-4.7 6-11.3 6-11.3z"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
  cake: '<path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"/><path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1"/><path d="M2 21h20M7 8v3M12 8v3M17 8v3M7 4h.01M12 4h.01M17 4h.01"/>',
};
export function Icon({ name, size = 18, className = "", stroke = 2 }) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: P[name] || P.info }} />;
}

export const STAT_ICON = { geld: "wallet", energie: "zap", gesundheit: "heart", stress: "activity", psyche: "smile", hunger: "utensils", ansehen: "award", beliebtheit: "megaphone", netzwerk: "share", bildung: "grad", erfahrung: "star", loyalitaet: "vote", schufa: "card", familie: "home", vorrat: "cart", followers: "phone" };

export function tone(key, v) {
  const bad = BAD_UP.includes(key);
  const x = bad ? 100 - v : v;
  return x >= 60 ? "good" : x >= 35 ? "warn" : "bad";
}

export function Bar({ value, max = 100, toneName = "acc", h = 6, className = "" }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className={`bar ${className}`} style={{ height: h }} role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={max}>
      <div className={`bar-fill t-${toneName}`} style={{ width: pct + "%" }} />
    </div>
  );
}

export function Meter({ k, value, label, sub }) {
  const t = tone(k, value);
  return (
    <div className="meter">
      <div className="flex items-center justify-between gap-2 text-[13px]">
        <span className="flex items-center gap-1.5 text-mute">
          <Icon name={STAT_ICON[k] || "info"} size={14} />
          {label || STAT_LABEL[k]}
        </span>
        <span className="num font-semibold text-fg">{fmtNum(value, 0)}</span>
      </div>
      <Bar value={value} toneName={t} />
      {sub && <div className="text-[11px] text-mute mt-0.5">{sub}</div>}
    </div>
  );
}

export function Card({ children, className = "", title, icon, right, sub, accent }) {
  return (
    <section className={`card ${accent ? "card-accent" : ""} ${className}`}>
      {(title || right) && (
        <header className="flex items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            {title && (
              <h3 className="h3 flex items-center gap-2">
                {icon && <Icon name={icon} size={17} className="text-acc shrink-0" />}
                <span className="truncate">{title}</span>
              </h3>
            )}
            {sub && <p className="text-[12.5px] text-mute mt-0.5">{sub}</p>}
          </div>
          {right && <div className="shrink-0">{right}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Btn({ children, onClick, kind = "primary", disabled, className = "", small, title, type = "button", id }) {
  const { sfx } = useGame() || {};
  return (
    <button
      id={id}
      type={type}
      title={title}
      disabled={disabled}
      onClick={(e) => {
        sfx?.("tap");
        onClick?.(e);
      }}
      className={`btn btn-${kind} ${small ? "btn-sm" : ""} ${className}`}
    >
      {children}
    </button>
  );
}

export function Chip({ children, toneName = "mute", className = "" }) {
  return <span className={`chip chip-${toneName} ${className}`}>{children}</span>;
}

export function PartyChip({ party }) {
  if (!party) return <Chip>parteilos</Chip>;
  const P = PARTIES?.[party];
  return (
    <span className="chip" style={{ color: P?.color, borderColor: P?.color + "66", background: P?.color + "1a" }}>
      {P?.short || party}
    </span>
  );
}

export function Delta({ k, v }) {
  if (!v) return null;
  const bad = BAD_UP.includes(k) ? v > 0 : v < 0;
  const txt = k === "geld" ? (v > 0 ? "+" : "−") + fmtEUR(Math.abs(v), Math.abs(v) < 100 && Math.abs(v) % 1 !== 0) : (v > 0 ? "+" : "−") + fmtNum(Math.abs(v), Math.abs(v) < 1 ? 1 : 0);
  return (
    <span className={`delta ${bad ? "delta-bad" : "delta-good"}`}>
      {txt} {k === "geld" ? "" : STAT_LABEL[k]}
    </span>
  );
}

// Aktions-Knopf, der Kosten und Sperrgrund zeigt
export function ActionBtn({ id, arg, label, desc, icon, compact, kind, onDone, confirm }) {
  const { g, act, info, guideTo } = useGame();
  const inf = info(id, arg);
  const [ask, setAsk] = useState(false);
  // Vor-Ort-Aktionen: am Handy nur mit Hinweis und Wegführung
  const ws = useWorldStatus();
  const places = onsite(id, arg, g);
  const away = !!places && !isHere(places, ws);
  if (!inf) return null;
  if (away) {
    return (
      <div className={`action action-off action-away ${compact ? "action-compact" : ""}`} data-onsite={places.join(",")}>
        <div className="action-main">
          <span className="action-ico">
            <Icon name="pin" size={16} />
          </span>
          <span className="min-w-0 flex-1 text-left">
            <span className="block font-semibold text-[14px] leading-tight">{label || inf.label}</span>
            <span className="block text-[12px] text-warn leading-snug mt-0.5">Nur vor Ort – {placeText(places)}</span>
          </span>
          {guideTo && (
            <button type="button" className="btn btn-ghost btn-small action-go" onClick={() => guideTo(places, label || inf.label)}>
              Weg zeigen
            </button>
          )}
        </div>
      </div>
    );
  }
  const ok = inf.ok === true;
  const run = () => {
    if (confirm && !ask) return setAsk(true);
    setAsk(false);
    const r = act(id, arg);
    onDone?.(r);
  };
  return (
    <div className={`action ${ok ? "" : "action-off"} ${compact ? "action-compact" : ""}`}>
      <button type="button" className="action-main" disabled={!ok} onClick={run} title={ok ? "" : inf.ok} data-act={id}>
        <span className="action-ico">
          <Icon name={icon || "right"} size={16} />
        </span>
        <span className="min-w-0 flex-1 text-left">
          <span className="block font-semibold text-[14px] leading-tight">{ask ? `Wirklich? ${label || inf.label}` : label || inf.label}</span>
          {!compact && (desc || inf.desc) && <span className="block text-[12px] text-mute leading-snug mt-0.5">{desc || inf.desc}</span>}
          {!ok && <span className="block text-[12px] text-warn leading-snug mt-0.5">{inf.ok}</span>}
        </span>
        <span className="flex flex-col items-end gap-1 shrink-0">
          {inf.energie > 0 && (
            <span className="cost">
              <Icon name="zap" size={12} />
              {inf.energie}
            </span>
          )}
          {inf.geld > 0 && <span className="cost">{fmtEUR(inf.geld, inf.geld < 100 && inf.geld % 1 !== 0)}</span>}
        </span>
      </button>
    </div>
  );
}

export function Seg({ items, value, onChange, id }) {
  return (
    <div className="seg-wrap" id={id}>
      <div className="seg" role="tablist">
        {items.map((it) => (
          <button key={it.id} role="tab" aria-selected={value === it.id} className={`seg-item ${value === it.id ? "on" : ""}`} onClick={() => onChange(it.id)}>
            {it.icon && <Icon name={it.icon} size={14} />}
            <span>{it.label}</span>
            {it.badge ? <span className="badge">{it.badge}</span> : null}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Modal({ open, onClose, children, title, wide, tone: t, noClose, full }) {
  useEffect(() => {
    if (!open) return;
    const k = (e) => e.key === "Escape" && !noClose && onClose?.();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, noClose, onClose]);
  if (!open) return null;
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && !noClose && onClose?.()}>
      <div className={`modal ${wide ? "modal-wide" : ""} ${full ? "modal-full" : ""} ${t ? "modal-" + t : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        {(title || !noClose) && (
          <div className="modal-head">
            <h2 className="h2 min-w-0 truncate">{title}</h2>
            {!noClose && (
              <button className="icon-btn" onClick={onClose} aria-label="Schließen">
                <Icon name="x" />
              </button>
            )}
          </div>
        )}
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function Spark({ data, h = 34, w = 120, toneName = "acc", fill = true }) {
  if (!data || data.length < 2) return <svg width={w} height={h} />;
  const min = Math.min(...data), max = Math.max(...data);
  const r = max - min || 1;
  const pts = data.map((v, i) => [(i / (data.length - 1)) * (w - 4) + 2, h - 3 - ((v - min) / r) * (h - 6)]);
  const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  const last = pts[pts.length - 1];
  return (
    <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className={`spark t-${toneName}`}>
      {fill && <path d={d + ` L ${last[0]} ${h} L ${pts[0][0]} ${h} Z`} className="spark-fill" />}
      <path d={d} className="spark-line" fill="none" vectorEffect="non-scaling-stroke" />
      <circle cx={last[0]} cy={last[1]} r="2.4" className="spark-dot" />
    </svg>
  );
}

export function Avatar({ p, size = 40, img }) {
  const ini = ((p?.vorname || "?")[0] + (p?.nachname || "?").replace(/^von /, "")[0]).toUpperCase();
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38, background: (p?.color || "#888") + "22", color: p?.color, borderColor: (p?.color || "#888") + "88" }}>
      {img ? <img src={img} alt="" /> : ini}
    </span>
  );
}

export function Row({ label, value, mono, sub }) {
  return (
    <div className="row">
      <span className="text-mute">{label}</span>
      <span className={`text-right ${mono ? "num" : ""}`}>
        {value}
        {sub && <span className="block text-[11px] text-mute">{sub}</span>}
      </span>
    </div>
  );
}

export function Field({ label, id, value, onChange, type = "text", placeholder, error, hint, inputMode, ziffer, autoComplete = "off" }) {
  return (
    <label className="field" htmlFor={id}>
      <span className="field-label">
        {ziffer && <span className="ziffer">{ziffer}</span>}
        {label}
      </span>
      <input id={id} className={`input ${error ? "input-err" : ""}`} type={type} value={value ?? ""} placeholder={placeholder} inputMode={inputMode} autoComplete={autoComplete} onChange={(e) => onChange(e.target.value)} />
      {hint && !error && <span className="text-[11.5px] text-mute">{hint}</span>}
      {error && <span className="text-[12px] text-bad">{error}</span>}
    </label>
  );
}

export function Empty({ icon = "info", children }) {
  return (
    <div className="empty">
      <Icon name={icon} size={22} className="text-mute" />
      <div>{children}</div>
    </div>
  );
}

export function Lock({ rank, children }) {
  return (
    <div className="lock">
      <Icon name="lock" size={16} />
      <span>{children || `Ab Rang ${rank}`}</span>
    </div>
  );
}

export function Copy({ text, label = "Kopieren" }) {
  const [ok, setOk] = useState(false);
  const ref = useRef(null);
  return (
    <span className="inline-flex items-center gap-1">
      <span ref={ref} className="num select-all">
        {text}
      </span>
      <button
        className="icon-btn icon-btn-sm"
        aria-label={label}
        onClick={() => {
          const done = () => {
            setOk(true);
            setTimeout(() => setOk(false), 1200);
          };
          try {
            navigator.clipboard.writeText(String(text).replace(/\s+/g, " ")).then(done, () => {
              const r = document.createRange();
              r.selectNodeContents(ref.current);
              const s = window.getSelection();
              s.removeAllRanges();
              s.addRange(r);
            });
          } catch (e) {
            /* Auswahl als Fallback */
          }
        }}
      >
        <Icon name={ok ? "check" : "copy"} size={13} />
      </button>
    </span>
  );
}

// Kennzahl-Kachel für das 2-Spalten-Raster (.tiles)
// trend: Veränderung gegenüber dem Vergleichswert, upGood: ob ein Anstieg positiv ist
export function StatTile({ label, value, unit, trend, trendDigits = 1, trendLabel = "7 T.", upGood = true, data, bar, barTone, hint, id }) {
  const hasTrend = Number.isFinite(trend) && Math.abs(trend) >= Math.pow(10, -trendDigits) / 2;
  const good = hasTrend ? (trend > 0) === upGood : null;
  return (
    <div className="tile" id={id}>
      <span className="tile-l">{label}</span>
      <span className="tile-v num">
        {value}
        {unit && <span className="tile-u">{unit}</span>}
      </span>
      <span className="tile-meta">
        {hasTrend ? (
          <span className={`tile-trend ${good ? "up-good" : "up-bad"}`}>
            {trend > 0 ? "▲" : "▼"} {fmtNum(Math.abs(trend), trendDigits)} <span className="tile-trend-l">{trendLabel}</span>
          </span>
        ) : (
          <span className="tile-trend flat">± 0 <span className="tile-trend-l">{trendLabel}</span></span>
        )}
      </span>
      {bar != null && <Bar value={bar} toneName={barTone || "acc"} h={5} className="tile-bar" />}
      {data && data.length > 1 && (
        <span className="tile-spark">
          <Spark data={data} toneName={good == null ? "acc" : good ? "good" : "bad"} h={26} w={120} />
        </span>
      )}
      {hint && <span className="tile-hint">{hint}</span>}
    </div>
  );
}
