// =====================================================================
//  Laptop zu Hause: Benutzerkonto und persönliches Passwort
//  Passwort = „Kesselbach“ + Geburtsjahr (steht auch in den Unterlagen)
// =====================================================================
export function laptopUser(g) {
  const p = g.player;
  return (p.vorname + "." + p.nachname).toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9.]/g, "");
}
export function laptopPassword(g) {
  const year = String(g.player.docs?.geburtsdatum || "").slice(-4) || "2026";
  return "Kesselbach" + year;
}
export function ensureLaptop(g) {
  if (!g.laptop) g.laptop = { password: laptopPassword(g), logins: 0, remember: false };
  return g.laptop;
}
