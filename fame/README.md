# FAME – Social-Media-App für kleine Creator (Version 0.2)

**FAME** ist eine Kurzvideo- und Foto-App. Das Ziel: **Jeder neue Beitrag bekommt eine echte Chance**, auch von Leuten mit 0 Followern.

- Besitzerin/Besitzer und einziger Admin: **Niyadim**
- Technik: React Native + Expo (Android, iPhone, Browser) und Supabase (Datenbank, Anmeldung, Datei-Speicher)
- Arbeitsname „FAME“: Der Name lässt sich zentral in **`brand.json`** ändern (siehe unten).

> Alles in dieser Anleitung ist echt. Es gibt keine erfundenen Nutzerzahlen und keine Demo-Daten.
> Ohne eigenen Supabase-Server zeigt die App nur den Bildschirm „Server verbinden“.

---

## Inhalt

1. [Was du brauchst](#1-was-du-brauchst)
2. [Einrichtung Schritt für Schritt](#2-einrichtung-schritt-für-schritt)
3. [Dich als Besitzer (Admin) eintragen](#3-dich-als-besitzer-admin-eintragen)
4. [App starten und bauen](#4-app-starten-und-bauen)
5. [So funktioniert der faire Feed](#5-so-funktioniert-der-faire-feed)
6. [Sicherheit: was der Server erzwingt](#6-sicherheit-was-der-server-erzwingt)
7. [Namen ändern](#7-namen-ändern)
8. [Kosten](#8-kosten)
9. [Tests](#9-tests)
10. [Rechtliches (noch zu erledigen)](#10-rechtliches-noch-zu-erledigen)
11. [Ordner-Übersicht](#11-ordner-übersicht)

---

## 1. Was du brauchst

| Was | Wofür | Kosten |
|---|---|---|
| Supabase-Konto (supabase.com) | Datenbank, Anmeldung, Video-Speicher | Start kostenlos |
| E-Mail-Versand (SMTP), z. B. Brevo oder Resend | Bestätigungs-Codes und „Passwort vergessen“-Codes | Start kostenlos |
| Eigene Domain (z. B. bei IONOS, Strato, Cloudflare) | Absender-Adresse für E-Mails, Impressum | ca. 1–15 € pro Jahr |
| Google-Play-Entwicklerkonto | App im Play Store veröffentlichen | einmalig 25 US-$ |
| Apple-Developer-Konto (nur für iPhone) | App im App Store | 99 US-$ pro Jahr |
| Expo-Konto (expo.dev, optional) | APK/App in der Cloud bauen lassen | Start kostenlos |

Zum Testen reichen die kostenlosen Stufen.

---

## 2. Einrichtung Schritt für Schritt

### Schritt 1: Supabase-Projekt anlegen
1. Auf **supabase.com** anmelden und auf **New project** klicken.
2. Name: z. B. `fame`. **Region: Frankfurt (eu-central-1)**. Die Daten bleiben so in der EU (wichtig für die DSGVO).
3. Ein starkes Datenbank-Passwort wählen und **sicher aufbewahren** (Passwort-Manager). Es kommt **nie** in die App.

### Schritt 2: Datenbank einrichten (die DB-Datei)
1. Im Supabase-Dashboard links auf **SQL Editor** und dann **New query** klicken.
2. Den **kompletten Inhalt** der Datei [`supabase/schema.sql`](supabase/schema.sql) hineinkopieren.
3. Auf **Run** klicken. Es sollte „Success“ erscheinen.

Die Datei darf mehrfach ausgeführt werden (z. B. nach einem Update). Vorhandene Daten bleiben erhalten.

**Am Handy:** Der ganze Text ist zu lang. Das Eingabefeld von Supabase friert damit am Handy ein.
Nimm stattdessen die **9 kleinen Teile** `teil-1.sql` bis `teil-9.sql` im Ordner [`supabase/handy/`](supabase/handy/) und führe sie **der Reihe nach** aus:
jeweils *New query* → Teil einfügen → *Run* → nächster Teil. Zusammen ergeben sie genau dieselbe Datenbank.
Nach jeder Änderung an `schema.sql` die Teile neu erzeugen: `npm run schema:handy`.

#### Schon eingerichtet? Update auf Version 0.2

Wenn deine Datenbank schon mit Version 0.1 läuft, musst du **nicht** alles neu machen. Führe nur diese
**3 Update-Teile** der Reihe nach aus (gleich wie oben: *New query* → einfügen → *Run*):

1. [`supabase/handy/update-0.2-teil-1.sql`](supabase/handy/update-0.2-teil-1.sql)
2. [`supabase/handy/update-0.2-teil-2.sql`](supabase/handy/update-0.2-teil-2.sql)
3. [`supabase/handy/update-0.2-teil-3.sql`](supabase/handy/update-0.2-teil-3.sql)

Alle Beiträge, Konten und Likes bleiben erhalten. Die Teile dürfen auch doppelt ausgeführt werden.
Solange das Update fehlt, läuft die App normal weiter; nur Umfragen, Entdecker und die Challenge bleiben
ausgeblendet, und du siehst als Besitzer im Profil und im Admin-Bereich den Hinweis „Server-Update nötig“.
Sie legt alles an: Tabellen, Sicherheitsregeln, den Speicher für Videos und Bilder (`medien`, `avatare`), Feed-Logik und Admin-Funktionen.

### Schritt 3: Anmeldung einstellen
Im Dashboard unter **Authentication**:
1. **Sign In / Providers → Email**: eingeschaltet lassen. **Confirm email: AN**.
2. **Email OTP Length: 6**, **Email OTP Expiration: 3600** (1 Stunde).
3. **Password**: Mindestlänge **8**, Anforderung „Buchstaben und Ziffern“.
4. **Emails → Templates**: Die App arbeitet mit **6-stelligen Codes**, nicht mit Links:
   - **Confirm signup**: Betreff `Dein FAME-Bestätigungscode`, Inhalt aus [`supabase/templates/bestaetigung.html`](supabase/templates/bestaetigung.html) einfügen.
   - **Reset password**: Betreff `Dein FAME-Code zum Zurücksetzen des Passworts`, Inhalt aus [`supabase/templates/passwort.html`](supabase/templates/passwort.html) einfügen.
   - Wichtig: Im Text muss `{{ .Token }}` stehen. Das ist der Code.

### Schritt 4: Eigenen E-Mail-Versand einrichten (Pflicht für echte Nutzer)
Der eingebaute Supabase-Mailversand ist nur zum Ausprobieren gedacht. Er schickt sehr wenige E-Mails pro Stunde und oft nur an Team-Mitglieder.
1. Bei einem SMTP-Anbieter ein kostenloses Konto anlegen (z. B. **Brevo**: ca. 300 Mails/Tag gratis, oder **Resend**).
2. Dort deine Domain bestätigen (der Anbieter zeigt dir die DNS-Einträge).
3. In Supabase: **Authentication → Emails → SMTP Settings** → Host, Port, Benutzer, Passwort des Anbieters eintragen. Absender z. B. `noreply@deine-domain.de`.

Das SMTP-Passwort steht **nur in Supabase**, nie in der App.

### Schritt 5: Öffentliche Verbindungsdaten holen
**Project Settings → API** (bzw. **API Keys**):
- **Project URL**, z. B. `https://abcd1234.supabase.co`
- **Publishable key** (`sb_publishable_…`) oder der ältere **anon**-Schlüssel

⚠️ **Niemals** den **Secret key** (`sb_secret_…`) oder **service_role** verwenden. Die App erkennt diese Schlüssel und lehnt sie ab.

### Schritt 6: App mit deinem Server verbinden
Es gibt zwei Wege:

**Weg A – ohne Programmieren (für die Test-APK):**
Beim ersten Start zeigt die App „Server verbinden“. Dort Project URL und öffentlichen Schlüssel eintragen und auf „Verbinden“ tippen. Die App prüft die Verbindung sofort.

**Weg B – fest eingebaut (für die echte Veröffentlichung):**
1. Die Datei [`.env.example`](.env.example) kopieren und die Kopie `.env` nennen.
2. Die beiden Werte eintragen.
3. Die App neu bauen (siehe Abschnitt 4). Danach startet sie direkt mit deinem Server.

---

## 3. Dich als Besitzer (Admin) eintragen

Es gibt **genau einen** Admin, und zwar dich. Niemand kann sich in der App selbst zum Admin machen. Dafür gibt es keine Funktion und keinen Knopf. Eintragen geht **nur** im SQL Editor von Supabase.

1. In der App ganz normal **registrieren** (deine echte E-Mail) und den **Code bestätigen**.
2. Auf dem Bildschirm „Dein Profil“ **noch nichts speichern**.
3. Im Supabase-Dashboard → **SQL Editor** → **New query** Folgendes ausführen (deine E-Mail einsetzen):

   ```sql
   insert into public.app_owner (user_id)
   select id from auth.users where email = 'DEINE-EMAIL@beispiel.de';
   ```

4. Zurück in der App den Benutzernamen **`niyadim`** wählen und speichern. Dieser Name ist für alle anderen gesperrt, für dich als Besitzer aber frei.
5. App einmal schließen und neu öffnen. Unter **Profil** erscheint jetzt der Knopf **Admin**.

Danach:
- Neben deinem Namen erscheint überall das **Kronen-Symbol**: im Feed, in Kommentaren, in der Suche und im Profil. Der Server setzt es. Niemand kann es fälschen oder kopieren.
- Ähnliche Namen wie `niyadim`, `n1yad1m`, `admin`, `support`, `fame_team` usw. kann sich niemand sonst nehmen.
- Jede Admin-Aktion (Beitrag entfernen, Konto sperren, Meldung erledigen …) wird mit Zeit und Grund **protokolliert** (Admin → Protokoll).
- Das Besitzer-Konto kann weder gesperrt noch über die App gelöscht werden.

---

## 4. App starten und bauen

> Du musst das nicht selbst machen, um die Test-APK zu benutzen. Dieser Teil ist für später oder für eine helfende Person.

Voraussetzung: Node.js 22 oder neuer.

```bash
cd fame
npm install
npx expo start          # Entwicklung (Expo Go / Browser mit Taste w)
npx tsc --noEmit        # Typprüfung
```

**Android-APK in der Cloud bauen (einfachster Weg):**
```bash
npx eas-cli@latest login
npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_URL --value "https://…supabase.co" --visibility plaintext
npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "sb_publishable_…" --visibility plaintext
npx eas-cli@latest build -p android --profile preview
```
Am Ende bekommst du einen Download-Link für die APK. Die Profile stehen in [`eas.json`](eas.json): `preview` baut eine APK zum Testen, `production` ein Paket für den Play Store.
*Hinweis: Den Cloud-Weg konnte ich hier nicht ausprobieren, weil die Expo-Server aus meiner Umgebung gesperrt sind. Die Test-APK habe ich lokal gebaut (unten).*

**Lokal bauen (so wurde die Test-APK gebaut):**
```bash
npx expo prebuild -p android --clean
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```
Danach mit dem eigenen Schlüssel signieren (`apksigner`). Den Signatur-Schlüssel (`*.jks`, `keystore.properties`) **niemals** ins Git hochladen. Die `.gitignore` verhindert das bereits.

---

## 5. So funktioniert der faire Feed

Das Ziel: Nicht nur große Accounts werden gesehen, sondern **jeder neue Beitrag bekommt eine echte Testgruppe**.

**1. Jeder neue Beitrag startet in einer Testgruppe.**
Ein neues Video wird zuerst etwa **30 Personen** gezeigt, egal wie viele Follower du hast.

**2. Die Reaktion entscheidet, wie es weitergeht.**
Wenn die Testgruppe voll ist, berechnet der Server eine Punktzahl zwischen 0 und 1:
- **45 %** Zu-Ende-Schauen (das wichtigste Signal)
- **20 %** Likes
- **13 %** Teilen
- **12 %** Speichern
- **10 %** Kommentare

Liegt die Punktzahl bei **0,30 oder höher**, kommt das Video in die nächste Stufe: **150 → 600 → 2.500 → 10.000** Zuschauer und mehr.
Sonst „ruht“ es. Es wird dann seltener gezeigt, aber nie gelöscht. **Dein Konto wird dadurch nicht schlechter bewertet.** Dein nächster Beitrag startet wieder ganz neu mit einer Testgruppe.

**3. Feste Plätze im „Für dich“-Feed.**
Auf jeder Seite des Feeds sind Plätze reserviert:
- bis zu **50 %** für neue Beiträge in ihrer Testgruppe (die mit den wenigsten Aufrufen zuerst)
- mindestens **30 %** für kleine Creator (unter 1.000 Follower)
- der Rest nach Qualität (Punktzahl)
- höchstens **2 Beiträge pro Creator** auf einer Seite, damit niemand den Feed übernimmt
- etwas Bonus für Accounts, denen du folgst, und für Hashtags zu deinen Interessen
- schon Gesehenes wird nicht wiederholt

**4. Der Reiter „Neu hier“** zeigt **nur** Beiträge von kleinen Creatorn (unter 1.000 Follower). Videos, die noch Zuschauer brauchen, kommen zuerst.

**5. Nur echte Aufrufe zählen.**
- nur angemeldete Konten
- nur einmal pro Konto und Beitrag
- nie beim eigenen Beitrag
- erst ab **1,5 Sekunden** Zuschauen (Fotos: 1 Sekunde)
- mit Obergrenzen gegen Bots (z. B. höchstens 1.200 Aufrufe pro Konto und Stunde)

Gekaufte oder automatische Aufrufe bringen deshalb kaum etwas.

**6. Entdecker (neu in 0.2).**
Neue Beiträge in der Testgruppe tragen im Feed den Hinweis **„Neu · Testgruppe“**. Wer so einen Beitrag früh liked,
gibt einen „Tipp“ ab. Schafft der Beitrag danach die Testgruppe (Punktzahl ≥ 0,30), passiert automatisch:
- der Creator bekommt die Meldung **„Durchbruch!“**
- alle, die ihn in der Testgruppe geliked haben, bekommen **„Volltreffer!“** und eine **Entdeckung** (goldener Stern als Zahl im Profil)
- unter *Profil → Entdeckt* stehen die entdeckten Beiträge und die eigene Bilanz (Volltreffer, laufende Tipps, Trefferquote)

Das zählt nur echt: Der eigene Beitrag zählt nicht, gesperrte Konten zählen nicht, und jeder Beitrag kann nur einmal durchbrechen.

**7. Umfragen (neu in 0.2).**
Beim Hochladen kann man eine Frage mit **2 bis 4 Antworten** anhängen. Jedes Konto stimmt **einmal** ab (nicht beim eigenen Beitrag).
Die Prozente sind echte Stimmen. Der Creator sieht die Ergebnisse sofort, alle anderen nach ihrer Stimme.

**8. Challenge der Woche (neu in 0.2).**
Du als Besitzer startest im **Admin-Bereich → Challenge** ein Thema mit eigenem Hashtag (Dauer 3, 7 oder 14 Tage).
Alle sehen dann oben rechts im Feed einen **Pokal** und in der Suche eine Karte. Mitmachen heißt: Beitrag mit dem Hashtag hochladen
(beim Hochladen gibt es dafür einen Knopf „Bei #… mitmachen“).
Am Ende (oder wenn du sie vorher beendest) wertet der Server aus: Die **3 besten Beiträge** kommen aufs Treppchen,
**pro Person höchstens ein Platz**, nur Beiträge mit **mindestens 3 Aufrufen**. Die Gewinner bekommen eine Meldung.
Es läuft immer nur eine Challenge gleichzeitig. Start und Ende stehen im Admin-Protokoll.

---

## 6. Sicherheit: was der Server erzwingt

Alle Regeln stehen in der Datenbank (Postgres „Row Level Security“). Die App kann sie **nicht** umgehen, auch eine veränderte App nicht.

- **Private Daten bleiben privat:** Geburtsdatum, E-Mail und Interessen sieht nur das eigene Konto. Die E-Mail sieht sonst nur der Besitzer im Admin-Bereich.
- **Mindestalter 16:** Der Server prüft es beim Anlegen des Profils.
- **Dateien:** Jeder darf nur in seinen eigenen Ordner hochladen. Erlaubt sind Videos bis 60 Sekunden / 50 MB und Bilder. Doppelte Uploads werden erkannt.
- **Spam- und Bot-Schutz** durch Obergrenzen pro Konto, zum Beispiel:
  - 20 Uploads pro Tag
  - 6 Kommentare pro Minute und 60 pro Stunde
  - 300 Likes pro Stunde
  - 200 neue „Folgen“ pro Tag
  - 30 Meldungen pro Stunde
- **Blockieren:** Blockierte sehen deine Beiträge nicht und können nicht kommentieren oder dir folgen.
- **Melden:** Meldungen zu „Gefährdung von Minderjährigen“, „Sexuelle Inhalte“ und „Gewalt“ werden im Admin-Bereich als **DRINGEND** ganz oben angezeigt.
- **Sperren:** Ein gesperrtes Konto kann sich nicht mehr anmelden. Wer gerade angemeldet ist, kann nichts mehr posten, liken oder kommentieren und sieht beim nächsten Öffnen der App eine Sperr-Seite mit dem Grund.
- **Konto löschen:** Löscht Profil, Beiträge, Kommentare, Likes und die eigenen Dateien endgültig.
- **Keine geheimen Schlüssel in der App.** Die App kennt nur den öffentlichen Schlüssel.
- **Keine Datenweitergabe, kein Verkauf von Daten.** Es gibt keine Werbe- oder Analyse-Dienste in der App.

---

## 7. Namen ändern

**In der App** steht der Name an **einer Stelle**: [`brand.json`](brand.json) (`name`, `slogan`, `slug`, `scheme`, `androidPackage`, `iosBundleId`). Alle Texte in der App lesen den Namen von dort.

**Außerhalb der App** musst du zusätzlich anpassen:
1. Betreff und Text der beiden **E-Mail-Vorlagen** in Supabase (Schritt 3)
2. Optional neue **geschützte Namen** im SQL Editor ergänzen, z. B.:
   ```sql
   insert into public.reserved_names (word, mode) values ('neuername', 'genau'), ('neuernameteam', 'enthaelt')
   on conflict do nothing;
   ```

Achtung: Wird `androidPackage` geändert, nachdem die App im Play Store ist, gilt sie dort als **neue** App. Den Paketnamen also vor der ersten Veröffentlichung endgültig festlegen.

---

## 8. Kosten

*Stand meines Wissens, Ende 2026. Bitte vor dem Start auf supabase.com/pricing nachsehen. Preise ändern sich.*

| Phase | Was | ca. Kosten |
|---|---|---|
| Testen / erste Nutzer | Supabase Free (500 MB Datenbank, 1 GB Speicher, 5 GB Datenverkehr/Monat) | 0 € |
| | Brevo/Resend Free | 0 € |
| | Domain | 1–15 €/Jahr |
| Öffentlicher Start | Supabase Pro (8 GB DB, 100 GB Speicher, 250 GB Datenverkehr inkl.) | ca. 25 US-$/Monat |
| | Google Play | einmalig 25 US-$ |

**Ehrlicher Hinweis zu Videos:** Der größte Kostenfaktor ist der **Datenverkehr**, also jedes abgespielte Video.
Beispiel: 1.000 aktive Nutzer, die täglich je 30 Videos à 3 MB ansehen, ergeben rund 2,7 TB im Monat. Das würde bei Supabase grob **200 US-$ zusätzlich pro Monat** kosten.
Die günstigste echte Lösung für später (Phase 2/3): Videos bei einem Anbieter **ohne Gebühren für Datenverkehr** speichern (z. B. Cloudflare R2) und vorher auf dem Handy verkleinern.
Der kostenlose Supabase-Plan **pausiert das Projekt nach etwa einer Woche ohne Nutzung**. Für echte Nutzer brauchst du deshalb Pro.

---

## 9. Tests

Getestet wird gegen einen **echten** lokalen Supabase-Server mit echten Konten, echten E-Mail-Codes und echten Uploads. Es gibt keine Attrappen.

```bash
# Voraussetzung: Docker + Supabase CLI, lokaler Server läuft (supabase start)
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/schema.sql
node tools/mail-sink.mjs &                     # fängt die E-Mails mit den Codes ab
npm run test:db                                # 206 Prüfungen: Sicherheitsregeln, Feed, Admin, Entdecker, Umfragen, Challenge …
npx expo export -p web --output-dir /tmp/web && node tools/serve-web.mjs /tmp/web 8091 &
WEB_URL=http://127.0.0.1:8091 npm run test:ui         # 180 echte Klick-Prüfungen im Browser
```

Die genaue Liste, was getestet wurde und was nicht, steht in [`BERICHT-PHASE-1.md`](BERICHT-PHASE-1.md) und [`BERICHT-0.2.md`](BERICHT-0.2.md).

---

## 10. Rechtliches (noch zu erledigen)

In der App gibt es die Seiten **Impressum, Datenschutz, Nutzungsbedingungen, Community-Regeln und Urheberrecht**. Ihr Inhalt steht in [`src/content/legal.ts`](src/content/legal.ts). Impressum, Datenschutz, Nutzungsbedingungen und Urheberrecht sind mit **„⚠️ PLATZHALTER“** markiert. Die Community-Regeln sind fertig geschriebene Hausregeln, die du nach Wunsch ändern kannst.

**Vor dem öffentlichen Start** müssen diese Texte von einer Fachperson (Anwalt oder seriöser Generator, z. B. für Impressum und DSGVO) **vollständig** ausgefüllt werden:
- Impressum mit echter Anschrift
- Datenschutzerklärung: Supabase als Auftragsverarbeiter, Serverstandort, Löschfristen
- Melde- und Beschwerdeweg nach dem Digital Services Act (DSA)
- Kinder- und Jugendschutz (Mindestalter 16)

Null Toleranz für sexuelle Inhalte und jede Gefährdung von Kindern steht bereits in den Community-Regeln. Solche Meldungen haben im Admin-Bereich höchste Priorität.

---

## 11. Ordner-Übersicht

```
fame/
├── brand.json              ← Name & Kennung der App (zentrale Stelle)
├── app.config.ts           ← Expo-Einstellungen (liest brand.json)
├── .env.example            ← Vorlage für die öffentlichen Verbindungsdaten
├── supabase/
│   ├── schema.sql          ← DIE Datenbank-Datei (alles in einer Datei)
│   ├── handy/              ← dieselbe Datei in Handy-Stücken (teil-1…9) + Update-Teile für 0.2
│   └── templates/          ← E-Mail-Vorlagen mit 6-stelligem Code
├── src/
│   ├── app/                ← alle Bildschirme (jede Datei = eine Seite)
│   ├── components/         ← Bausteine (Feed, Kommentare, Knöpfe …)
│   ├── lib/                ← Logik (Anmeldung, Upload, Server-Aufrufe, Fehlertexte)
│   └── content/legal.ts    ← Rechtstexte (Platzhalter!)
└── tools/                  ← Test-Werkzeuge (db-test, ui-test, mail-sink)
```
