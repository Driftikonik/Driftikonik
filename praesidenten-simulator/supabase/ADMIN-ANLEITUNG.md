# Admin-Seite und Zuschauer-Modus einrichten (ab Version 1.8.7)

Diese Anleitung ist für Niyadim. Sie erklärt Schritt für Schritt, wie der Online-Modus mit der geschützten Admin-Seite eingerichtet wird. Eine eigene Admin-App gibt es nicht: Die Admin-Seite liegt neben dem Spiel unter `<deine Spieladresse>/admin.html`.

## Was die Admin-Seite kann

- **Spieler:** wer gerade online ist, mit Spielname, Spieler-ID (gekürzt), Rang, Spielgeld, Ort im Spiel, aktueller Tätigkeit und „zuletzt gesehen“. Dazu ein Feed mit den letzten Aktionen aller Spieler.
- **Spieler-Details:** die letzten 50 Aktionen, Warnungen, Anti-Cheat-Verdacht und Meldungen. Von hier aus kannst du verwarnen, rauswerfen, sperren (1 Stunde, 1 Tag, 7 Tage, dauerhaft), entsperren oder ein Testkonto einschalten.
- **Zuschauen:** Testkonten live auf der Stadtkarte von Kesselbach. Du siehst den Punkt mit Spur, das Gebäude, in dem die Figur gerade ist, was sie macht, und jede Aktion sofort.
- **Meldungen:** Spieler melden aus dem Spiel heraus (Handy → Online → „Melden“) Fehler, Schummeln, Beleidigungen oder Spam. Du setzt sie auf „In Arbeit“ oder „Erledigt“.
- **Verdacht:** Der Server markiert von selbst auffällige Sprünge bei Geld, Followern oder Rang.
- **Warnungen, Sperren, Testkonten:** Listen zum Nachsehen, Aufheben und Eintragen.

## Einrichtung (einmalig, etwa 10 Minuten)

1. **Supabase-Projekt** auf [supabase.com](https://supabase.com) anlegen (kostenloser Plan reicht).
2. **Authentication → Sign In / Providers:** „Allow anonymous sign-ins“ einschalten. Spieler brauchen dann kein Konto. „Email“ bleibt eingeschaltet.
3. **Authentication → Users → „Add user“ → „Create new user“:** dein Admin-Konto anlegen.
   - Eigene E-Mail-Adresse und ein **starkes, nur hierfür benutztes Passwort** (mindestens 14 Zeichen).
   - „Auto Confirm User“ anhaken.
4. **SQL-Editor:** `supabase/setup.sql` öffnen und im Block `ADMIN-KONTO` bei `admin_email` genau diese E-Mail eintragen. Dann das ganze Skript ausführen („Run“). Das Skript darf mehrfach laufen.
5. **Project Settings → API:** „Project URL“ und „anon public key“ kopieren und in `pwa/config.js` eintragen. Danach das Spiel neu hochladen (z. B. Netlify).
6. **Admin-Seite öffnen:** `<deine Spieladresse>/admin.html`, mit der E-Mail und dem Passwort aus Schritt 3 anmelden.

**Update auf 1.8.8 (wichtig, wenn dein Projekt schon läuft):** `setup.sql` aus Version 1.8.8 noch einmal komplett im SQL-Editor ausführen („Run“, vorher wieder deine Admin-E-Mail eintragen). Neue Supabase-Projekte geben den Tabellen keine automatischen Rechte mehr. Ohne den neuen GRANT-Block im Skript meldet die Datenbank „permission denied for table saves“, und Online-Speichern, Rangliste und Admin-Seite bleiben leer (Bericht V-14). Das Skript darf mehrfach laufen, gespeicherte Daten bleiben erhalten.

**Wichtig:**

- Niemals den geheimen `service_role`-Schlüssel in `config.js` oder auf die Admin-Seite schreiben. Dort gehört nur der öffentliche `anon`-Schlüssel hin.
- Admin ist **nur das Konto aus Schritt 4**. Anonyme Spieler werden nie Admin. Das alte Admin-Passwort aus dem Spiel gibt online keine Rechte mehr, weil es im Spielcode stand und damit öffentlich war. Es öffnet nur noch offline die lokalen Werkzeuge.
- Wer sich mit irgendeinem anderen Konto anmeldet, sieht nichts: Die Rechte prüft die Datenbank selbst (Row Level Security), nicht die Seite.
- Die Anmeldung auf der Admin-Seite gilt nur, solange der Tab offen ist. Nach 30 Minuten ohne Bedienung meldet sich die Seite selbst ab. Nach 5 Fehlversuchen gibt es eine Wartezeit.

## Zuschauer-Modus mit Muses Testkonto

1. Muse spielt online und öffnet im Spiel **Handy → App „Online“**. Dort steht ihre **Spieler-ID** (mit Knopf zum Kopieren).
2. Du trägst die ID auf der Admin-Seite unter **Testkonten** ein, z. B. mit der Bezeichnung „Muse (Test)“. Alternativ tippst du sie in der Spielerliste an und dann auf „Als Testkonto (Zuschauen)“.
3. In Muses Spiel erscheint sofort sichtbar der Hinweis **„Testkonto · Admin sieht live zu“** (links unter der Spielerkarte). Ab jetzt sendet ihr Spiel alle 2 Sekunden Ort und Position statt alle 30 Sekunden.
4. Unter **Zuschauen** das Testkonto wählen: Karte, Ort, Tätigkeit und Aktionen kommen live.
5. Zum Beenden auf „Testkonto beenden“ tippen. Der Hinweis im Spiel verschwindet, und es werden wieder keine Koordinaten gesendet.

## Datenschutz: was gespeichert wird und was nicht

| Gespeichert (nur Spieldaten) | Nicht gespeichert |
|---|---|
| Spielname der Figur, Rang, Spielgeld | Passwörter (verwaltet Supabase Auth verschlüsselt, nie sichtbar) |
| Ort im Spiel (z. B. „Sparkasse Kesselbach“), Spieltag, Spieluhrzeit | E-Mail-Adressen von Spielern (Spieler spielen anonym) |
| Aktionen im Spiel (z. B. „Lottoschein“), höchstens 200 je Spieler | IP-Adressen, Gerätedaten, Standort/GPS |
| Koordinaten in der Spielwelt **nur bei Testkonten** | Koordinaten normaler Spieler (der Server löscht sie) |
| Meldungen, Warnungen, Sperren | Inhalte außerhalb des Spiels |

Zusätzlich sorgt der Server für Grenzen: höchstens 30 Aktionen pro Minute und 5 Meldungen pro Stunde je Spieler. Gesperrte Spieler können nichts mehr schreiben. Ein Spieler kann sich nicht selbst zum Testkonto machen und sieht nie die Daten anderer Spieler.

## Daten löschen

- **Einzelnen Spieler löschen:** Supabase → Authentication → Users → Benutzer löschen. Alle seine Spieldaten werden automatisch mit gelöscht.
- **Aktionsprotokoll leeren:** SQL-Editor → `delete from public.action_log;`
