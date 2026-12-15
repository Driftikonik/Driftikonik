// Farben und Maße an einer Stelle. Dunkles Design, gut lesbar, große Tippflächen.
export const C = {
  bg: "#0B0B10",
  card: "#15151D",
  card2: "#1E1E29",
  line: "#2A2A38",
  text: "#F4F4F8",
  dim: "#A3A3B8",
  faint: "#6E6E84",
  primary: "#B8FF3C",
  onPrimary: "#0B0B10",
  violet: "#7C5CFF",
  heart: "#FF4D6D",
  danger: "#FF5A5A",
  ok: "#3DDC97",
  warn: "#FFB020",
  // Nur für das Besitzer-Symbol (Krone). Andere Abzeichen dürfen diese Farbe nicht nutzen.
  owner: "#FFC93C",
  overlay: "rgba(0,0,0,0.55)",
} as const;

export const R = { s: 8, m: 14, l: 22, pill: 999 } as const;
export const S = { xs: 4, s: 8, m: 12, l: 16, xl: 24 } as const;
