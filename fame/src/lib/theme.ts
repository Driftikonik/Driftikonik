// Farben und Maße an einer Stelle. Gut lesbar, große Tippflächen.
// Vorläufig neutral und hell (weiß/grau, ruhiges Blau) – das endgültige Design legen wir noch fest.
// Farben ändern = nur hier (plus Symbol: tools/make-icons.py, Startbild: app.config.ts).
export const C = {
  bg: "#FFFFFF",
  card: "#F4F5F7",
  card2: "#E9EBEF",
  line: "#DCDFE5",
  text: "#15171C",
  dim: "#555B66",
  faint: "#8A909B",
  primary: "#2563EB",
  onPrimary: "#FFFFFF",
  violet: "#7C5CFF",
  heart: "#F43F5E",
  danger: "#DC2626",
  ok: "#15803D",
  warn: "#B45309",
  // Nur für das Besitzer-Symbol (Krone). Andere Abzeichen dürfen diese Farbe nicht nutzen.
  owner: "#E0A100",
  overlay: "rgba(15,17,22,0.45)",
  // Hintergrund hinter Videos und Fotos im Vollbild (bleibt dunkel, damit Bilder gut wirken)
  media: "#000000",
} as const;

// Statusleiste (Uhr, Akku): dunkle Symbole auf hellem Grund
export const STATUS_BAR = "dark" as const;

export const R = { s: 8, m: 14, l: 22, pill: 999 } as const;
export const S = { xs: 4, s: 8, m: 12, l: 16, xl: 24 } as const;
