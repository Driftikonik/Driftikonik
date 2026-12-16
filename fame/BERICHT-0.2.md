# FAME 0.2 „Bühne“ – Bericht

## Was ist neu

**Neues Aussehen „Bühnenlicht“**
- Farben: kräftiges Indigo (Blau-Violett) mit einem goldenen Stern als Akzent, sonst hell und ruhig.
- Neues App-Symbol: weißes „F“ mit goldenem Stern auf einem Indigo-Hintergrund mit Lichtkegel.
- Neue Willkommensseite mit drei einfachen Schritten (Testgruppe → Wachsen → Entdecken).
- Neue Seite **„So funktioniert FAME“** (auf der Willkommensseite, in den Einstellungen und im Reiter „Entdeckt“).
  Alle Zahlen dort sind genau die, mit denen der Server rechnet.

**Entdecker**
- Neue Beiträge in der Testgruppe zeigen den Hinweis **„Neu · Testgruppe“**.
- Wer so einen Beitrag früh liked und der Beitrag schafft danach die Testgruppe, bekommt **„Volltreffer!“**
  und eine **Entdeckung** (goldener Stern als Zahl im Profil, nie neben dem Namen).
- Der Creator bekommt die Meldung **„Durchbruch!“**.
- Im eigenen Profil gibt es den Reiter **„Entdeckt“** mit Bilanz: Volltreffer, laufende Tipps, Trefferquote.

**Umfragen**
- Beim Hochladen: „Umfrage hinzufügen“, eine Frage und 2 bis 4 Antworten.
- Im Beitrag: antippen zum Abstimmen, danach Balken mit echten Prozenten. Eine Stimme pro Konto.

**Doppeltippen = Gefällt mir**
- Zweimal schnell auf ein Video oder Foto tippen: großes Herz und Like. Entfernt nie ein Like.
- Einmal tippen pausiert Videos wie bisher.

**Challenge der Woche**
- Du startest sie im Admin-Bereich (Titel, Hashtag, Beschreibung, 3/7/14 Tage) und kannst sie vorzeitig beenden.
- Alle sehen einen Pokal im Feed und eine Karte in der Suche. Eigene Seite mit Countdown, echter Teilnehmerzahl,
  „Beste“ und „Neueste“.
- Beim Hochladen: Knopf „Bei #… mitmachen“ hängt den Hashtag an.
- Am Ende: Treppchen mit Platz 1–3 (pro Person ein Platz, mindestens 3 Aufrufe), Meldung an die Gewinner.

**Kleinere Verbesserungen**
- Statistik: Fortschrittsbalken „x von 30 Aufrufen bis zur Auswertung“.
- Neue Meldungen mit eigenem Symbol (Rakete, Pokal, Stern).
- „1 Aufruf“ statt „1 Aufrufe“.
- Hinweis „Server-Update nötig“ für dich als Besitzer, solange die Datenbank noch auf 0.1 ist.

## Datenbank

- Neue Datenbank-Version **2** (`fame_version()`).
- Neue Einrichtung: `supabase/schema.sql` oder am Handy `supabase/handy/teil-1.sql` bis `teil-9.sql`.
- **Update einer laufenden 0.1-Datenbank:** nur `update-0.2-teil-1.sql` bis `update-0.2-teil-3.sql` ausführen.
  Alle Daten bleiben erhalten.
- Alle neuen Funktionen sind für Unbefugte gesperrt (z. B. kann niemand die Challenge selbst auswerten,
  Umfrage-Stimmen direkt lesen oder sich eine Entdeckung eintragen).

## Was getestet wurde

Alles gegen einen echten lokalen Supabase-Server mit echten Konten, echten E-Mail-Codes und echten Uploads:

| Test | Ergebnis |
|---|---|
| Update-Weg: 0.1-Datenbank + update-0.2-teil-1…3 (zweimal ausgeführt) | ohne Fehler |
| Datenbank-Test nach dem Update | 206 von 206 bestanden |
| Frische Einrichtung: leere Datenbank + teil-1…9 | ohne Fehler |
| Datenbank-Test nach frischer Einrichtung | 206 von 206 bestanden |
| Klick-Test der App im Browser nach frischer Einrichtung | 180 von 180 bestanden, keine Programmfehler |

Der Klick-Test spielt unter anderem durch: Umfrage anlegen (mit Fehlerprüfung), abstimmen, zweite Stimme wird
nicht gezählt, Doppeltippen auf Video und Foto, „Neu · Testgruppe“, Durchbruch mit Volltreffer-Meldung,
Entdeckt-Reiter mit Bilanz, Challenge starten / mitmachen / beenden / Gewinner-Meldung / Treppchen,
Hinweise im Admin-Protokoll.

Zwei Dinge sind im Test **nachgestellt** (und so gekennzeichnet), weil man dafür viele echte Menschen bräuchte:
29 von 30 Aufrufen für den Durchbruch (der 30. ist ein echter Aufruf über den normalen Server-Weg) und
3 Aufrufe für den Challenge-Beitrag.

Beim Testen gefunden und behoben:
- Ohne verbundenen Server sprang die App auf die Erklärseite statt auf „Server verbinden“.
- „Mitmachen“ auf der Challenge-Seite öffnete den Tab-Bereich doppelt (mit Programmfehler bei den Live-Meldungen).

## Was nicht getestet werden konnte

- **Auf einem echten Handy.** Hier gibt es keinen Android-Emulator. Die APK ist gebaut und signiert,
  aber Doppeltippen, Vibration und das Herz-Bild sind nur im Browser geprüft. Bitte auf deinem Samsung ausprobieren.
- Echte Reichweite mit vielen fremden Menschen (gibt es erst, wenn andere die App nutzen).
