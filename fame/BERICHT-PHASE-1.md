# FAME – Bericht Phase 1

**Stand:** 15.12.2026 · **App-Version:** 0.1.0 (Test-APK für Android)

Kurz gesagt: **Phase 1 ist gebaut und gegen einen echten Server getestet.**
- **145 automatische Datenbank-Prüfungen** (Sicherheitsregeln, Feed, Admin) bestehen alle.
- **118 echte Klick-Prüfungen** in der App bestehen alle. Dabei liefen echte Konten, echte E-Mail-Codes, echte Uploads und echte Admin-Aktionen.

**Wichtigste Einschränkung:** Die App lief noch **nicht auf einem echten Android-Handy**. In meiner Umgebung gibt es keinen Android-Emulator. Die Klick-Tests liefen deshalb in der Browser-Version derselben App. Mehr dazu unter „Bekannte Grenzen“.

---

## ✅ Fertig und getestet

| Bereich | Was genau | Getestet durch |
|---|---|---|
| Registrierung | E-Mail + Passwort (min. 8 Zeichen, Buchstaben + Zahlen), Zustimmung zu den Regeln, **6-stelliger Code per E-Mail**, falscher Code → deutsche Meldung, „Neuen Code senden“ erst nach 60 Sekunden | Klick-Test + DB-Test |
| Anmelden / Abmelden | Anmelden, Abmelden; Hinweis „E-Mail noch nicht bestätigt“ ist gebaut | Klick-Test (Hinweis: nur gebaut, nicht automatisch getestet) |
| Passwort vergessen | Code per E-Mail → neues Passwort → Anmeldung mit neuem Passwort | Klick-Test + DB-Test |
| Profil einrichten | Benutzername mit Live-Prüfung, Anzeigename, **Geburtsdatum privat (16+)**, Profilbild, Beschreibung, Interessen | Klick-Test + DB-Test |
| Geschützte Namen | `niyadim`, `n1yad1m`, `admin`, `fame_team`, `support` u. a. werden abgelehnt (auch mit Ziffern statt Buchstaben) | Klick-Test + DB-Test |
| Video-Upload | Auswahl, Länge prüfen (max. 60 s, klare Meldung), **Vorschaubild automatisch**, Beschreibung + Hashtags, **Fortschrittsbalken** | Klick-Test (Browser). „Abbrechen“ und die 50-MB-Grenze sind gebaut, aber nicht automatisch getestet |
| Foto-Upload | automatisch auf 1080 px verkleinert | Klick-Test (Browser) |
| Doppelter Upload | wird vom **Server** erkannt, keine Datei-Leichen | Klick-Test + DB-Test |
| Feed | Vollbild, Wischen, **Autoplay**, **Tippen = Pause**, **Ton an/aus**, immer nur ein Video spielt | Klick-Test |
| Reiter | „Für dich“ und „Neu hier“ | Klick-Test + DB-Test |
| Like, Kommentar, Teilen, Speichern, Folgen | Zähler stimmen in App und Datenbank | Klick-Test + DB-Test |
| Kommentare | schreiben, **eigene löschen**, melden | Klick-Test |
| Aufrufe | nur echte Aufrufe (ab 1,5 s, einmal pro Konto, nicht eigene), auch beim Verlassen oder Schließen der App | Klick-Test + DB-Test |
| Suche | Nutzer und Hashtags, Hashtag-Seite | Klick-Test |
| Profile | eigenes + fremdes Profil, Beiträge/Gespeichert, Profil bearbeiten | Klick-Test |
| Benachrichtigungen in der App | Like, Kommentar, neuer Follower, **live** (roter Punkt erscheint sofort) | Klick-Test |
| Creator-Statistik | Aufrufe, Zu-Ende-geschaut, Likes, Kommentare, Teilen, Speichern, Follower, je Beitrag mit Verteilungs-Status | Klick-Test + DB-Test |
| Melden | 10 Gründe, doppelte Meldung wird freundlich abgelehnt | Klick-Test + DB-Test |
| Blockieren | und Blockierung aufheben (Liste „Blockiert“) | Klick-Test + DB-Test |
| Eigene Inhalte löschen | Beitrag inkl. Dateien | Klick-Test |
| Konto löschen | nur mit Eingabe „LÖSCHEN“, alles wird entfernt | Klick-Test + DB-Test |
| Admin-Bereich | nur für den Besitzer: Übersicht, Meldungen (dringende zuerst), Nutzer (mit E-Mail), Beiträge entfernen (Datei endgültig löschen), Kommentare entfernen, Konten sperren/entsperren, **Protokoll** | Klick-Test + DB-Test |
| Kronen-Symbol | überall neben Niyadim (Feed, Kommentare, Suche, Profil), **vom Server gesetzt**, nicht fälschbar | Klick-Test + DB-Test |
| Nur ein Admin | ein zweiter Besitzer ist **technisch unmöglich**, niemand kann sich selbst eintragen | DB-Test |
| Gesperrte Konten | können sich nicht anmelden, sehen eine Sperr-Seite mit Grund | Klick-Test + DB-Test |
| Fairer Feed | Testgruppe für jeden neuen Beitrag, ≥ 30 % kleine Creator, max. 2 pro Creator, „Ruhen“ ohne Strafe | DB-Test |
| Spam-Schutz | Obergrenzen für Uploads, Kommentare, Likes, Folgen, Meldungen, Aufrufe | DB-Test |
| Rechtstexte | Seiten für Impressum, Datenschutz, Nutzungsbedingungen, Urheberrecht (**Inhalt = Platzhalter**) und Community-Regeln (fertige Hausregeln) | Klick-Test (alle 5 Seiten öffnen sich) |
| Leere / Lade- / Fehler-Zustände | auf jeder Seite, Fehler mit „Nochmal versuchen“ | Leere Zustände im Klick-Test gesehen. Fehler-Zustände (z. B. kein Internet) sind gebaut, aber **nicht automatisch getestet** |
| Eigenes App-Symbol | grünes „F“ mit Funken, kein fremdes Logo | angesehen |

