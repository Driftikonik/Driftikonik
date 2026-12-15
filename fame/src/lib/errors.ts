// Macht aus technischen Fehlern verständliche deutsche Meldungen.

const RULES: [RegExp, string | ((m: RegExpMatchArray) => string)][] = [
  [/invalid login credentials/i, "E-Mail oder Passwort ist falsch."],
  [/email not confirmed/i, "Bitte bestätige zuerst deine E-Mail-Adresse mit dem Code aus der E-Mail."],
  [/user already registered|already been registered/i, "Mit dieser E-Mail gibt es schon ein Konto. Melde dich an oder setze dein Passwort zurück."],
  [/token has expired or is invalid|otp.*expired|invalid otp/i, "Der Code ist falsch oder abgelaufen. Fordere einen neuen Code an."],
  [/user is banned|banned/i, "Dein Konto ist gesperrt."],
  [/password should (be|contain)|weak.?password|password is known to be weak/i, "Das Passwort muss mindestens 8 Zeichen lang sein und Buchstaben und Zahlen enthalten."],
  [/new password should be different/i, "Das neue Passwort muss sich vom alten unterscheiden."],
  [/only request this after (\d+) seconds?/i, (m) => `Bitte warte ${m[1]} Sekunden, bevor du einen neuen Code anforderst.`],
  [/rate limit|too many requests|over_email_send_rate_limit/i, "Zu viele Versuche. Bitte warte kurz und versuche es dann erneut."],
  [/unable to validate email|invalid format|email address .* is invalid/i, "Diese E-Mail-Adresse ist ungültig."],
  [/signups not allowed|signup.*disabled/i, "Registrierungen sind gerade geschlossen."],
  [/network request failed|failed to fetch|networkerror|load failed|fetch failed/i, "Keine Verbindung zum Server. Prüfe dein Internet und versuche es erneut."],
  [/jwt expired|invalid jwt|refresh token/i, "Deine Anmeldung ist abgelaufen. Bitte melde dich neu an."],
  [/exceeded the maximum allowed size|payload too large|entity too large/i, "Die Datei ist zu groß. Erlaubt sind höchstens 50 MB."],
  [/mime type .* is not supported|invalid_mime_type/i, "Dieses Dateiformat wird nicht unterstützt."],
  [/reports_once/i, "Du hast das bereits gemeldet. Danke!"],
  [/profiles_username_key/i, "Dieser Benutzername ist schon vergeben."],
  [/profiles_username_check/i, "Benutzername: 3–24 Zeichen, nur a–z, 0–9, Punkt und Unterstrich."],
  [/profiles_display_name_check/i, "Anzeigename: 1–40 Zeichen."],
  [/profiles_bio_check/i, "Die Beschreibung darf höchstens 160 Zeichen haben."],
  [/comments_body_check/i, "Ein Kommentar braucht 1 bis 300 Zeichen."],
  [/posts_caption_check/i, "Die Beschreibung darf höchstens 300 Zeichen haben."],
  [/interests_check|cardinality/i, "Bitte wähle höchstens 10 Interessen."],
  [/aborted|cancel/i, "Abgebrochen."],
  [/the resource already exists|duplicate/i, "Das gibt es schon."],
  [/row-level security|permission denied|not allowed/i, "Dafür hast du keine Berechtigung."],
];

const GERMAN = /[äöüß]|\b(bitte|nicht|dein|deine|wurde|ist|kein|keine|zu viele|ungültig)\b/i;

export function errText(e: unknown): string {
  const raw =
    typeof e === "string"
      ? e
      : e && typeof e === "object" && "message" in e
        ? String((e as { message: unknown }).message ?? "")
        : "";
  const msg = raw.trim();
  if (!msg) return "Etwas ist schiefgelaufen. Bitte versuche es erneut.";
  for (const [re, out] of RULES) {
    const m = msg.match(re);
    if (m) return typeof out === "string" ? out : out(m);
  }
  // Meldungen vom eigenen Server sind schon deutsch
  if (GERMAN.test(msg)) return msg;
  return `Etwas ist schiefgelaufen. Bitte versuche es erneut. (${msg.slice(0, 120)})`;
}

// Wirft bei einem Supabase-Fehler eine Ausnahme mit deutscher Meldung
export function must<T>(res: { data: T; error: unknown }): T {
  if (res.error) throw new Error(errText(res.error));
  return res.data;
}
