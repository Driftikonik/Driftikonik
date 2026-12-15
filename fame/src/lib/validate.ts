// Prüfungen für Eingaben (die gleichen Regeln prüft auch der Server)

export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return "Mindestens 8 Zeichen.";
  if (!/[A-Za-zÄÖÜäöüß]/.test(pw) || !/\d/.test(pw)) return "Bitte Buchstaben und Zahlen verwenden.";
  return null;
}

export function usernameProblem(u: string): string | null {
  const v = u.trim().toLowerCase();
  if (v.length < 3) return "Mindestens 3 Zeichen.";
  if (v.length > 24) return "Höchstens 24 Zeichen.";
  if (!/^[a-z0-9_.]+$/.test(v)) return "Nur Kleinbuchstaben a–z, Zahlen, Punkt und Unterstrich.";
  if (/^[._]|[._]$/.test(v)) return "Darf nicht mit Punkt oder Unterstrich beginnen oder enden.";
  if (v.includes("..")) return "Keine zwei Punkte hintereinander.";
  return null;
}

// Geburtsdatum aus Tag/Monat/Jahr. Gibt ISO-Datum oder eine Fehlermeldung zurück.
export function birthDate(day: string, month: string, year: string): { iso?: string; error?: string } {
  const d = Number(day), m = Number(month), y = Number(year);
  if (!day || !month || !year) return { error: "Bitte gib dein Geburtsdatum vollständig ein." };
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (!Number.isInteger(d) || !Number.isInteger(m) || !Number.isInteger(y) || y < 1900 || dt.getUTCDate() !== d || dt.getUTCMonth() !== m - 1) {
    return { error: "Dieses Datum gibt es nicht." };
  }
  const now = new Date();
  const sixteen = new Date(Date.UTC(now.getFullYear() - 16, now.getMonth(), now.getDate()));
  if (dt > sixteen) return { error: "Du musst mindestens 16 Jahre alt sein." };
  return { iso: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` };
}