---

## 🐞 Beim Testen gefundene und behobene Fehler

Diese Fehler hat der Klick-Test gefunden. Alle sind behoben und werden jetzt mitgetestet:

1. Nach der E-Mail-Bestätigung landete man kurz auf der falschen Seite statt bei „Profil einrichten“.
2. Der Dialog „Kommentar löschen?“ erschien **hinter** dem Kommentar-Fenster und war nicht klickbar.
3. Ein Aufruf wurde nicht gezählt, wenn man die App direkt beim Video schloss.
4. Ein geöffneter Link zu einem Beitrag landete beim Kaltstart im Feed statt beim Beitrag.
5. Das Video füllte im Browser nicht den ganzen Bildschirm.
6. **Server-Fehler:** Das Sperren eines Kontos brachte den Anmelde-Dienst durcheinander (Wert „unendlich“). Jetzt gilt ein festes Datum in 100 Jahren.
7. Kommentar- und Melde-Liste konnten über dem Feed **nicht scrollen**. Bei vielen Kommentaren wäre das auch auf dem Handy aufgefallen.
8. Datumsfelder liefen über den Rand, „1 haben“ → „1 hat“, „diesen Konto“ → „dieses Konto“, Protokoll war nicht lesbar.
9. Unnötige Android-Berechtigung „Über anderen Apps einblenden“ entfernt.

---

## ❌ Nicht fertig / bewusst nicht in Phase 1

- **Phase 2 und 3** wurden wie verlangt **nicht** angefangen.
- **Video-Verkleinerung auf dem Handy:** fehlt. Deshalb gilt die Grenze 60 s / 50 MB, mit klarer Meldung.
  Günstigste echte Lösung später: `react-native-compressor` (kostenlos, läuft auf dem Handy).
- **Push-Mitteilungen** (wenn die App geschlossen ist): nicht gebaut. Benachrichtigungen gibt es in der App.
- **iPhone-App:** Der Code ist dafür vorbereitet, eine iPhone-Version wurde aber nicht gebaut. Dafür braucht es ein Apple-Developer-Konto (99 US-$/Jahr) und EAS Build oder einen Mac.
- **Rechtstexte:** nur Platzhalter. Sie müssen vor dem Start von einer Fachperson ausgefüllt werden.

---

## ⚠️ Bekannte Grenzen (ehrlich)

1. **Nicht auf einem echten Handy getestet.** Die Android-Teile, die es im Browser nicht gibt, sind gebaut, aber nicht auf einem Gerät ausprobiert:
   - Vorschaubild aus dem Video erzeugen
   - Hochladen mit Fortschritt
   - Prüfsumme gegen Doppel-Uploads
   - Galerie-Auswahl auf Android

   **Bitte zuerst mit der Test-APK genau das ausprobieren:** ein Video und ein Foto hochladen.
