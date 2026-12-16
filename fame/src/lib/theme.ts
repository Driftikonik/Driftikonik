// Farben und Maße an einer Stelle. Gut lesbar, große Tippflächen.
// Design „Bühnenlicht“: heller Grund, kräftiges Indigo als Hauptfarbe und ein goldener
// Stern für besondere Momente (Durchbruch, Entdeckung, Challenge).
// Farben ändern = nur hier (plus Symbol: tools/make-icons.py, Startbild: app.config.ts).
export const C = {
  bg: "#FFFFFF",
  card: "#F6F5FC",
  card2: "#ECEAF7",
  line: "#E0DDEF",
  text: "#17142E",
  dim: "#56526E",
  faint: "#8D89A6",
  primary: "#4F46E5",
  primarySoft: "#EEEDFE",
  onPrimary: "#FFFFFF",
  // Gold: nur für Sterne, Entdeckungen, Durchbruch und Challenge-Plätze
  gold: "#FFBE2E",
  goldText: "#8F5E00",
  goldSoft: "#FFF5DB",
  violet: "#7C3AED",
  heart: "#F43F5E",
  danger: "#DC2626",
  ok: "#15803D",
  warn: "#B45309",
  // Nur für das Besitzer-Symbol (Krone). Andere Abzeichen dürfen diese Farbe nicht nutzen.
  owner: "#E0A100",
  overlay: "rgba(23,20,46,0.45)",
  // Hintergrund hinter Videos und Fotos im Vollbild (bleibt dunkel, damit Bilder gut wirken)
  media: "#000000",
} as const;

// Statusleiste (Uhr, Akku): dunkle Symbole auf hellem Grund
export const STATUS_BAR = "dark" as const;

export const R = { s: 8, m: 14, l: 22, pill: 999 } as const;
export const S = { xs: 4, s: 8, m: 12, l: 16, xl: 24 } as const;
