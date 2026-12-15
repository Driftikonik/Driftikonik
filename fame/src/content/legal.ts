// PLATZHALTER für Rechtstexte. Vor einer echten Veröffentlichung von einer Fachperson
// (Anwalt/Datenschutz) prüfen und mit echten Angaben füllen lassen!
import { APP_NAME, brand } from "../lib/brand";

export type LegalPage = { title: string; body: string };

const HINWEIS = "⚠️ PLATZHALTER – Dieser Text ist noch nicht rechtlich geprüft und muss vor dem Start ergänzt werden.\n\n";

export const LEGAL: Record<string, LegalPage> = {
  impressum: {
    title: "Impressum",
    body:
      HINWEIS +
      `Angaben gemäß § 5 DDG\n\n${brand.ownerName}\n[Straße und Hausnummer]\n[PLZ Ort]\n[Land]\n\nKontakt\nE-Mail: [Kontakt-E-Mail eintragen]\n\nVerantwortlich für den Inhalt: ${brand.ownerName}, Anschrift wie oben.`,
  },
  datenschutz: {
    title: "Datenschutzerklärung",
    body:
      HINWEIS +
      `1. Wer ist verantwortlich?\n${brand.ownerName}, Kontakt siehe Impressum.\n\n` +
      `2. Welche Daten speichern wir?\n• E-Mail-Adresse und Passwort (verschlüsselt) für dein Konto\n• Geburtsdatum – nur für die Altersprüfung (mindestens 16), nie öffentlich\n• Benutzername, Anzeigename, Profilbild, Beschreibung, Interessen\n• Deine Videos, Fotos, Kommentare, Likes, Follows\n• Welche Beiträge du angesehen hast (für den Feed und die Statistik der Creator)\n\n` +
      `3. Wofür?\nNur um ${APP_NAME} zu betreiben: Anmeldung, Feed, Benachrichtigungen, Schutz vor Missbrauch. Wir verkaufen keine Daten. Es gibt keine Werbe-Tracker.\n\n` +
      `4. Wo liegen die Daten?\nBei unserem Dienstleister Supabase (Server-Region: [Region eintragen, z. B. EU Frankfurt]). Mit ihm besteht ein Auftragsverarbeitungsvertrag: [prüfen].\n\n` +
      `5. Wie lange?\nBis du dein Konto löschst. Beim Löschen werden Profil, Beiträge, Dateien, Kommentare und Likes entfernt.\n\n` +
      `6. Deine Rechte\nAuskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit, Widerspruch und Beschwerde bei einer Aufsichtsbehörde. Dein Konto kannst du jederzeit selbst in den Einstellungen löschen.`,
  },
  nutzungsbedingungen: {
    title: "Nutzungsbedingungen",
    body:
      HINWEIS +
      `1. Mindestalter: Du musst mindestens 16 Jahre alt sein.\n\n2. Du bist für deine Inhalte verantwortlich. Lade nur hoch, was du selbst gemacht hast oder wofür du die Rechte hast.\n\n3. Verboten sind insbesondere: sexuelle Inhalte, jede Darstellung von Minderjährigen in sexuellem Zusammenhang, Gewaltverherrlichung, Hass und Hetze, Belästigung, Spam, gekaufte Aufrufe/Likes/Follower, Bots, sich als jemand anderes ausgeben.\n\n4. Wir dürfen Inhalte entfernen und Konten sperren, wenn gegen diese Regeln verstoßen wird.\n\n5. Du kannst dein Konto jederzeit löschen.\n\n6. [Haftung, Gerichtsstand, Änderungen der Bedingungen – von Fachperson ergänzen]`,
  },
  "community-regeln": {
    title: "Community-Regeln",
    body:
      `So bleibt ${APP_NAME} ein guter Ort:\n\n• Sei respektvoll. Kein Mobbing, keine Beleidigungen, kein Hass.\n• Null Toleranz: Keine sexuellen Inhalte und niemals Inhalte, die Kinder oder Jugendliche gefährden. Solche Inhalte werden sofort entfernt und können den Behörden gemeldet werden.\n• Keine Gewalt und keine gefährlichen Mutproben.\n• Nur eigene Inhalte oder solche, für die du die Rechte hast.\n• Keine Fake-Aufrufe, gekauften Likes oder Bots.\n• Gib dich nicht als jemand anderes aus – auch nicht als ${APP_NAME}-Team oder Admin.\n\nSiehst du etwas, das nicht okay ist? Tippe auf „Melden“. Meldungen zu Minderjährigen werden zuerst bearbeitet.`,
  },
  urheberrecht: {
    title: "Urheberrecht",
    body:
      HINWEIS +
      `Lade nur Videos, Fotos und Musik hoch, die du selbst gemacht hast oder für die du eine Erlaubnis hast.\n\nWenn du glaubst, dass ein Beitrag dein Urheberrecht verletzt, melde ihn über „Melden → Urheberrechtsverletzung“ oder schreibe an: [Kontakt-E-Mail eintragen]. Bitte nenne den Beitrag und warum er dein Werk verletzt.`,
  },
};