2. Die Test-APK läuft nur auf **64-Bit-Handys** (arm64). Das sind praktisch alle Handys ab etwa 2017. Das hält die Datei kleiner.
3. Die Test-APK ist mit einem **Test-Schlüssel** signiert. Für den Play Store gibt es später einen eigenen Schlüssel (macht EAS automatisch). Eine spätere Store-Version ersetzt die Test-APK deshalb nicht automatisch. Vorher die Test-APK deinstallieren.
4. Der Teilen-Link `fame://beitrag/…` öffnet die App nur, wenn sie installiert ist. Manche Messenger machen ihn nicht anklickbar. Der mitgeschickte direkte Video-Link funktioniert immer.
   Echte Web-Links (`https://…`) brauchen eine Domain und eine kleine Webseite. Das ist ein Punkt für Phase 2.
5. Die Sperr-Seite erscheint bei einem gerade angemeldeten Nutzer **beim nächsten Öffnen der App**. Bis dahin schlägt jede Aktion mit „Dein Konto ist gesperrt.“ fehl.
6. Getestet wurde mit dem **lokalen Supabase**. Das ist dieselbe Software wie in der Cloud, aber nicht dein echtes Cloud-Projekt. Ebenso wurde ein **lokaler Test-Mailserver** benutzt, nicht Brevo/Resend.
7. Last-Tests (Tausende gleichzeitige Nutzer) wurden nicht gemacht.

---

## 🛠️ Was du einrichten musst

Schritt für Schritt steht alles in der [README](README.md):

1. Supabase-Projekt anlegen (Region Frankfurt)
2. `supabase/schema.sql` im SQL Editor ausführen
3. Anmeldung einstellen + E-Mail-Vorlagen mit `{{ .Token }}` einfügen
4. Eigenen E-Mail-Versand (SMTP) eintragen, z. B. Brevo
5. Project URL + öffentlichen Schlüssel in der App eintragen („Server verbinden“)
6. In der App registrieren → dich per SQL als Besitzer eintragen → Name `niyadim` wählen
7. Rechtstexte von einer Fachperson ausfüllen lassen
8. Später: Google-Play-Konto (einmalig 25 US-$)

---

## 💶 Kosten (Kurzfassung)

- **Zum Testen: 0 €** (Supabase Free, Brevo Free), plus Domain ca. 1–15 €/Jahr.
- **Öffentlicher Start:** Supabase Pro ca. **25 US-$/Monat** + Google Play einmalig 25 US-$.
- **Größter Kostenfaktor später:** der Datenverkehr der Videos. Details und die günstigste Lösung stehen in der README, Abschnitt 8.

---

## 🧪 Ehrliche Test-Liste

**Datenbank-Test** (`tools/db-test.mjs`): **145 / 145 bestanden**. Bereiche:
1. Registrierung, Bestätigungscode, Anmeldung, Passwort vergessen
2. Profil: Mindestalter, gesperrte Namen, private Daten
3. Upload: eigener Ordner, echte Datei, Doppel-Upload, Vorschaubild
4. Feed: Testgruppe, Aufrufe, Fake-Schutz
5. Like, Kommentar, Teilen, Speichern, Benachrichtigungen
6. Folgen, Suche, Blockieren
7. Melden
8. Admin: nur das Besitzer-Konto (32 Prüfungen)
9. Konto löschen
10. Faire Verteilung
11. Spam-Schutz und Statistik

**Klick-Test** (`tools/ui-test.mjs`, echte Bedienung der App im Browser, Handy-Größe 390×844): **118 / 118 bestanden**, keine Programmfehler. Bereiche:
1. Server verbinden (geheimer Schlüssel wird abgelehnt), alle 5 Rechtstext-Seiten
2. Registrierung über die Oberfläche mit echtem E-Mail-Code, Wartezeit für „Neuen Code senden“
3. Upload: zu langes Video, echtes Video, Foto, doppelter Upload
4. Zuschauer: Feed, Abspielen, Pause, Ton, Like, Kommentar, Speichern, Teilen, Folgen, Aufruf-Zählung
5. Wischen im Feed (nur ein Video spielt)
6. Suche, Hashtags, Profil, Folgen/Entfolgen
7. Melden und Blockieren
8. Benachrichtigungen (live), Statistik, Profil bearbeiten, Beitrag löschen
9. Passwort vergessen
10. Besitzer: Krone, Admin-Bereich, Sperren, Beitrag samt Datei entfernen, Protokoll
11. Konto löschen

**Nicht getestet:**
- auf echtem Android-Handy
- iPhone
- echter Cloud-Server
- echter Mail-Anbieter
- Cloud-Build mit EAS (Expo-Server von hier aus gesperrt)
- Last
