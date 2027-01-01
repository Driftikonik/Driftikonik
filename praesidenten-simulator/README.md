# Präsidenten-Simulator

**Spieleentwickler: Niyadim**

Ein deutschsprachiger Lebens- und Politiksimulator für Smartphones. Du startest als arbeitsloser Mensch in der fiktiven Stadt Kesselbach, kämpfst dich durch Bürgergeld-Anträge, Rechnungen, Minijobs und Weiterbildungen und steigst über zehn Ränge bis ins Präsidialamt auf. Zehn simulierte Mitspieler verfolgen eigene Karrieren, stellen eigene Anträge und reagieren auf deine Politik.

Alle Personen, Parteien, Firmen und Orte sind frei erfunden.

---

## Inhalt

1. [Schnellstart](#schnellstart)
2. [Spielinhalt im Überblick](#spielinhalt-im-überblick)
3. [Projektstruktur](#projektstruktur)
4. [Als App auf dem Samsung-Handy (Android)](#als-app-auf-dem-samsung-handy-android)
5. [Als App auf dem iPhone (iOS)](#als-app-auf-dem-iphone-ios)
6. [Eigene Grafiken, Musik und Sounds einbinden](#eigene-grafiken-musik-und-sounds-einbinden)
7. [Das Spiel auf ca. 2 GB ausbauen](#das-spiel-auf-ca-2-gb-ausbauen)
8. [Admin-Konsole](#admin-konsole)
9. [3D-Stadt und Multiplayer](#3d-stadt-und-multiplayer)
10. [Online-Mehrspieler mit Supabase](#online-mehrspieler-mit-supabase)
11. [Tests](#tests)

---

## Schnellstart

Voraussetzung: [Node.js](https://nodejs.org) ab Version 18.

```bash
cd praesidenten-simulator
npm install          # Build-Werkzeuge (esbuild, Tailwind, React)
npm run build        # erzeugt dist/
npm run serve        # lokaler Server auf http://localhost:8080
```

Der Build erzeugt zwei Varianten:

| Datei | Zweck |
| --- | --- |
| `dist/pwa/` | Installierbare Web-App (PWA) mit Manifest, Icons, Service Worker (offline spielbar) und Asset-Ordner. Auch die Grundlage für Capacitor. |
| `dist/praesidenten-simulator.html` | Eine einzige Datei mit dem kompletten Spiel (für claude.ai-Artifacts oder zum Verschicken). |

Der Spielstand wird automatisch im Gerät gespeichert (localStorage).

---

## Spielinhalt im Überblick

### So ist das Spiel aufgebaut

| Ebene | Was du siehst |
| --- | --- |
| **3D-Welt (Vollbild)** | Kesselbach mit begehbaren Gebäuden, Verkehr, Tageszeit. Hier spielst du. |
| **HUD** | Links oben: Spielerkarte (Name, Rang, Geld, Energie, Sättigung, Gesundheit, Stress, Psyche) und Missions-Tracker mit Zielrichtung und Entfernung. Rechts oben: runde Minikarte, Uhrzeit, Ort, Pause. Rechts unten: Handy, Tag beenden, 7 Tage vorspulen. |
| **Missionen** | Zehn Kapitel, eins pro Rang (von „Ganz unten“ bis „Staatsoberhaupt“). Jedes Kapitel listet die Schritte zur nächsten Beförderung; dazu Tagesziele (Hunger, Termine, Schichten, Rechnungen, Krisen …). Das verfolgte Ziel leuchtet als goldene Lichtsäule in der Stadt, drinnen zeigt ein Pfeil auf den richtigen Schalter. |
| **Ingame-Handy** | Alle Menüs als Apps: Missionen, Status, Karriere (Jobcenter / Schichtplan / … / Präsidialamt), Bank, Börse, Essen, Wohnen, Beziehung, Freizeit, Unterlagen, Staat, Mitspieler, News, Live, Rangliste, Post. Am Handy Vollbild, am PC als Seitenleiste neben der Stadt. |
| **Pausemenü** | Fortsetzen, Handy, Speichern, Einstellungen, Steuerung, Info & Credits, Admin-Konsole, Hauptmenü. |
| **Szenen** | Ladebildschirm mit Tipps, Kapitel-Einblendung, Beförderungsszene mit deiner 3D-Figur im neuen Outfit. |

### Neu in Version 2.8.0 – Echte Ampeln, Läden, Tankstelle, Waschanlage, Tauben und Regen

- **Figur verschwindet nicht mehr bei naher Kamera:** Kam die Kamera ganz nah an einen Menschen heran (zum Beispiel wenn man am See mit dem Rücken zu Bäumen stand), verschwand die Figur manchmal ganz – nur die gelbe Präsidenten-Schärpe schwebte allein in der Luft; manchmal fehlte nur der Kopf. Grund: Jede Figur hat eine unsichtbare Hülle, mit der das Spiel schnell prüft, ob sie im Bild ist. Diese Hülle lag gekippt flach am Boden, fast einen Meter neben der Figur. War die Kamera nah, lag die Hülle außerhalb des Bildes, und das Spiel ließ die Figur weg. Jetzt sitzt die Hülle genau um die stehende Figur. Das gilt für die Spielfigur und für alle Passanten; auch ihre Schatten werden dadurch zuverlässiger gezeichnet.
- **Echter Bäckerstand auf dem Marktplatz:** Der Stand der Bäckerei Kesselkorn war eine braune Kiste mit sechs Broten darauf. Jetzt ist er ein richtiger Marktstand: eine Theke aus senkrechten Holzbrettern mit Sockel und einem ovalen Schild, darauf eine helle Arbeitsplatte. Vorn steht eine Vitrine mit schräger Glasscheibe, Stahlkanten und einer Glasablage. Darin stehen fünf Weidenkörbe mit Brötchen, Körnerbrötchen, Laugenbrezeln, Laugenstangen und zwei Brotlaiben. Auf der Ablage liegen Streusel- und Kirschkuchen. Hinten gibt es ein Brotregal mit vier schrägen Böden voller Brote, dazu eine Kaffeemaschine mit Bechern, ein Kartenterminal, Bäckertüten und einen Korb mit Baguettes. Das Holzgestell trägt eine rot-weiß gestreifte Stoffmarkise, die leicht durchhängt und etwas durchscheint, mit gezacktem Stoffrand vorn und an den Seiten. Vorn hängt das grüne Kopfschild „Bäckerei Kesselkorn“, hinten zur Straße ein zweites Schild. Unter dem Balken hängt eine Lichterkette, die nachts leuchtet; auch die Vitrine wird dann beleuchtet. Vor dem Stand steht ein Kundenstopper mit Kreidetafel und den echten Preisen aus dem Spiel: belegtes Brötchen, Laugenbrezel und Cappuccino. Der Stand zeigt zur Platzmitte und ist nach Material zusammengefasst, braucht also nur wenige Zeichenaufrufe.
- **Echtere Grasbüschel:** Die hohen Grasbüschel auf den Rasenflächen sahen aus wie dunkle, gerade Kämme, die auf dem Rasen stehen. Jetzt hat jeder Büschel eine runde Form: in der Mitte hohe Halme, am Rand kurze, die nach außen kippen. Unten haben die Halme fast dieselbe Farbe wie der Rasen, so dass der Büschel aus dem Rasen herauswächst. Außerdem bekommen die Halme ihr Licht wie der Boden darunter. Dadurch gibt es keine schwarzen Seiten mehr, wenn man gegen die Sonne schaut. Im Park wirkt die Wiese jetzt wie ein dichter, gewachsener Rasen.
- **Stadttauben auf dem Marktplatz:** Tagsüber laufen auf dem Marktplatz Tauben herum, auf der hohen Stufe 14, auf der niedrigen 8. Viele sammeln sich beim Bäckerstand. Sie sind graublau und haben einen grün-violett schillernden Hals, zwei schwarze Binden auf den Flügeln, dunkle Schwanzspitzen, rote Beine und einen Schnabel mit heller Wachshaut. Sie laufen mit dem typischen Kopfnicken, bleiben stehen und picken. Kommt jemand näher als gut zwei Meter, fliegen sie mit schlagenden Flügeln auf, und oft fliegen die Nachbarn gleich mit. Sie gleiten ein Stück und landen ein paar Meter weiter wieder. Nachts schlafen Tauben, deshalb sind sie dann nicht zu sehen. Alle Tauben zusammen brauchen nur vier Zeichenaufrufe.
- **Fußgängerampeln an allen Kreuzungen:** Bisher gab es an den Ampelmasten nur Signale für Autos. Jetzt hängt an jedem Mast unter der Autoampel für jeden angrenzenden Überweg eine Fußgängerampel mit zwei Kammern und Blendschutz. Sie zeigt zur Ecke gegenüber, so wie man sie beim Warten sieht. Oben leuchtet das rote stehende Männchen, unten das grüne gehende Männchen (eigene einfache Sinnbilder). Geschaltet wird passend zur Autoampel: Grün gibt es nur, wenn die Autos in Gehrichtung Grün haben; bei Gelb und Rot steht das rote Männchen. In Griffhöhe hängt an der Seite, an der man wartet, ein gelber Anforderungstaster mit dem Feld „Signal kommt“, einer Drucktaste und einem Pfeil zum Überweg.
- **Echte Waschanlage an der Tankstelle:** Bisher war die Halle innen kahl und grau, und die Bürsten waren glatte blaue Rohre. Jetzt ist die Halle außen mit Sandwichpaneelen verkleidet (Fugen, dunkler Sockel). Innen ist sie bis drei Meter hoch gefliest, hat einen nassen Betonboden mit Abflussrinne, Fahrschienen für das Portal, eine Radführung und zwei LED-Leuchtbänder unter der Decke, die nachts die Halle erhellen. Das Portal hat Edelstahl-Ständer auf Fahrwerken und einen Querträger mit Laufschrift („EINFAHRT FREI“, beim Waschen „PROGRAMM LÄUFT“). Dazu kommen Textilbürsten aus vielen einzelnen Lamellen, ein Sprühbogen mit Düsen und eine Trocknerdüse. Vor der Einfahrt steht auf der Fahrerseite ein Bedienterminal mit Anfahrschutz. Es zeigt die beiden Programme mit den Preisen, die das Spiel wirklich berechnet (Basis 8 €, Premium mit Wachs 15 €). An der Rückwand stehen ein Chemie-Schrank und Kanister.
- **Echter Autohaus-Showroom:** Hinter den beiden Schaufenstern des Autohauses war bisher nur eine weiße Wand wie in einem Leuchtkasten. Jetzt hat die Rückwand oben ein dunkles Band mit goldener Linie und dem Schriftzug „AUTOHAUS KESSELBACH“, darunter einen Wandbildschirm mit Fahrzeugbild. Der Boden besteht aus großen hellen Fliesen (60 × 60 cm) mit Fugen. Vor jedem Ausstellungswagen steht ein Preisständer mit Modellname und Preis. Die Angaben kommen direkt aus dem Autohaus-Katalog des Spiels („Sportwagen GT“ 168.000 €, „Premium-SUV X7“ 86.000 €) und stimmen deshalb immer mit dem Kaufmenü überein.
- **Echtes Tankstellendach:** Bisher war die Unterseite eine glatte Fläche mit runden Scheiben, und die Stützen waren dunkelblaue Vierkantrohre. Jetzt hat das Dach eine Paneeldecke aus schmalen Metallpaneelen mit Fugen und quadratische LED-Einbauleuchten mit Metallrahmen. Nachts leuchten sie, und die Decke wird vom zurückgeworfenen Licht hell. Die Stützen sind hellgrau verkleidet, mit Fuge, rotem Band und Kopfplatte unter dem Dach. An der Außenseite hängen ein roter Feuerlöscher-Kasten bzw. ein gelber Not-Aus-Schalter für die Zapfanlage, dazu ein Sicherheitsschild (Rauchen, offenes Feuer und Handy verboten, Motor aus; eigene einfache Piktogramme).
- **Echte Schaufensterrahmen an Supermarkt, Getränkemarkt, Sparkasse, Presse und Kneipe:** Bisher steckte jede Auslage in einem tiefschwarzen Metallkasten mit breitem Sockel, der wie ein dicker Bilderrahmen wirkte. Jetzt haben die Fenster schlanke Pfosten und einen Sturz in Anthrazit mit Abdeckblech und Glasleisten rund um die Scheibe. Der Sockel besteht aus polierten Natursteinplatten mit Fugen, darauf liegt eine Fensterbank aus Edelstahl. Am Tag und nachts wirkt das wie ein echtes Ladenlokal.
- **Echte Eingänge an Jobcenter, Läden, Sparkasse, Presse, Ministerien und Autohaus:** Bisher hing über jeder Tür eine dunkle Platte, und die Glastür war eine glatte blaugraue Fläche mit zwei Strichen. Jetzt gibt es ein Vordach aus Stahl und leicht satiniertem Glas. Es hat eine Stirnblende, Seitenträger, ein Wandprofil, zwei Querträger, zwei schräge Konsolen zur Wand und zwei Einbauleuchten, die nachts angehen. Durch das Glas sieht man die Fenster darüber. Die Glastür hat jetzt zwei Flügel mit Rahmenprofilen, Mittelstoß, Sockelblech und Oberlicht. Dazu kommen lange Stoßgriffe aus Edelstahl mit Haltern, ein heller Markierungsstreifen in Augenhöhe und eine Sauberlaufmatte auf der Stufe. Tagsüber sieht man die Eingangshalle gedämpft hinter der Spiegelung, nachts leuchtet sie. Auch Schule/VHS, Parteibüro, Kneipe und Arztpraxis haben über ihrer Holztür jetzt dieses Vordach statt einer farbigen Platte.
- **Echter Kiosk am Park:** Bisher ein Backsteinhäuschen mit großer dunkler Glas-Doppeltür, flachem dunklem Vordach, kleinem Fenster und einem Kasten mit drei Zeitungskarten (eine davon trug den Namen einer echten Zeitung). Jetzt: ein vorgebautes Verkaufsfenster mit Edelstahl-Theke und Schiebefenster, dessen eine Hälfte offen ist. Dahinter liegt die Auslage mit Regalen, hellen Seitenwänden und einer Lichtleiste. Auf der Theke stehen ein Kartenterminal und ein Kaugummi-Aufsteller, am Glas hängen die Schilder „Geöffnet“ und „Kartenzahlung“. Darüber sitzt eine gestreifte Markise mit bogenförmigem Volant, Seitenteilen und Fallstange. Daneben gibt es eine schmale grüne Personaltür mit Glaseinsatz, Schild „Privat“, Stufe und Wandleuchte. Dazu kommen ein Zeitungsständer aus Draht mit neun erfundenen Titeln (Kesselbote, Sport, Rätsel …) und eine Preistafel. Die Preise auf der Tafel stammen direkt aus dem Spiel (Cappuccino 2,60 €, Laugenbrezel 1,10 €). Die Kundschaft steht jetzt an der Theke.
- **Echter Stadtbus:** Bisher ein gelber Kasten mit hohem schwarzem Fensterband und schwarzen Klötzen statt Radkästen. Jetzt hat die Karosserie ausgeschnittene Radläufe mit dunklem Radhaus dahinter. Die Räder sind echte Busräder: Reifen mit runder Flanke, Stahlfelge mit zehn Handlöchern und Radmuttern. Das Fensterband sitzt tief wie beim Niederflurbus, vorn links gibt es ein Fahrerfenster. Die Frontscheibe ist schwarz eingefasst. Durch sie sieht man den Fahrer mit Lenkrad, das Armaturenbrett und den Gang mit Lichtbändern, Sitzreihen, gelben Haltestangen und Fahrgästen, nachts beleuchtet. Dazu kommen eine LED-Zielanzeige, Scheinwerfer mit Tagfahrlicht, Blinker, Wischer und Spiegel an geschwungenen Armen. Die zwei Doppeltüren haben Rahmen, Mitteldichtung, einen grünen Türknopf und an der Mitteltür das Rollstuhl-Zeichen. An der Seite sitzen eine Zielanzeige hinter der Fronttür, der Schriftzug der frei erfundenen „Verkehrsbetriebe Kesselbach“, die Wagennummer, Rammschutzleisten und orange Seitenleuchten. Das Heck hat eine Motorklappe mit Lüftungsgitter, Rückleuchten-Säulen (Rück-, Blink- und Rückfahrlicht), Liniennummer und Kennzeichen. Auf dem Dach sitzen eine gerundete Klimaanlage und Dachluken.
- **Echte Zapfsäulen an der Tankstelle:** Bisher weiße Kästen mit rotem Deckel, grünem Feld und drei farbigen Klötzen. Jetzt: Sockel mit Edelstahl-Blende, Unterschrank mit Lüftungsgitter und Türfuge, auf beiden Seiten eine Anzeige im dunklen Glasfeld (Betrag, Liter, Preis je Liter), ein Bezahlterminal mit kleinem Bildschirm, Tasten und Kartenschlitz, drei Zapfpistolen mit Griff in der Sortenfarbe, Auslauf und Bügel in Haltern mit Sortenschild (Super E10, Super E5, Diesel). Die Schläuche kommen oben an den Ecken heraus und hängen seitlich im Bogen herab. Der Kopf zeigt die Sortenpreise – dieselben wie am Preis-Pylon – und an den Enden die Säulennummer. Die Dachstützen haben statt roter Klötze runde Stahlmanschetten mit gelb-schwarzem Warnband.
- **Schaufenster wie echte Läden:** Die vorgebauten Auslagen (Sparkasse, Redaktion, Gasthaus, Läden) hatten innen die dunklen Metall-Innenseiten des Rahmens und wirkten wie schwarze Kästen. Jetzt hat jede Auslage helle Seitenwände, eine Decke mit drei Einbauleuchten und einen Boden (im Gasthaus Holz). In der SB-Zone der Sparkasse stehen statt grauer Kästen zwei echte Geldautomaten wie draußen an der Straße, dazwischen ein Prospektständer mit Faltblättern (Konto, Sparen, Vorsorge); das Plakat hängt kleiner darüber.
- **Echte Geldautomaten und Briefkästen:** Der Geldautomat war ein schwarzer Kasten mit weißem Feld. Jetzt ist er eine Außensäule aus Anthrazit und gebürstetem Stahl mit rotem Leuchtkopf „GELDAUTOMAT“ (leuchtet nachts), Dach und Sichtschutz-Blenden, einem leicht geneigten Bildschirm mit Begrüßung („Bitte stecken Sie Ihre Karte ein“) und je vier Tasten daneben, einem schrägen PIN-Feld mit Zifferntasten und roter, gelber und grüner Taste unter einer Abdeckung, Kartenschlitz mit grünem Licht, Belegausgabe, Geldausgabe mit Verschluss, Kamera und Sockel. Der Briefkasten war eine flache gelbe Platte auf einer Stange. Jetzt: Kasten mit abgerundeten Kanten und gewölbtem Dach, Einwurfklappe mit Regenlippe, Aufschrift „BRIEFE“ mit einem frei erfundenen Umschlag-Zeichen, weißes Leerungsschild, Schloss, auf einem Vierkantpfosten mit Fußplatte.
- **Echte Brunnen vor dem Bundestag:** Bisher ein grauer Zylinder mit flacher blauer Scheibe, einer glatten Säule und einem durchsichtigen Kegel als Wasserstrahl. Jetzt: rundes Becken aus hellem Naturstein mit Sockelstufe, Fußprofil und überstehendem, gerundetem Rand; in der Mitte ein gedrechselter Schaft mit flacher Schale und einem Aufsatz mit Düse. Aus der Düse steigt ein Strahl und fällt als Schirm aus zehn Bögen in die Schale, über den Schalenrand läuft ein Wasservorhang aus einzelnen Strähnen ins Becken – das Wasser fließt sichtbar. Das Brunnenwasser ist klar und flach: man sieht den Steingrund mit einem wandernden Lichtnetz (wie Sonnenlicht im Schwimmbad), Wellenringe und Schaum dort, wo das Wasser auftrifft, und am Rand den Schatten der Beckenwand. Stein unter Wasser und im Spritzbereich ist nass und dunkler. Nachts leuchten Unterwasserscheinwerfer Wasser und Vorhang warm an. Auf „Niedrig“ ohne Lichtnetz und mit weniger Kanten.
- **Echte Wartehäuschen an den Bushaltestellen:** Bisher eine flache Dachplatte auf dünnen Stangen, eine schwebende Holzbank und kaum sichtbares Glas. Jetzt: Stahlrahmen aus Vierkantprofilen, Rück- und Seitenwand aus Glas mit einem Streifen weißer Vogelschutz-Punkte, ein leicht geneigtes Glasdach mit dunkler Blende, auf der der Name der Haltestelle steht, die Werbevitrine im Alurahmen, eine Metallbank mit Lochblech-Sitz auf zwei Beinen und ein Fahrplankasten am Pfosten. Nachts leuchtet ein Lichtband unter dem Dach. Das H-Schild ist jetzt eine gelbe Scheibe mit grünem Rand und grünem H, darunter ein Namensschild – von beiden Seiten richtig herum lesbar (vorher von hinten spiegelverkehrt).
- **Echte Fahnen mit eigenem Wappen:** Auf Rathaus, Bundestag, Ministerien und Präsidialamt wehten einfarbige, glatte Flächen. Jetzt sind es Stofffahnen mit frei erfundenen Motiven (keine echten Hoheitszeichen): die Stadtfahne von Kesselbach in Gold und Rot mit einem Wappenschild – schwarzer Kessel über blauen Wellen, also „Kessel“ und „Bach“ –, die Fahne der Republik in Gold mit blauem, weiß abgesetztem Mittelstreifen und die Standarte des Präsidialamts in Blau mit Goldrand und goldenem Stern. Man sieht feine Webfäden; die Fahnen bauschen sich im Wind mit Falten, die Licht und Schatten bekommen, und das freie Ende hängt etwas durch. Die Masten sind schlanker, aus Aluminium und tragen einen vergoldeten Knauf.
- **Echte Ampeln:** Die Ampeln waren schwarze Kästen mit drei Kugeln auf einer Stange. Jetzt sind es Ampeln wie an deutschen Kreuzungen: grauer Stahlmast mit Fußmanschette und Kappe, davor an zwei Schellen der Signalgeber aus drei Kammern, jede mit runder Blende und einer Schute (halbrunder Blendschutz) über dem Glas, dahinter die schwarze Kontrasttafel mit weißem Rand. Die Gläser sind flach statt kugelig, und auch ausgeschaltet sieht man, welches rot, gelb oder grün ist.
- **Säulenhallen auf festem Grund und ein Portal für den Bundestag:** Die großen Säulen vor Bundestag und Präsidialamt schwebten knapp einen halben Meter über einer zu schmalen, zu niedrigen Treppe – die äußeren Säulen sogar fast einen Meter über dem Pflaster. Jetzt stehen alle Säulen auf einem durchgehenden Unterbau aus hellem Naturstein (Stylobat), zu dem zwei Stufen über die ganze Breite hinaufführen; die Türen beginnen auf seiner Oberkante. Das flache graue Vordach unter den Säulenhallen ist weg. Der Bundestag hat statt der schlichten dunklen Glastür ein hohes Portal: Doppeltür aus Bronze und Glas mit Sockelblechen, langen Messing-Stoßgriffen und einem Oberlicht mit Sprossen, in einem profilierten Steingewände mit Verdachung; nachts sieht man die erleuchtete Halle dahinter. Die Fassadenstrahler stehen jetzt auf dem Sockel statt knapp davor in der Luft.
- **Dichte Ziersträucher und echte Bodenstrahler:** Die Sträucher am See und vor den Amtsgebäuden waren glatte grüne Klumpen mit ein paar abstehenden Blättern. Jetzt liegt eine geschlossene Hülle aus vielen kleinen Blattbüscheln auf jedem Strauch (fast anliegend, nach außen gerichtet), mit wenigen abstehenden Trieben; das Innere ist dunkel wie bei einem echten Busch. Die Fassadenstrahler vor Rathaus, Bundestag, Präsidialamt und Ministerien waren schwarze Kästen – jetzt sind es echte kleine Bodenstrahler: Grundplatte, U-Bügel mit Stellschrauben, rundes Gehäuse mit Kühlrippen und Blendring, schräg zur Fassade geneigt.
- **Fehler behoben – Figuren ohne Kopf:** Manchmal fehlte einer Figur (auch der eigenen Spielfigur) plötzlich der Kopf. Ursache: Beim Verlassen eines Gebäudes (z. B. der eigenen Wohnung mit Mitbewohnern) oder nach Ereignissen wie einer Demonstration räumte das Spiel die Figuren darin auf und gab dabei auch Kopf- und Halsformen frei, die sich alle Figuren mit demselben Gesicht teilen. Eine Messung zeigte: Beim Verlassen der Wohnung wurden 9 geteilte Formen, 9 Materialien und 8 Bilder gelöscht. Jetzt erkennt das Aufräumen echte Figuren und gibt nur deren eigene Teile frei; gemessen werden 0 gelöschte geteilte Teile.
- **Echtes Gebälk über den Säulenhallen:** Über den großen Säulenreihen von Bundestag und Präsidialamt lag bisher eine flache weiße Platte. Jetzt tragen die Säulen ein richtiges Gebälk wie beim Rathaus: gestufter Architrav, Fries mit der Inschrift, Zahnschnitt und weit vorkragendes Kranzgesims – passend zur Säulenhöhe größer gebaut. Damit die oberste Fensterreihe frei bleibt, endet das Gebälk auf derselben Höhe wie früher die Platte; dafür sind die Säulen etwas kürzer (schlanke 9 : 1 wie bei ionischen Säulen). Die Inschrift besteht jetzt aus dunklen Bronzebuchstaben, weil der Fries mittags im Schatten des Gesimses liegt und helles Gold auf hellem Stein dort kaum zu lesen war.
- **Räume hinter den Fenstern mit echter Tiefe:** Hinter den Schaufenstern der Läden, den Glasbändern der Bürohäuser und den erleuchteten Wohnungsfenstern liegt jetzt ein Raum mit Rückwand, Seitenwänden, Boden und Decke. Wer schräg vorbeigeht, sieht mehr von einer Seitenwand, wie bei einem echten Raum. Das rechnet der Grafikchip für jeden Bildpunkt aus, ganz ohne zusätzliche 3D-Modelle (auf „Niedrig“ bleibt das flache Bild).
- **Echter Säulengiebel am Rathaus:** Über den Rathaus-Säulen lag bisher ein schlichter Kasten mit einem flachen Dreieck darauf. Jetzt trägt das Vordach ein richtiges Gebälk wie bei klassischen Bauten: ein in drei Stufen vorspringender Architrav, darüber der Fries mit der goldenen Inschrift „RATHAUS“, eine Reihe kleiner Steinwürfel (Zahnschnitt), ein weit vorkragendes Kranzgesims und ein Giebeldreieck mit schrägen Gesimskanten. Der Giebel ist flach genug, dass er die Fensterbänke im ersten Stock nicht verdeckt. Auf „Niedrig“ entfällt der Zahnschnitt.
- **Echte Fensterflügel:** Bisher lag nur ein dünnes Kreuz auf der Scheibe. Jetzt hat jedes Fenster einen richtigen Rahmen rund um die Scheiben, zwei Flügel mit dickerem Mittelpfosten und unten einen breiteren Rahmen, wie bei echten Fenstern. Altbauten haben zusätzlich einen Querbalken mit Oberlicht darüber. Zwischen Rahmen und Glas sieht man eine schmale schwarze Gummidichtung. Der Rahmen sitzt tiefer als die Fensterumrandung, die Innenkanten liegen im Schatten. Jedes Haus hat seine eigene Rahmenfarbe: meist weiß oder cremeweiß, bei modernen Häusern oft anthrazit, bei Altbauten auch Holzbraun oder Tannengrün. Alle Fenster eines Hauses passen zusammen. Auf der Stufe „Niedrig“ bleibt es wie bisher.
- **Echte Haustüren an den Reihenhäusern:** Die 36 Haustüren der Reihenhäuser waren flache, einfarbige Platten. Jetzt hat jede Tür sechs erhabene Füllungen mit schrägen Kanten, Holzmaserung, einen Briefschlitz aus Messing im Mittelriegel und unten etwas Schmutz. Jede Tür behält ihre Hausfarbe (Braun, Grün, Grau, Rot, Weiß oder Blau). Die Füllungen werfen je nach Sonnenstand Licht und Schatten, auf „Niedrig“ ohne diesen Effekt.
- **Echte Holztüren an alten Häusern:** Rathaus, Präsidialamt, Parteihaus, Kneipe, Arztpraxis, Volkshochschule und die älteren Wohnhäuser hatten dieselbe dunkle Glasplatte als Tür wie ein Bürohaus. Jetzt haben sie eine zweiflügelige Holztür mit je drei erhabenen Füllungen. Die Füllungen haben schräge Kanten, die je nach Sonnenstand Licht und Schatten werfen. Dazu kommen Holzmaserung, Messingknäufe, ein Briefschlitz und etwas Spritzwasser-Schmutz unten. Ringsum sitzt ein Steingewände, darüber ein Oberlicht aus Glas mit Sprossen, das nachts warm von innen leuchtet. Jedes Haus hat seine eigene Holzfarbe: Eiche, Tannengrün, Ochsenblut, Taubenblau oder Nussbaum. Der Bundestag und die modernen Glasbauten behalten ihre Glastüren.
- **Echte Säulen und Steintreppen:** Die Säulen an Rathaus, Präsidialamt und Bundestag waren glatte Röhren zwischen zwei Kästen. Jetzt sind sie nach klassischem Vorbild gebaut. Unten steht eine quadratische Platte, darauf ein Fuß mit dickem Wulst, Kehle und kleinem Wulst. Der Schaft ist im unteren Drittel gerade und wird nach oben leicht schmaler, wie bei echten Säulen. Er hat 20 senkrechte Rillen (Kanneluren), die oben und unten rund auslaufen. Oben sitzt ein Kapitell mit Halsring, ausladendem Wulst und Deckplatte. Der helle Kalkstein ist unten etwas angeschmutzt und hat feine Regenspuren. Die Treppen vor den Regierungsbauten sind jetzt aus hellem Naturstein statt aus dunklem Sockelstein, der wie schwarze Kästen aussah. Bei Regen werden sie nass.
- **Echte Stockenten:** Die Enten auf dem See sind neu gebaut. Vorher waren es Kugeln mit einem Kasten als Schnabel, einem Rohr als Hals und einem spitzen Kegel als Schwanz, also eher Gummienten. Jetzt haben sie einen geformten Körper mit breiter Brust, flachem Bauch und schmal zulaufendem, leicht gehobenem Heck. Sie liegen etwa zu einem Drittel im Wasser. Das Weibchen hat braune Schuppenfedern mit hellem Saum, einen dunklen Scheitel, einen Augenstreif und einen orangefarbenen Schnabel mit dunklem Sattel. Der Erpel hat einen grün glänzenden Kopf, einen weißen Halsring, eine kastanienbraune Brust, graue Flanken mit feinen Wellenlinien, ein schwarzes Heck mit weißem Schwanz und die kleine Ringellocke. Beide haben angelegte Flügel mit blauem, weiß gesäumtem Spiegel und einen flachen, vorn breiteren Schnabel mit dunklem Nagel an der Spitze.
- **Echtes Seeufer:** Das Schilf ist neu gebaut. Jeder Horst hat jetzt viele lange, spitz zulaufende Blätter, die sich oben nach außen biegen, dazwischen trockene, helle Halme vom Vorjahr. Die braunen Rohrkolben sitzen richtig auf ihren dünnen Stängeln und haben oben die feine Spitze. Vorher schwebten sie neben geraden grünen Stäben. Das Schilf wächst in dichten Gruppen im flachen Wasser, dazwischen bleibt das Ufer frei. Am Sand gibt es direkt am Wasser einen dunklen, nassen Streifen, der in feuchten und dann trockenen Sand übergeht. Der äußere Rand des Sandes ist kein exakter Kreis mehr, er läuft unregelmäßig ins Gras aus.
- **Echter Regen:** Die Regentropfen sind jetzt so hell wie das Licht, das auf sie fällt. Tagsüber sieht man feine, unterschiedlich lange Schlieren vor den Häusern. Nachts sind sie fast unsichtbar, außer im Schein der Laternen: Dort leuchtet ein warmer Schleier aus fallenden Tropfen, wie bei echtem Regen in der Nacht. Bei Gewitter blitzen sie mit auf. Direkt vor der Kamera und weit hinten werden sie ausgeblendet. Die Tropfen fallen jetzt auf der Grafikkarte und nicht mehr auf dem Hauptprozessor, darum gibt es mehr Tropfen bei weniger Rechenarbeit.
- **Echte Abfallbehälter:** Am Gehweg stehen jetzt Abfallbehälter wie in deutschen Städten: ein verzinkter Pfosten, daran ein dunkelgrüner, matter Blechbehälter mit senkrechten Sicken und gerolltem Rand, darüber ein Regendach mit dunklem Einwurfspalt. Der Einwurf zeigt zur Straße. Vorher war es ein grüner Zylinder mit Deckel. Alle Behälter zusammen kosten weiter nur einen Zeichenaufruf.
- **Echte Waren hinter Glas:** In den Läden hinter den Schaufenstern stehen jetzt Reihen gleicher Packungen nebeneinander wie im Supermarkt, statt einzelner bunter Klötzchen. Sie haben gedämpfte Verpackungsfarben, Etiketten, Preisschilder an der Regalkante und einen Schatten unter jedem Regalboden. Im Snack-Automaten an der Haltestelle liegen Chipstüten, Schokoriegel, Flaschen und Dosen hinter Spiralen. Im Kiosk-Fenster gibt es Getränke, Süßes und Zeitschriften. Die Markise darüber hat scharfe Streifen in Stoffstruktur. Die Häuser am Stadtrand sind am Sockel schmutziger und leicht fleckig, wie die Häuser in der Stadt.
- **Regenschirme:** Bei Regen und Gewitter spannen gut sechs von zehn erwachsenen Passanten einen Schirm auf, in acht verschiedenen Farben. Sie halten ihn mit angewinkeltem rechtem Arm über dem Kopf und beim Gehen leicht nach vorn geneigt. Wer gerade telefoniert, sitzt, trägt oder einen Wagen schiebt, hat die Hand nicht frei und darum keinen Schirm.
- **Laternen spiegeln sich auf nasser Straße:** Nachts im Regen wirft jede nahe Straßenlaterne einen schmalen, langen Lichtstreifen auf den nassen Asphalt, in Pfützen kürzer und schärfer wie in einem Spiegel. Es spiegeln sich die Laternen der Straße, auf der man steht. Laternen hinter den Häusern spiegeln sich nicht.
- **Echtes Regenwetter:** Bei Regen, Gewitter, Nebel und Schnee ist der Himmel jetzt eine geschlossene graue Wolkendecke (vorher blauer Himmel mit Schönwetterwolken), und es gibt keine harten Sonnenschatten mehr, das Licht kommt weich von überall. Auf der Fahrbahn bilden sich Pfützen in Mulden, an der Rinne und in den Spurrinnen. Sie spiegeln den Himmel, haben einen dunklen nassen Rand, und Regentropfen schlagen Ringe hinein. Auf „Niedrig“ bleibt es wie bisher.
- **Schaufenster ohne Leuchtkasten-Effekt:** Die Rückwände der großen Schaufenster (Discounter, Sparkasse, Redaktion, Kneipe, Autohaus) leuchten tagsüber nicht mehr so grell wie die Sonne draußen, denn drinnen ist es dunkler. Das Licht der Deckenleuchten fällt nach unten und zu den Seiten hin sanft ab. Nachts strahlen die Läden wie bisher hell.
- **Echte Flachdächer:** Die glatten grauen Dachflächen sind jetzt Dachpappe mit Nähten, Flicken, ausgeblichenen Stellen und dunklen Wasserflecken, wo Pfützen getrocknet sind, oder eine Kiesschüttung. An der Brüstung sammelt sich Schmutz. Darauf stehen Klimageräte mit Lüftergitter, Lüftungsrohre mit Regenhut, Dachluken, Lichtkuppeln und manchmal eine Antenne; auf den kleineren Stadthäusern Lüfter und Luken. Unter der Glaskuppel des Bundestags bleibt alles frei (nicht auf „Niedrig“).
- **Echte Bäume am Stadtrand:** Die runden, glatten Laubkugeln in den Vorstadtgärten sind ersetzt. Bis etwa 200 m vom Stadtkern stehen dort jetzt große, gebaute Bäume mit Stamm, Ästen und einzelnen Blättern, die im Wind schwingen, und Nadelbäume mit hängenden Zweigen. Nur die ganz fernen Bäume im Dunst bleiben einfach, damit das Handy schnell bleibt (nicht auf „Niedrig“).
- **Regenspuren unter den Fensterbänken:** Unter den meisten Wohnungsfenstern ziehen sich feine graue Schlieren die Wand hinunter, wie dort, wo Regenwasser von der Fensterbank abläuft (vier Stärken, manche Fenster fast sauber). Die Spuren werden wie die Wand beleuchtet und liegen auch im Schatten richtig (nicht auf „Niedrig“).
- **Straßen mit Gebrauchsspuren:** Auf der Fahrbahn gibt es jetzt geteerte Risse (eine vergossene Mittelnaht, Querrisse, auf „Mittel“ und „Hoch“ auch feine Risse längs der Fahrspur), Flicken mit gewelltem Rand und Teernaht, Schmutz in der Rinne am Bordstein und großflächig hellere und dunklere Abschnitte. In der Ferne blenden die feinen Risse aus, damit nichts flimmert.

### Neu in Version 2.7.0 – Räume wie echt: Decke, Fensterblick, Sonne, echte Böden, Betten

- **Decke:** Wer im Raum auf Augenhöhe schaut, sah oben bisher Schwarz. Jetzt hat jeder Raum eine helle Putzdecke. Sie zeigt nach unten und bleibt darum unsichtbar, wenn die Kamera von oben in den Raum blickt. Weil das Hauptlicht von oben kommt und sie nicht erreicht, leuchtet sie leicht selbst – am Fenster heller, zur Tür und in den Ecken dunkler, wie zurückgeworfenes Tageslicht; abends wärmer und etwas dunkler (Lampenlicht).
- **Echte Böden:** Fotos echter Böden statt gemalter Streifen (Poly Haven, CC0): Fischgrät-Parkett im Rathaus, im Amtssitz, in den Ministerien und in großen Wohnungen, alte Dielen in Altbau, WG, Elternhaus, VHS, Partei und Kiosk, Eichen-Laminat in den übrigen Wohnungen und bei der Zeitung, dunkle Bohlen im Gasthaus, Schachbrett-Marmor in der Sparkasse. Auch die neuen Dielen beim Renovieren sind jetzt Fotoboden.
- **Echter Blick aus dem Fenster:** Statt eines gemalten Himmels zeigen die Fenster Fotos echter Straßen und Gärten, je nach Ort: Backsteinhäuser in der Stadt, Villen aus Villa, Penthouse und Rathaus, ein Garten aus kleinen Wohnungen, eine grüne Straße aus Gasthaus und Praxis, Wiesen und Hügel aus dem Eigenheim am Stadtrand. Nachts wird der Blick dunkelblau wie bisher.
- **Fotodrucke an der Wand:** Die Wandbilder sind jetzt echte Landschaftsfotos (See, Abendfeld, Morgennebel, Sonnenblumen, Bach, Wald, Tafelberg) statt gemalter Flächen.
- **Sonnenlicht durchs Fenster:** Scheint die Sonne, fällt ihr Licht als heller Fleck in Fensterform (mit Fensterkreuz) auf den Boden. Er wandert mit der Uhrzeit: morgens lang und schräg von Osten, mittags kurz am Fenster, nachmittags von Westen. Bei Wolken, Regen und nachts verschwindet er. Der Boden wird darin heller wie unter echter Sonne (heller Boden viel heller, dunkler Boden bleibt dunkel), statt weiß übermalt zu werden.
- **Echter Flachbildfernseher:** Der Fernseher war ein 1,8 × 1 m großer schwarzer Kasten, der 30 cm über einem braunen Klotz schwebte. Jetzt ist es ein dünner 55-Zoll-Fernseher (1,23 × 0,71 m) mit schmalem Rahmen, Standfuß und glänzendem Bildschirm, auf einem Lowboard.
- **Echte Betten:** Statt brauner Kiste mit weißer Platte: Holzrahmen auf Füßen, gepolstertes Kopfteil aus Samt, Matratze mit runden Kanten und Leinenlaken, eine Bettdecke mit weichen Falten, die über Seiten und Fußende hängt, aufgeplusterte Kissen, die am Kopfteil lehnen, und eine Strickdecke quer über dem Fußende. Die Stoffe tragen das echte Gewebe (Foto) in der Farbe des Betts.
- **Echte Teppiche:** Statt flacher Farbfläche: 1,4 cm dick mit weichen Kanten, mit Bordüre, Zierlinien und Zickzack-Band, in großen Wohnungen und im Amtssitz mit Medaillon in der Mitte; feiner Flor und Fransen an den kurzen Seiten.
- **Echte Hecken:** Statt grüner Kästen mit scharfen Kanten: ein runder, unregelmäßig ausgebeulter Kern mit Laubbild und darauf tausende kleine Blätterbüschel, die schräg abstehen. Oben heller, unten dunkler und leicht eingezogen wie bei geschnittenen Hecken. Am Stadtrand (mehrere Kilometer Hecke) gröber, nahe der Stadt feiner. „Niedrig“: nur der Kern.
- **Rasen aus einem Foto:** Der Rasen ist jetzt ein echtes Rasenfoto (Poly Haven, CC0) in gedämpftem Stadtrasen-Grün statt gemalter Striche. Die Grasbüschel haben feinere, gebogene Halme mit trockenen Spitzen und wachsen aus dem Boden ohne harte Kante.
- **Bewohnte Häuser am Stadtrand:** Die Fenster der Vorstadthäuser waren schwarze Flächen. Jetzt hängen Gardinen mit Falten und Raffung oder halb heruntergelassene Rollos dahinter, das Glas zeigt einen hellen Spiegelstreifen und ist glatt, so dass es den echten Himmel spiegelt.
- **Gardinen in der Stadt:** In rund zwei Dritteln der dunklen Wohnungsfenster hängen jetzt helle Schals mit Raffung, Scheibengardinen, Rollos oder schwere dunkle Vorhänge hinter dem spiegelnden Glas. Tagsüber werden sie vom Fensterlicht angestrahlt, nachts sind sie dunkel. Das Glas ist dafür etwas durchsichtiger.
- **Blätter auch in der Ferne:** Blätter, Halme und Hecken verschwanden aus der Ferne, weil ihre kleinen Bildstufen zu durchsichtig wurden. Jetzt bleibt die Blattmenge auf jeder Stufe gleich: Hecken und Büsche sehen auch weit weg belaubt aus statt glatt.
- **Himmel 4K in zwei Teilen:** Das 4K-Himmelpaket (631 MB) war zu groß, um es als eine Datei zu verschicken. Es gibt es jetzt auch in zwei Teilen zu je rund 315 MB (`…-Himmel-4K-Teil1.prsultra` und `…-Teil2.prsultra`). Jeder Teil hat Tag-, Abend- und Nachthimmel. Das Spiel legt die Himmel aller eingelesenen Teile zusammen. Teil 1 allein ersetzt das 2K-Paket (gleicher Name); Teil 2 allein ergänzt das 2K-Paket um 30 Himmel in 4K.
- **Werkzeuge:** `tools/tex/make_views.py` (Fensterblicke und Wandbilder aus Rundum-Fotos), `tools/tex/make_tex.py` mit Auswahl der Arten und ohne Farbangleich für Böden bzw. grau für Stoffe, `tools/ultra/split_sky.mjs` (Himmel-Paket teilen). In `tools/shots.mjs` darf die Raumkamera (`ROOMCAM`) Formeln mit Raumbreite `w` und -tiefe `d` enthalten, z. B. `"-w/2+4"`. Quellen: `public/assets/img/QUELLE.md`, `public/assets/tex/QUELLE.md`.

### Neu in Version 2.6.0 – Echte Küche, 35 neue 3D-Gegenstände, Himmel in 4K

- **Echte Einbauküche:** Die Küchenzeile war ein grauer Kasten mit einer Platte darauf. Jetzt ist sie aus 60-cm-Schränken gebaut: Sockel, Korpus, Türen und Schubladen mit Fugen und Edelstahlgriffen, ein Backofen mit Glastür und Drehknöpfen, ein Glaskeramik-Kochfeld mit vier Kochzonen, eine eingelassene Spüle mit Becken, Ablauf und Einhebel-Armatur, Hängeschränke mit Lichtleiste und Dunstabzug, dahinter weiße Metro-Fliesen im Halbverband. In großen Wohnungen dunkle Fronten mit Holz-Arbeitsplatte. Daneben steht ein Kühlschrank mit Gefrierfach, Griffleisten und Anzeige. Unter einem Fenster entfällt der Hängeschrank, die Fensterbank verschwindet und die Vorhänge enden über der Arbeitsplatte. Auch das renovierte Eigenheim bekommt diese Küche (der Heizkörper, der vorher in der Spüle stand, hängt jetzt unter dem linken Fenster).
- **Auf der Küche:** ein Wasserkocher auf der Arbeitsplatte, eine Mikrowelle auf dem Kühlschrank, der Kochtopf steht auf dem Kochfeld.
- **14 neue Gegenstände draußen** (Poly Haven, CC0): Kanaldeckel in den Fahrspuren (nicht an Kreuzungen), zwei kleine Hof-Baustellen mit Zementsäcken, Stromerzeuger, Baustrahler, Werkzeugkiste und Kanistern, ein Werkzeugwagen und Kanister an der Werkstatt des Autohauses, Katzen aus Beton und Holzeimer in den Gärten, ein Pflanzkübel mit junger Tanne auf den kleinen Plätzen, im Park eine Feuerstelle mit Baumstamm als Bank, Findlinge und Grasbüschel am Fuß der Bäume.
- **21 neue Gegenstände drinnen:** im Gasthaus echte runde Holztische mit Stühlen und Windlicht sowie ein Krug auf der Theke, im Rathaus eine Kaminuhr auf dem Pult und ein Gemälde im Goldrahmen (auch im Amtssitz), in großen Wohnungen ein Spiegel mit Goldrahmen, neben dem Sofa ein hoher Beistelltisch mit Vase und eine Ukulele, in WG und Elternhaus ein Stilsofa mit rundem Couchtisch, auf Bürotischen Thermoskannen, bei der Zeitung eine Videokamera, in der Praxis ein Mikroskop, im Kiosk ein Postkartenständer, im Getränkemarkt ein Stahlregal als Lager, im Supermarkt Weidenkörbe mit Obst, in Chemie und Physik ein Versuchskasten und in Biologie Mikroskope auf den vorderen Schulbänken.
- **Ultra-Paket „Echte Himmel 4K“:** dieselben 59 echten Himmel wie im 2K-Paket, aber in 4096 × 1092 Pixeln (631 MB statt 154 MB). Es ersetzt beim Einlesen das 2K-Paket. Geräte, deren Grafikchip so große Bilder nicht kann, bleiben beim eingebauten Himmel statt abzustürzen.
- Geprüft und aussortiert: Einige Vorlagen sahen im Spiel schlecht aus (Weidenkorb nur als Drahtgitter, Leinwand mit kaputtem Bild, quer liegende Käfiglampe, Thron statt Stuhl) oder waren für Handys viel zu schwer (große Tanne mit 7 Millionen Dreiecken). Sie sind nicht im Spiel. Das Stahlregal war in der Vorlage zehnmal zu groß gespeichert und wird beim Bauen auf Meter umgerechnet (`scale` in `tools/models/props-list.js`).
- **Fehler behoben – junge Tannen ohne Nadeln:** Die jungen Tannen im Park (seit 2.5) und neu im Pflanzkübel hatten nur kahle Zweige. Grund: Bei dieser Vorlage sind die Nadeln echte Geometrie (rund 150 000 Dreiecke), und beim Verkleinern auf 6 000 Dreiecke fielen fast alle Nadeln weg. Jetzt bekommt die Tanne 36 000 Dreiecke (Ultra 72 000) und hat wieder grüne Nadeln. Im Pflanzkübel steht sie etwas größer (rund 1 m), damit sie über den Rand schaut.
- **Getränkemarkt:** Auf dem Stahlregal im Lager stehen Leergut-Kisten (die Bodenhöhen sind aus dem Modell gemessen). In großen Wohnungen hängt der Spiegel etwas größer.
- `tools/shots.mjs` kennt `RENO=1` (fertig renoviertes Eigenheim) und `PATCH=<js>` (Spielstand vor den Fotos ändern, z. B. Alter und Schultag).

### Neu in Version 2.5.0 – 39 weitere echte 3D-Gegenstände

Alle neuen Modelle stammen von Poly Haven (CC0, frei nutzbar, Herkunft in `public/assets/models/QUELLE.md`). Sie wurden vereinfacht, auf den Boden gestellt und in die beiden Gegenstands-Dateien gepackt. Ohne Modelle (Stufe „Niedrig“ oder Einzeldatei) bleibt alles wie vorher.

- **Marktplatz:** ein Kaffeewagen mit Siebträgermaschine am Rand und vier große Platzbänke aus Holz und Metall. Auf den kleinen Plätzen stehen ebenfalls Platzbänke.
- **Park:** umgestürzte Baumstämme unter den Bäumen, Brennnesseln am Fuß der Parkbäume, junge Tannen am Parkrand und in Hinterhöfen, ein Fußball auf der Wiese. In manchen Pflanzkästen wächst jetzt Immergrün.
- **Vor den Läden:** gestapelte Getränkekisten und eine Sackkarre vor dem Getränkemarkt, zwei Weinfässer als Stehtische vor dem Gasthaus, Gasflaschen und Benzinkanister am Autohaus, Erdsäcke und Bälle in Rasenhöfen.
- **Wohnung:** ein echter Nachttisch mit Wecker und Bilderrahmen, auf der Küchenzeile ein Schneidebrett mit Zwiebel, eine Holzschüssel mit Äpfeln und ein Kochtopf, auf dem Fernsehtisch eine Spielkonsole mit Controller.
- **Kiosk:** Torte, Croissants, Brötchen und ein Kuchen auf dem Tresen.
- **Supermarkt:** ein zweiter Obst- und Gemüsetisch mit Avocados, Kiwis, Granatäpfeln, Zwiebeln und Süßkartoffeln in Holzkisten.
- **Büros:** auf den Schreibtischen in Rathaus, Jobcenter, Sparkasse, Arztpraxis, Partei, Zeitung und Ministerien liegen jetzt Stiftebecher, Notizblöcke, Klemmbretter und Tacker. Bei der Zeitung liegt eine Kamera, im Parteibüro ein Megafon, in der Praxis ein Klemmbrett am Empfang, im Gasthaus steht ein Radio auf der Theke, im Rathaus und im Kabinettssaal eine Keramikvase.
- **Ultra-Paket „Gegenstände“** enthält auch die neuen Modelle in Originalgröße (2K-Texturen).

### Neu in Version 2.4.1 – Läden, Büros, Bus und Hund

- **Echte Läden hinter den Schaufenstern:** Die Läden in den Häuserzeilen (Bäckerei, Spätkauf, Mode, Reisebüro …) zeigten hinter der Scheibe dasselbe kleine Zimmer-Bild wie die Wohnungen. Auf 3 m breiten Schaufenstern war das nachts eine flache, hellblaue Lichtfläche. Jetzt hat jede Ladenart ein eigenes Inneres in Zentralperspektive: Theke mit Gebäck und Hängelampen, Regale mit Waren und Kasse, Kleiderstangen mit Spiegel und Puppe, Büro mit Plakaten und Schreibtischen. Läden sind auch tagsüber gedämpft beleuchtet.
- **Büros statt weißer Flächen in den Glasbauten:** Bei Jobcenter, Zeitung, Autohaus und den anderen Glasbauten lag ein einziges Zimmer-Bild über dem ganzen, bis zu 8 m breiten Glasband. Nachts wurde daraus eine weiße Wand. Jetzt ist jedes Feld zwischen den Pfosten ein eigenes Büro (Großraumbüro, Besprechungsraum, Büro mit Plakaten), gut die Hälfte davon erleuchtet.
- **Feinere Zimmer hinter Wohnungsfenstern:** Vier Zimmerarten (Wohnzimmer, Küche, Fernsehzimmer, Arbeitszimmer) mit Deckenlampe, Bild, Möbeln und Vorhängen mit Falten, 128 statt 64 Pixel je Zimmer.
- **Linienbus mit Fahrgästen:** Die Seitenscheiben des Busses waren tagsüber schwarz und nachts cremefarben. Jetzt sieht man durch das getönte Glas Deckenlicht, gelbe Haltestangen, Haltegriffe, Kopfstützen und sitzende sowie stehende Fahrgäste, nachts beleuchtet.
- **Kein Gras mehr durch Eingangsstufen:** Vor dem Kiosk im Park wuchsen Grashalme durch die Stufen, weil das Gras nur 0,7 m Abstand zur Wand hielt. Vor jeder Eingangstür bleibt jetzt ein Streifen frei.
- **Hund aus runden Formen:** Der Hund, der als Haustier hinter der Figur herläuft, war aus Kästen gebaut. Jetzt hat er einen runden Rumpf mit Brustkorb und Keulen, einen schrägen Hals mit Halsband, einen Kopf mit Schnauze, Unterkiefer, Nase und Schlappohren, Beine mit Ober- und Unterschenkel und Pfoten sowie einen gebogenen Schwanz. Brust, Pfoten und Kinn sind heller. `DOG=1` in `tools/shots.mjs` setzt einen Hund für Fotos (Ansicht mit `dogCam`).

### Neu in Version 2.4.0 – Echte 3D-Gegenstände in Stadt und Räumen

- **Zwei neue Modell-Pakete mit 80 echten 3D-Modellen** (Poly Haven, CC0): draußen 29, drinnen 51. Die meisten stehen schon in Stadt und Räumen, einige sind für spätere Räume vorbereitet. Jedes Modell wurde vereinfacht und auf den Boden gestellt. „Ultra“ lädt eine feinere Fassung mit doppelt so vielen Dreiecken und größeren Bildern, „Niedrig“ lädt keine Modelle und bleibt schnell.
- **Stadt:** echte Hydranten, Strom- und Verteilerkästen an den Kreuzungen, Pflanzkästen mit Farn oder Blumen neben den Ladentüren, Café-Tische vor Kneipe, Kiosk und Bäckerei, Betonsperren und Kameras vor dem Regierungsviertel, Picknicktische, Felsen und Wiesenblumen im Park, ein Rettungsring am Steg. In den Hinterhöfen Mülltonnen, Säcke, Kisten, Kartons, Reifen, Klimageräte an der Wand, ein abgedecktes Auto, Gartenstühle und Gartenzwerge. Die Ufersteine am See sind jetzt echte Felsen.
- **Innenräume:** echte Stühle, Schreibtische aus Stahlblech, Schulbänke mit Schalenstühlen in der Volkshochschule, Ledersofas mit Couchtisch, Schachbrett und Teekanne, Zimmerpflanzen im Tontopf, Schreibtischlampen und Ordner, Wanduhren, Bücherregale mit Büchern, Marmorbüsten im Amt, Kronleuchter im Amtszimmer und Kabinettssaal, eine Standuhr im Rathaus, Barhocker, Hängelampen, Weinflaschen und eine Dartscheibe in der Kneipe, Sessel neben dem Sofa, Deckenventilatoren im Jobcenter und in der Praxis, Vasen auf den Empfangstresen, echtes Obst (Äpfel, Zitronen, Limetten, Bananen) an der Tafel im Supermarkt.
- **Hals ohne Zackenkante:** Wenn das Gesicht einer Figur von einem anderen Menschen-Modell stammt als der Körper, lief am Hals eine helle Zackenlinie entlang der Dreiecke. Jetzt wird das Gesicht unten am Hals weich ausgeblendet, und der Hals des Körpers scheint gleichmäßig durch. Damit die Ecken-Schatten (Umgebungsverdeckung) nicht durch das Gesicht hindurch auf die Haare dahinter schauen, zählt das Gesicht dabei weiter als fest.
- Gegenstände sind kleine Hindernisse: Man läuft drumherum, Türen und Wege bleiben frei. Ein neuer Test (`tools/props-test.mjs`) prüft das in allen drei Stufen.
- **Selfie mit dem Rücken zur Wand:** Stand man mit dem Rücken nah an einer Hauswand, blendet das Spiel die Figur aus, weil die Kamera dann am Kopf hängt. Wechselte man danach ins Selfie (oder lief der Prolog-Flug), blieb die Figur unsichtbar – auf dem Selfie war niemand. Jetzt erscheint sie in diesen Kameras wieder. `tools/world-test.mjs` prüft das.
- **Saubere Schatten unter Fensterbänken:** Unter Fensterbänken, Gesimsen und Balkonen lagen statt eines Schattens schräge helle Streifen (auf „Mittel“ und am Handy auf „Hoch“ ein Rautenmuster), bei tiefer Sonne fehlte der Schatten dort ganz. Zwei Ursachen: Der Tiefen-Versatz der Sonnenschatten war mit etwa 19 cm zu groß für so flache Bauteile (jetzt etwa 6 cm, gegen Flecken auf Wänden reicht der Versatz entlang der Fläche), und „Mittel“ nutzte einen anderen Schattenfilter mit gedrehtem Abtastmuster. Jetzt haben alle Stufen mit Schatten den weichen Filter, der gleich viel rechnet. Geprüft morgens, mittags und abends auf „Mittel“ und „Ultra“, auch mit Blick über ganze Straßen (keine neuen Flecken).
- **Laternen auch in der zweiten Runde:** Wer ohne Neustart eine neue Runde begann (Pause → Titelbild → Neues Spiel, oder „Neues Leben“), bekam ab „Mittel“ einen Shader-Fehler, und die Laternenmasten fehlten. Das Laternen-Modell bleibt zwischen den Runden im Speicher, und jede neue Stadt hängte ihm das weiche Ausblenden vor der Kamera noch einmal an. Jetzt geschieht das nur einmal. `tools/props-test.mjs` spielt dafür eine zweite Runde und prüft die Konsole.
- **Passanten laufen um Hindernisse herum:** Die Fußgänger der Stadt gingen bisher auf geraden Linien über den Gehweg und wichen nur Autos aus – durch Mülleimer, Hydranten, Pflanzkästen, Baumstämme und Laternen liefen sie hindurch und blieben manchmal darin stehen. Jetzt schauen sie einen halben Meter voraus und weichen seitlich aus (immer zur selben Seite, damit niemand hin und her pendelt); ihre Ziele liegen nicht mehr in einem Hindernis. Außerdem weichen sie einander und der Spielfigur aus – vorher liefen Gruppen ineinander (Körper steckten ineinander). Der neue Test `tools/walker-test.mjs` rechnet 2 Minuten Gehen nach: vorher stand in 0,6 % der Stichproben jemand mitten in einem Hindernis, jetzt in keiner; zwei Passanten kamen sich vorher 1099-mal näher als 0,4 m, jetzt 5-mal; niemand bleibt hängen.
- **Erstes echtes Ultra-Paket „Menschen in Originalgröße“** (`Praesidenten-Simulator-Ultra-Menschen.prsultra`, 366 MB): die Originalbilder aller 115 Menschen aus Microsoft Rocketbox (MIT) mit 2048 Pixeln – Haut, Gesicht, Kleidung, dazu Oberflächenrelief und eine eigene Glanzkarte (matte Haut, glänzende Augen). Im Spiel sind die Bilder sonst auf 512 bzw. 1024 Pixel verkleinert. Mit dem Paket bekommen die Figuren in Kameranähe die Originalbilder (am Handy höchstens 1024, am PC 2048 Pixel), wer weggeht, wieder die kleinen – so bleibt der Grafikspeicher klein.
  - **Einlesen:** Einstellungen → Grafikqualität „Ultra“ → „Ultra-Paket einlesen“ → Datei auswählen. Das Spiel kopiert sie in seinen eigenen Speicher (danach kann die heruntergeladene Datei gelöscht werden). Entfernen geht an derselben Stelle.
  - **Bauen:** `PEOPLE_TOOLS=<Ordner mit fbx2gltf und @gltf-transform/cli> python3 -I tools/people/convert_people.py <Rocketbox-Teilklon> <Download-Ordner> <Ausgabe> ultra=<paket>/people nurultra`, danach `node tools/ultra/pack.mjs menschen "Menschen in Originalgröße" <paket> <datei.prsultra> 2.4.0`. Test: `node tools/ultra-test.mjs <datei.prsultra> [fotoordner]`.
- **Zweites Ultra-Paket „Gegenstände in Originalgröße“** (`Praesidenten-Simulator-Ultra-Gegenstaende.prsultra`, seit 2.6 156 MB): die Bilder der 154 Gegenstände in Stadt und Räumen (Poly Haven, CC0) aus den 2k-Vorlagen – Farbe und Relief bis 2048 Pixel (kleine Gegenstände bis 1024), Rauheit/Metall bis 1024 Pixel, 208 Materialien, 622 Bilder. Ohne Paket haben die Gegenstände höchstens 1024 Pixel. Mit dem Paket bekommen Gegenstände bis 14 m vor der Kamera die großen Bilder (Handy höchstens 1024, PC 2048 Pixel, höchstens 4 bzw. 10 Gegenstände gleichzeitig), entfernte wieder die kleinen.
  - **Einlesen** wie beim Menschen-Paket; beide Pakete können gleichzeitig eingelesen sein.
  - **Bauen:** `PH_SRC=<Ordner mit den 2k-glTF-Vorlagen> PAKET_OUT=<paket> node tools/models/make_props.mjs paket` (braucht wie der normale Bau `meshoptimizer`, z. B. über `MESHOPT_DIR`), danach `node tools/ultra/pack.mjs gegenstaende "Gegenstände in Originalgröße" <paket> <datei.prsultra> 2.4.0`. Test: `node tools/ultra-test.mjs <datei.prsultra> [fotoordner]` (prüft Tausch in der Nähe, Zurücktausch, weit entfernte Gegenstände, Entfernen).
- **Drittes Ultra-Paket „Echte Himmel“** (`Praesidenten-Simulator-Ultra-Himmel.prsultra`, 154 MB): 59 echte Himmel aus Poly Haven (CC0) als HDR-Bilder mit 2048 Pixeln Breite – 27 Tageshimmel (davon 7 bedeckt), 28 Abendhimmel (davon 7 trüb) und 4 Nachthimmel mit Mond und Sternen. Ohne Paket gibt es nur einen Tag- und einen Abendhimmel als JPG. Mit dem Paket bekommt jeder Spieltag einen anderen Himmel: Jeder Platz (Tag, Abend, Nacht) geht eine fest gemischte Liste der Reihe nach durch, ein Himmel kommt erst wieder, wenn alle anderen dran waren. An Regen-, Gewitter-, Nebel- und Schneetagen nimmt das Spiel einen bedeckten Tag- und einen trüben Abendhimmel (kein klarer Sonnenuntergang im Regen).
  - Die HDR-Dateien sind verlustfrei gepackt (Radiance-RLE, etwa ein Drittel kleiner als ungepackt, gleiche Bildpunkte).
  - **Fehler behoben:** Ein Himmel-Paket, das während des Spiels eingelesen wurde, wirkte erst nach einem Neustart (die Himmelsliste blieb im Speicher). Jetzt liest das Spiel die Liste nach jedem Einlesen oder Entfernen neu.
  - **Bauen:** die 59 `*_puresky`-HDRs in 2k aus Poly Haven laden, dann `python3 -I tools/sky/make_ultra_skies.py <hdr-ordner> <paket>` und `node tools/ultra/pack.mjs himmel "Echte Himmel" <paket> <datei.prsultra> 2.4.0`. Test: `node tools/ultra-test.mjs <datei.prsultra> [fotoordner]` (prüft Tag-, Abend- und Nachthimmel, volle Größe, 6 verschiedene Himmel in 6 Tagen, trüben Himmel am Regentag, Entfernen; macht Fotos mittags, abends und nachts).
- **Viertes Ultra-Paket „Schärfere Oberflächen“** (`Praesidenten-Simulator-Ultra-Oberflaechen.prsultra`, 80 MB): die neun Fotos für Straßen, Gehwege, Putz, Stein, Dächer und die vier Fassaden (Backstein, Klinker, Sandstein, Beton) in 2048 Pixeln statt 512 (Handy) bzw. 1024 (Computer). Dieselben Poly-Haven-Vorlagen (CC0), nur in 2k, mit demselben Farbabgleich wie bisher.
  - **Gepackt für die Grafikkarte:** Die Bilder liegen als KTX2 (UASTC) im Paket. Das Spiel setzt sie auf dem Gerät in das gepackte Format der Grafikkarte um (ASTC am Handy, BC7 am Computer, sonst ETC2). So brauchen alle 27 Karten zusammen etwa 115 MB Grafikspeicher – als JPG in gleicher Größe wären es etwa 450 MB, das schaffen viele Handys nicht. Kann eine Grafikkarte keines dieser Formate, bleiben einfach die normalen Fotos. Der Umsetzer (`assets/basis/`, Basis Universal, Apache-Lizenz 2.0) liegt im Spiel.
  - **Wo man es sieht:** vor allem am Handy (dort waren es bisher 512er Bilder) und aus der Nähe, wenn man direkt vor einer Wand oder auf den Gehweg schaut. Aus mehreren Metern am Computer ist der Unterschied klein.
  - **Bauen:** die 27 Vorlagen (`<name>_diff/nor_gl/arm_2k.jpg`) aus Poly Haven laden, dann `python3 -I tools/tex/make_ultra_tex.py <vorlagen> <paket> <ktx-programm>` (KTX-Software 4.3, `ktx create`) und `node tools/ultra/pack.mjs oberflaechen "Schärfere Oberflächen" <paket> <datei.prsultra> 2.4.0`. Test: `node tools/ultra-test.mjs <datei.prsultra> [fotoordner]` (prüft, dass alle Wände und Böden die gepackten 2048er-Bilder tragen und kein altes Foto übrig ist; macht Fotos von Wänden und Boden ohne und mit Paket).
  - **Fehler behoben:** Die Oberflächenfotos wurden nur einmal je App-Start geladen. Wer danach die Grafikstufe wechselte (sogar auf „Niedrig“) oder ein Paket einlas, behielt bis zum Neustart die Bilder der ersten Runde. Jetzt lädt das Spiel sie neu, wenn sich Stufe oder Paket geändert haben.
- **Fünftes Ultra-Paket „Echte Himmel 4K“** (`Praesidenten-Simulator-Ultra-Himmel-4K.prsultra`, 631 MB, seit 2.6): dieselben 59 Himmel in 4096 × 1092 Pixeln. Es trägt denselben Namen wie das 2K-Paket („himmel“) und ersetzt es beim Einlesen. Bevor das Spiel ein Himmelsbild lädt, fragt es den Grafikchip nach der größten erlaubten Bildbreite (`setSkyMaxTexture` in `sky.js`); ist das Bild breiter, bleibt der bisherige Himmel.
  - **Bauen:** die 59 `*_puresky`-HDRs in 4k aus Poly Haven laden, dann `python3 -I tools/sky/make_ultra_skies.py <hdr-ordner> <paket> [prozesse]` (Tag/Abend/Nacht und „trüb“ werden an einer 2K-Verkleinerung gemessen, damit die Einteilung genau wie beim 2K-Paket ist) und `node tools/ultra/pack.mjs himmel "Echte Himmel 4K" <paket> <datei.prsultra> 2.6.0`. Test wie beim 2K-Paket.
  - **In zwei Teilen (seit 2.7):** `node tools/ultra/split_sky.mjs <4K-paket.prsultra> <ordner1> <ordner2>`, dann `node tools/ultra/pack.mjs himmel "Echte Himmel 4K (Teil 1 von 2)" <ordner1> …-Teil1.prsultra 2.7.0` und `node tools/ultra/pack.mjs himmel-teil2 "Echte Himmel 4K (Teil 2 von 2)" <ordner2> …-Teil2.prsultra 2.7.0`. Teil 1 bringt `sky/skies.json`, Teil 2 `sky/skies-2.json` und seine Bilder in `sky/t2/`; `ultraSkyList()` in `sky.js` liest alle `sky/skies*.json` und nimmt jeden Himmel einmal (Teil 2 vor dem 2K-Paket). Test: `node tools/ultra-test.mjs <Teil1> <Teil2>`.
  - Alle Pakete können gleichzeitig eingelesen sein: mit dem 2K-Himmel zusammen etwa 760 MB, mit dem 4K-Himmel etwa 1,2 GB.

### Neu in Version 2.3.0 – Tankstelle, Taxi, Tuning und Hauptaufträge

**Rund ums Auto (2.3)**
- **Tankstelle „Kessel-Tank“** an der Oststraße (im Stadtplan und in der Schnellreise): Tankdach mit Licht, vier Zapfsäulen, zwei Schnellladesäulen für E-Autos mit Solardach, Preistafel, Shop mit Café (24 h), Luft- und Staubsaugersäule und eine Portal-Waschanlage. Alle Namen sind erfunden.
- **Tank und Akku:** Jedes eigene Auto hat jetzt einen Tank (oder Akku) mit echter Reichweite. Beim Fahren sinkt er, die Anzeige steht in der Garage und im Tankfenster. Ist er leer, rollt das Auto aus – dann hilft der **Pannendienst** (79 €, Knopf „Panne“). Sprit und Strom zahlst du an der Säule (Super E10 1,79 €/l, Strom 0,49 €/kWh, mit dem Klimaschutz-Programm 20 % billiger), nicht mehr pauschal am Tagesende.
- **Tanken und Laden:** Neben einer Zapfsäule (Benziner) oder auf einem grünen Ladeplatz (E-Auto) anhalten → Knopf „Tanken“ bzw. „Laden“ → volltanken oder für 20 €.
- **Waschanlage:** Autos werden mit jedem Kilometer schmutziger (bei Regen schneller) – man sieht es am Lack. In der Waschhalle unter dem Portal halten → „Waschen“: Basis 8 € oder Premium 15 € mit Wachs (7 Tage Glanz). Die Bürsten fahren dabei sichtbar über das Auto.
- **Blitzer:** Drei feste Blitzer (Ost-, West- und Hauptstraße) mit Tempo-50-Schild. Wer zu schnell ist, wird geblitzt (weißer Blitz): Bußgeld nach Katalog per Post, ab 21 km/h zu schnell Punkte, ab 31 km/h zusätzlich 7 Tage Fahrverbot, bei 8 Punkten ist der Führerschein weg.
- **Taxi „KesselRide“** (Garage-App, ab 21 Jahren mit Führerschein und eigenem Auto): Fahrt annehmen, das Navi führt zum Fahrgast, dann ans Ziel. Schnell und sicher fahren gibt 5 Sterne und Trinkgeld; Unfälle und Blitzer kosten Sterne.
- **Werkstatt & Tuning** im Autohaus: Folierung in zehn Farben, Sportfelgen (Silber, Schwarz, Gold, Chrom), Tieferlegung (mehr Kurvenhalt), Leistungssteigerung (mehr Kraft und Spitze), Sportauspuff (kräftigerer Klang) und getönte Scheiben – alles sieht man am 3D-Auto.

**Hauptaufträge (2.2)**
- **20 Hauptaufträge in 10 Kapiteln** – zwei pro Rang, von „Ein Neuanfang“ (Tafel und Kiosk) bis „Ansprache an die Nation“. Jeder Auftrag hat mehrere Schritte: an einen Ort gehen oder fahren, mit einer Person sprechen und eine Antwort wählen (mit Folgen für Ansehen, Netzwerk, Karma …).
- Am Ziel erscheint der Knopf „Gespräch“. Im Auto zählt die Ankunft an der Wegmarke. Wer schnell ist, bekommt einen Bonus.

**Grafik (2.1)**
- **Echte Spiegelungen auf Ultra:** Im Lack, in den Felgen und in den getönten Scheiben des eigenen Autos spiegeln sich Himmel, Häuser, Bäume und Laternen live.
- **Autohaus:** Der graue Rauschfleck im Schaufenster ist weg; die Ausstellungswagen haben einen weichen Bodenschatten.

### Neu in Version 2.0.0 – Richtig Auto fahren

- **Neue Autos:** Alle Autos haben glatte, echte Karosserien mit Scheinwerfern, Rückleuchten, Türgriffen, Spiegeln, Felgen, Bremsen, Kennzeichen und einem eigenen Logo. Neu im Autohaus: **Nordstern Linea** (edler Kompaktwagen) und **Volta Pfeil E** (Elektro-Limousine mit Glasdach und Lichtband). Alle Namen und Logos sind erfunden – echte Marken dürfen ohne Erlaubnis der Hersteller nicht ins Spiel.
- **Fahrersitz-Ansicht:** Mit dem Kamera-Knopf (oder Taste C) sitzt du im Auto: Armaturenbrett, Tacho mit Drehzahl, Navi-Bildschirm mit Karte, Lenkrad mit Händen, Pedale, Wählhebel, Sitze, Rückspiegel und Sonnenblenden. Durch Ziehen schaust du dich um. Dazu gibt es die Ansicht von der Motorhaube.
- **Echtes Fahrgefühl:** Motor mit Drehzahl, 6-Gang-Automatik, Bremsen, Handbremse (Drift), kleinerer Lenkeinschlag bei Tempo, die Karosserie neigt sich in Kurven und beim Bremsen. Elektroautos haben keine Gänge und surren leise.
- **Im Auto bedienen:** Motor starten, Wählhebel P/R/N/D, Licht und Fernlicht, Blinker links und rechts (mit Klick-Ton), Warnblinker, Scheibenwischer, Radio mit drei Sendern, Gurt (mit Warnton), Hupe. Am Handy: Gas- und Bremspedal rechts, links lenken. Am PC: W/S/A/D, Leertaste = Handbremse, C, L, Komma/Punkt, X, V, B, G, Z (Motor), H, 1–4.
- **Fahrschule:** Losfahren ohne Gurt zählt als Fehler. Die Fahrlehrer-Box steht über der neuen Bedienleiste.
- **Grafikstufe „Ultra“ für starke Geräte:** volle Auflösung, große weiche Schatten, Licht in Ecken und Fugen (auch am Handy), schärfere Böden, mehr Verkehr, Bäume, Menschen und Laternenlichter. Sie braucht keine Zusatzpakete mehr.

### Neu in Version 1.9.1 – Dichte Stadt mit Tiefe

- **Dichte Stadt:** 46 neue Wohn- und Geschäftshäuser an den Straßen (Altbau, Backstein, Nachkrieg, Geschäftshaus) mit Satteldächern, Gauben, Schornsteinen, Läden, Schildern und Markisen. Sie stehen auch auf der Minikarte, und man läuft nicht durch sie hindurch.
- **Echte Fassaden:** Fotos von Backstein, Klinker, Sandstein und Beton (Poly Haven, CC0). Die Spielgebäude haben gedeckte Farben statt Pastell.
- **Mehr Tiefe:** kräftigere Schatten, dunklere Schattenseiten, tiefe Fensterlaibungen und verwitterte Wände. Rathaus, Präsidialamt, Parteihaus, Schule, Ärztehaus und Sparkasse haben Walmdächer mit Ziegeln, Dachfenstern (nachts teils erleuchtet) und Schornsteinen.
- **Höfe statt Rasenflächen:** Vorplätze, Wege, Pflaster, Randsteine, Hecken und Zäune am Gehweg und ein Hof-Parkplatz mit parkenden Autos. Der Rasen ist weniger knallig.
- **Stadtrand statt Insel-Kante:** Vorstadt mit Häusern, Scheunen, Landstraßen, Feldern, Wald und Hügeln. Der Verkehr fährt aus der Stadt hinaus und wieder herein. In der Ferne liegt leichter Dunst, und der Horizont geht weich in den Himmel über.
- **Menschen:** 115 echte Figuren mit 70 Bewegungen, das Handy wird vor der Brust gehalten, neue Porträts.
- **Leichter für das Handy:** Die Bäume am Stadtrand sind einfacher gebaut, und was hinter der Kamera liegt, wird nicht gezeichnet.
- **Fehler behoben – schwarzer Himmel:** Auf „Niedrig“ (und immer, wenn das Himmelsfoto nicht geladen war) war der Himmel tagsüber schwarz. Jetzt erscheint dort wieder der gemalte blaue Himmel mit Wolken. Der 3D-Test prüft das.
- **Ultra-Pakete:** Das Einlesen erscheint in den Einstellungen, sobald „Ultra“ gewählt ist (seit 2.4.0 gibt es vier Pakete: Menschen, Gegenstände, Himmel und schärfere Oberflächen, siehe oben).

### Neu in Version 1.9.0 – Echte Menschen und echte Stadt

- **Echte Menschen:** Passanten, Kollegen, Familie und die eigene Figur sind jetzt 3D-Scans von echten Menschen mit Bewegungsaufnahmen (gehen, sitzen, winken, tragen …). Quelle: Microsoft Rocketbox, MIT-Lizenz.
- **Gesicht wählen:** Bei „Neues Leben“ gibt es 8 Gesichter pro Geschlecht als Bildkarten. Die Vorschau zeigt die echte Figur auf einem Marmorpodest. Das Gesicht bleibt das ganze Leben. Die Kleidung wechselt mit dem Rang (vom Kapuzenpulli bis zur Präsidentenschärpe). Als Kind spielt man mit einem Kinderkörper im passenden Hautton.
- **Echter Himmel und Licht:** Der Himmel ist ein Foto (tagsüber und in der Dämmerung) und dreht sich passend zur Sonne. Das Licht ist natürlicher, die Schatten sind länger und klarer.
- **Echte Oberflächen:** Straßen, Gehwege, Hauswände, Mauern und Dächer haben Fotostrukturen.
- **Echte Bäume, Laternen und Bänke:** Eiche, Esche, Espe und Kiefer, gusseiserne Laternen und Parkbänke.
- **Selfie-Modus:** Die Ort-Leiste verschwindet beim Fotografieren und liegt nicht mehr unter dem Auslöser.
- **Für schwache Handys:** Auf „Niedrig“ lädt das Spiel weniger echte Menschen mit kleineren Bildern; Himmel, Straßen, Wände, Bäume und Laternen bleiben die gemalten und gebauten. Auf dem Handy sind alle Bilder höchstens 512 Pixel groß (auch auf „Hoch“). Dauert das Laden länger als 15 Sekunden, startet das Spiel trotzdem. Stürzt die 3D-Grafik zweimal ab, schaltet das Spiel selbst auf „Niedrig“. Die Einzeldatei (`praesidenten-simulator.html`) nutzt die gebauten Figuren.
- **Freie Inhalte:** Alle neuen Modelle, Fotos und Bewegungen sind frei nutzbar (MIT oder CC0). Die Quellen stehen in `public/assets/*/QUELLE.md` und `public/assets/people/ROCKETBOX-LICENSE.md` sowie im Spiel unter Info & Credits.

### Neu in Version 1.8.7 – Geschützte Admin-Seite und Zuschauer-Modus

- **Admin-Seite statt Extra-App:** `admin.html` liegt neben dem Spiel (z. B. `https://deine-seite.netlify.app/admin.html`). Anmeldung nur mit Niyadims Admin-Konto (E-Mail + Passwort bei Supabase). Zu sehen: Online-Spieler mit Rang, Spielgeld, Ort und aktueller Tätigkeit, die letzten Aktionen, Warnungen, Sperren, Meldungen, Anti-Cheat-Verdacht und Testkonten. Verwarnen, Rauswerfen, Sperren (1 h bis dauerhaft) und Entsperren gehen mit zwei Tipps.
- **Zuschauer-Modus:** Ein Spieler-Konto kann als Testkonto markiert werden (z. B. Muse). Dann sieht der Admin live auf einer Stadtkarte, wo die Figur ist (mit Spur), in welchem Gebäude, was sie gerade macht und jede Aktion. Im Spiel steht dabei immer sichtbar „Testkonto · Admin sieht live zu“ (links unter der Spielerkarte).
- **Spieler-ID und Melden im Spiel:** Handy → Online zeigt die eigene Spieler-ID (zum Kopieren) und ein Formular „Melden“ für Spielfehler, Schummeln, Beleidigung oder Spam.
- **Sicherheit:** Server-Adminrechte gibt es nur noch für das eingetragene Admin-Konto – nie für anonyme Spieler. Das alte Admin-Passwort stand im Spielcode und war damit öffentlich; es öffnet jetzt nur noch offline die lokalen Werkzeuge. Alle Rechte prüft die Datenbank (Row Level Security), nicht die Seite.
- **Datenschutz:** Übertragen werden nur Spieldaten (Spielname, Rang, Spielgeld, Ort im Spiel, Spielzeit, Aktionen im Spiel). Keine Passwörter, E-Mail-Adressen von Spielern, IP-Adressen oder Gerätedaten. Koordinaten nur bei Testkonten – bei allen anderen löscht der Server sie. Grenzen gegen Missbrauch: 30 Aktionen pro Minute, 5 Meldungen pro Stunde, höchstens 200 gespeicherte Aktionen je Spieler; gesperrte Spieler können nichts mehr schreiben.
- **Einrichtung:** Schritt für Schritt in [`supabase/ADMIN-ANLEITUNG.md`](supabase/ADMIN-ANLEITUNG.md).

### Neu in Version 1.8.6 – Feste Arbeitszeiten, Sofort spielen, Spielstand als Datei

- **Echte Arbeitszeiten für alle 50 Berufe:** Jeder Job hat jetzt feste Tage und Uhrzeiten (z. B. Bankkaufmann/-frau Mo–Fr 8:30–17:00 Uhr, Kellner/in Mi–So 16–24 Uhr), sichtbar in der Jobbörse und im eigenen Job. Ein Arbeitstag dauert bis Feierabend statt nur einer Spielstunde. Wer zu früh kommt, wird vertröstet; wer zu spät kommt, verliert Leistung und Ansehen beim Chef; mehr als zwei Stunden zu spät heißt: heute nicht mehr. Die Tagesmissionen zeigen „Arbeit heute … Uhr“. Fehltage zählen nur noch an echten Arbeitstagen.
- **Markierter Arbeitsplatz:** An allen 13 Arbeitsorten gibt es gleich hinter dem Eingang „Dein Arbeitsplatz“ mit Arbeitszeit und „Arbeiten“-Knopf (beim Autohaus direkt am Gebäude). Vorher ging Arbeiten nur übers Handy oder beim zufälligen Ansprechen eines Kollegen.
- **Verspätung richtig gemessen:** Sie zählt jetzt ab Arbeitsbeginn, nicht erst ab dem Ende der letzten Aufgabe (vorher wurden aus 30 Minuten schnell 60, im schlimmsten Fall verfiel der ganze Tag).
- **Mit Job nicht mehr „arbeitslos“:** Titel im Handy zeigt den Beruf, und „Bürgergeld beantragen“ verschwindet als Ziel, solange man festen Lohn hat (ein laufender Antrag bleibt sichtbar).
- **Sofort spielen:** Ein Knopf auf dem Startbildschirm führt direkt zur Charaktererstellung – mit einer fertig ausgefüllten Figur (Ganz unten, 29 Jahre). Man kann sie anpassen oder gleich auf „Leben starten“ tippen; danach folgt ein kurzes Tutorial in fünf Schritten. „Neues Spiel (ab Geburt)“ bleibt wie bisher.
- **Spielstand sichern & laden:** Im Pausemenü, in den Einstellungen und auf dem Startbildschirm lässt sich der Spielstand als Datei herunterladen oder als Text-Code kopieren – und auf einem anderen Gerät wieder laden. Vor dem Laden zeigt eine Vorschau Name, Tag, Rang und Geld.
- **Link-Vorschau:** Beim Teilen des Spiel-Links erscheint ein Vorschaubild mit Titel und Beschreibung.

### Neu in Version 1.8.5 – Kamera bleibt vor der Wand

- **Rücken zur Hauswand:** Stand die Figur näher als 1,4 m mit dem Rücken an einer Wand, steckte die Kamera im Haus – man sah die Wand von innen und die Figur als dunklen Block mitten im Bild. Jetzt darf die Kamera bis 0,35 m an die Figur heran und bleibt immer vor der Wand; direkt am Kopf wird die Figur ausgeblendet (kurze Ich-Sicht) und erscheint wieder, sobald Platz ist. Im Auto und beim Admin-Geist ändert sich nichts.

### Neu in Version 1.8.4 – Breiteres Aktionsfeld am PC

- **Aktionsfeld am PC passt sich der Fensterbreite an:** Bisher war das Feld unten („Dein Zuhause · Notunterkunft …“) fest 380 px schmal – der Titel war abgeschnitten, der dritte Knopf rutschte in eine zweite Zeile. Jetzt wächst es mit dem Fenster bis 520 px (bei 1280 px Breite: Titel ganz lesbar, alle Knöpfe in einer Reihe, 40 px niedriger) und hält immer Abstand zu den Knöpfen unten rechts. Bei offenem Handy rückt es daneben und läuft nie darunter.

### Neu in Version 1.8.3 – Spielerinnen, saubere Texte und klare Sicht

- **Amtsbezeichnungen für Spielerinnen:** Wer eine Frau spielt, ist „Arbeitslose Bürgerin“, „Minijobberin“, „Stadträtin“, „Bürgermeisterin von Kesselbach“, „Ministerin für …“, „Bundeskanzlerin“ und „Präsidentin“ – im HUD, im Handy, in der Karriereleiter, in Briefen, Beförderungen, Dialogen und im Staat. Alte Spielstände ohne gespeichertes Geschlecht leiten es aus dem Vornamen ab.
- **Einzahl und Mehrzahl:** „1 Mahlzeit“ statt „1 Mahlzeiten“, „1 Jahr“, „1 Tag“, „1 Punkt fehlt“, „1 Termin“, „1 Schicht“ – an allen Stellen, an denen die Zahl 1 werden kann.
- **Karriereleiter im Handy repariert:** Im Querformat lagen alle zehn Stufen übereinander in einer Zeile (Namensgleichheit mit der Leiste im Amt). Jetzt eine eigene, saubere Liste – auf breiten Handys in zwei Spalten (1–5 links, 6–10 rechts), auf schmalen in einer.
- **Laternen vor der Linse lösen sich weich auf:** Laternen zwischen Kamera und Figur blenden mit einem feinen Raster aus, statt als dunkler Block im Bild zu stehen. Der Bereich wandert mit dem Kamera-Abstand – beim Hineinzoomen bleibt die Laterne neben der Figur sichtbar.

### Neu in Version 1.8.2 – Lebendigere Stadt und aufgeräumtes HUD

- **Gemischte Passanten:** Vorher sahen die ersten zehn Passanten fast gleich aus (alle weiblich, alle 23 Jahre, gleiche Frisur), weil die Zufallszahl aus der Figuren-ID schlecht gemischt wurde. Jetzt gibt es Frauen und Männer, Jugendliche, Erwachsene und Senioren mit unterschiedlichen Haaren, Hautfarben und Oberteilen.
- **Eine Person, eine Identität:** Name und Beruf im Panel über einer Figur und im Gespräch stammen jetzt aus derselben Quelle – kein „Kevin Hoffmann · Lehrerin“ mehr. Das Panel zeigt Beruf und Alter statt „Passant/in“; Berufe passen zum Geschlecht (Lehrer/Lehrerin, Koch/Köchin …).
- **Keine grauen Haare mit 29:** Graue Haare bekommen Zufallsfiguren erst ab 45 (ab 55 ergrauen sie zusätzlich langsam). Im Charakter-Editor kann man Grau weiterhin selbst wählen.
- **Familie zu Hause:** Partner/in hat zu Hause das gespeicherte Geschlecht und Alter, das Kind ist ein echtes Kind (Alter passend zu den Eltern) statt einer verkleinerten erwachsenen Figur.
- **HUD bei offenem Handy (Tablet/PC):** Uhrzeit-, Ort- und Knopfspalte lagen neben dem Handy übereinander und verdeckten die Stadt. Bei offenem Handy werden sie ausgeblendet (die Uhrzeit steht im Handy), die Missionskarte rückt in die freie Mitte bzw. entfällt bei schmalen Tablets.
- **Handy-Apps auf dem PC:** Bei 720 Pixeln Fensterhöhe lag die vierte App-Reihe (Mitspieler, News, Live, Rangliste) halb hinter der Datumsleiste. Etwas kleinere Symbole – alle vier Reihen passen. Unten blendet die Liste jetzt weich aus, damit man sieht, dass noch mehr folgt (vorher ein harter, abgeschnittener Streifen).
- **Kompaktes Passanten-Panel:** Name, Beruf/Alter und „Ansprechen“ stehen in einer Zeile; das Panel ist nur so breit wie nötig statt über die halbe Straße gezogen.
- **Keine Laterne vor der Linse:** Stand die Kamera direkt hinter einer Straßenlaterne, lief der Mast als dicker schwarzer Balken durchs Bild. Laternen näher als 3 m vor der Kamera oder genau auf der Sichtlinie zur Figur werden kurz ausgeblendet und erscheinen danach wieder.
- **Alte Spielstände:** Bekanntschaften aus älteren Versionen bekommen beim Laden die passende neue Identität; Sympathie, Flirt und Dates bleiben erhalten, eine feste Partnerschaft bleibt unverändert.

### Neu in Version 1.8.1 – Grafik- und Bedienungs-Politur

- **Meldungen am richtigen Platz:** Im Querformat lagen Meldungen („Erfolg freigeschaltet“, „Spielstand gespeichert“) mitten auf „Tag beenden“ und dem Gebäude-Panel, bei offenem Handy über Begrüßung und Missionskarte. Jetzt erscheinen sie in der Stadt links unter der Spielerkarte (kompakt, höchstens zwei gleichzeitig) und im Handy unten über der Datumsleiste.
- **Keine abgeschnittenen Knöpfe:** Die Knopfleiste im Gebäude-Panel passt bei vier Knöpfen ohne Wischen; bei mehr Knöpfen zeigt ein kleiner Pfeil, dass man seitlich wischen kann – statt „Jobs hie…“ halb ausgeblendet.
- **Fahrbahnmarkierungen bei Nacht:** Zebrastreifen und Mittellinien glühen nachts nicht mehr wie Leuchtröhren. Sie haben jetzt abgefahrene, körnige Farbe, und nachts leuchten nur noch echte Lichtquellen nach.
- **Neue Bundestagskuppel:** Statt einer flachen weißen Halbkugel eine Glaskuppel mit Stahlrippen und dem verspiegelten Trichter in der Mitte, der nachts warm leuchtet.
- **Scharfe Namensschilder:** Höher aufgelöst und mit voll deckendem Grund – auf „Hoch“ wirkten Schilder wie „Kasse“ über hellen Ladenböden vorher grau und blass. Die Stadt wartet beim Start kurz auf die Spielschrift, damit Schilder nicht in einer gequetschten Ersatzschrift gezeichnet werden.

### Neu in Version 1.8.0 – Altersgrenzen wie im echten Leben

- **Kein Bürgergeld für Kinder:** Einen eigenen Antrag gibt es erst ab 18 – vorher gehört man zur Bedarfsgemeinschaft der Eltern (§ 7 Abs. 3 SGB II). Das gilt im Formular, am Laptop, am Schalter 1 und in der Spiellogik selbst. Alte Spielstände, in denen ein Kind schon einen Antrag laufen hatte, werden beim Laden bereinigt (Brief vom Jobcenter).
- **Kinder haben keinen „Rang“:** Statt „Arbeitsloser Bürger“ steht dort „Kleinkind“, „Kita-Kind“, „Schüler/in“ oder „Jugendliche/r“. Die Karriere-App heißt für Kinder „Zukunft“ und zeigt Taschengeld, Wohnen bei den Eltern und eine Liste „Ab wann darf ich was?“.
- **Realistische Mindestalter:** Dating-App, VIP-Party, Kneipe, Spielhalle (Jugendschutzgesetz), Urlaub allein, Mietvertrag, Autokauf, Schrebergarten, Tafel und Gewerbe erst ab 18; Fitnessstudio, VHS-Kurse, Werbeverträge und Live-Streams ab 16; Psychotherapie selbst beantragen ab 15; Klipp ab 13; allein Bus fahren und Verabredungen ab 6; Ämter, Politik, Finanzen und Minijobs wie bisher ab 18.
- **Kein Geldärger für Kinder:** Kinder sind familienversichert und bekommen keine Rechnungen mehr (Krankenkasse, Handy, Rundfunk, Zahnarzt, Klinik-Zuzahlung), zahlen keine Lebenshaltungskosten und haben keinen Dispo – dafür sammelt sich das Taschengeld an. Zufallsereignisse sind kindgerecht (Erkältung, Fundstück, laute Nachbarn statt Steuerprüfung, Rubbellos oder „Freund braucht Geld für die Miete“). Offene Rechnungen eines Kindes in alten Spielständen zahlen die Eltern. Auch nach dem 18. bleibt man bis 23 (in Schule, Ausbildung oder Studium bis 25) über die Eltern krankenversichert.
- **Familie passend zum Alter:** Wer bei den Eltern wohnt, „verbringt Zeit mit den Eltern“ (vom Kuscheln als Baby bis zum Abendessen als Teenager), statt sie zu besuchen oder anzurufen. Kinder bekommen ein paar Euro Extra-Taschengeld statt Hunderter, gehen zur U-Untersuchung beim Kinderarzt und zahlen dort nichts.
- **Kinderzimmer statt Kostgeld:** Kinder zahlen kein Kostgeld; die Wohnen-App zeigt „Dein Kinderzimmer – Miete, Strom und Essen bezahlen deine Eltern“ statt „die Eltern fragen täglich nach Bewerbungen“. Muss ein Kind ins Krankenhaus, kommt der Entlassungsbrief der Kinderklinik an die Eltern – ohne Zuzahlung.
- **Gespräche passend zum Alter:** Babys winken, lächeln und brabbeln, statt mit Passanten über Politik zu diskutieren. Kinder fragen Politikerinnen und Politiker, was die eigentlich machen, wünschen sich mehr Spielplätze oder bitten um ein Autogramm – keine Stimmen-Deals. Gleichaltrige Kinder erzählen vom Spielplatz und der Schule statt von Miete und Steuern.
- **Schule statt Kita:** Mit 6 ist man eingeschult – die Kita gibt es nur bis 5.

### Neu in Version 1.7.9 – Echte Schule von Klasse 1 bis 13

- **Echte Aufgaben je Klasse:** Im Unterricht, bei Klassenarbeiten, Hausaufgaben und Prüfungen öffnet sich ein Aufgabenblatt (Heft, Tafel, Klassenarbeit). Mathe wird immer neu berechnet – von „2 + 3“ in Klasse 1 über das Einmaleins, Brüche, Prozente und Gleichungen bis zu Pythagoras, Funktionen und Ableitungen. Dazu Deutsch, Englisch, Sachunterricht, Biologie, Geschichte, Erdkunde, Physik, Chemie, Politik und (am Gymnasium) Französisch. Zahlenfeld mit Komma und Minus, sofortige Korrektur mit Lösungsweg.
- **Schultag in der Klasse:** Kinder gehen Montag bis Freitag zur Schule, setzen sich zu den Mitschülern, hören zu, lösen Aufgaben im Heft, rechnen an der Tafel vor und geben das Heft ab. Fach und Thema des Tages stehen an der Tafel, der Stundenplan im Handy (App „Schule“).
- **Noten und Zeugnis:** Mündliche Noten, Hausaufgaben und Klassenarbeiten (doppelt gewichtet) kommen ins Notenheft. Am Geburtstag gibt es das Jahreszeugnis mit Noten in Worten, Fehltagen, Verhalten und Versetzung – oder Sitzenbleiben (bei einer 6 oder zwei Fünfen). Oma gibt Geld für gute Noten.
- **Schulpflicht:** Wer an Schultagen nicht hingeht, bekommt Fehltage, Briefe der Schule und am Ende eine Meldung ans Schulamt. Bei gefährdeter Versetzung kommt ein „blauer Brief“.
- **Bildungsweg:** Einschulung mit 6 (mit Schultüte), nach Klasse 4 Schulempfehlung und eigene Wahl (Gymnasium, Realschule, Gesamtschule), Hauptschulabschluss nach Klasse 9, Prüfung zur Mittleren Reife in Klasse 10, gymnasiale Oberstufe und Abitur in Jahrgang 13. Zu Hause kann man für die nächste Klassenarbeit lernen.
- **Kita:** Morgenkreis mit Zählaufgaben, Singen und Basteln.

### Neu in Version 1.7.8 – Behördengang im Jobcenter

- **Wartenummer und Schalter:** Termin, Unterlagen nachreichen, Weiterbewilligung, Widerspruch und Veränderungsmitteilung laufen persönlich im Jobcenter: Nummer am Automaten ziehen, im Wartebereich sitzen bis zum Aufruf („Die Nummer 140 bitte zu Schalter 1“), dann am Schalter bzw. in Zimmer 1.08.
- **Nur noch persönlich:** Unterlagen, Weiterbewilligung und Widerspruch gehen nicht mehr übers Handy – das Handy zeigt „Nur vor Ort“ und den Weg.

### Neu in Version 1.7.7 – Unterricht und Arzt vor Ort

- **Unterricht:** Kurstermine, Kita, Schule, Ausbildung, Studium, Klassenarbeiten und Prüfungen finden im Kursraum statt: Platz nehmen (die Figur sitzt am Tisch), mitschreiben, an der Tafel vorrechnen, Arbeitsblatt oder Prüfung abgeben. Wer vorher geht, verpasst den Termin.
- **Arztbesuch:** Anmeldung, Wartezimmer, Untersuchung im Behandlungszimmer.

### Neu in Version 1.7.6 – Arbeiten vor Ort

- **Schicht vor Ort:** Schicht und Zusatzschicht im Getränkemarkt, Kellnern im Gasthaus, Sachbearbeitung im Jobcenter und „Arbeiten“ im Beruf laufen nicht mehr per Knopfdruck. Im Gebäude erscheinen Aufgaben an grünen Ringen: hinlaufen, „Aktion“ drücken, die Figur packt sichtbar an oder trägt Kisten zum Ziel. Lohn gibt es erst am Ende, mit Leistungsprämie nach Tempo. Wer vorher geht oder abbricht, bekommt nichts.
- **Arbeiten nur am Arbeitsort:** Der Beruf geht nur noch im eigenen Gebäude; das Handy führt hin.
- **Aufwachen zu Hause:** Nach „Tag beenden“ wachst du vor deiner Wohnung auf statt irgendwo auf der Straße.

### Neu in Version 1.7.5 – Oberfläche im Querformat

- **Startbildschirm:** im Querformat zweispaltig, alle Knöpfe ohne Scrollen sichtbar.
- **Handy:** App-Leiste links, kompakter Kopf, Uhrzeit in der Datumsleiste – deutlich mehr Platz für Apps und Inhalte.
- **HUD:** Vollbild-Knopf mit eigenem Symbol (sah aus wie ein zweiter Vorspul-Knopf), „+7 Tage“ mit Kalender, „Tag beenden“ einzeilig (Handy und Tablet), Credit-Zeile verschwindet bei offenem Panel, Panel-Knöpfe in einer wischbaren Reihe.
- **Beförderung:** im Querformat Figur links, Text und „Weiter“ rechts (der Knopf lag vorher außerhalb des Bildschirms).
- **Charaktererstellung:** kompakter, zentrierter Start-Knopf.
- **Warnung:** zeigt nur echte Folgen (kein „Ansehen −0“).
- **Grafik:** kein Milchnebel mehr beim Anflug (Dunst nimmt mit der Kamerahöhe ab); Ladenregale innen in ruhigen Verpackungsfarben.

### Neu in Version 1.7.4 – Anzug und Innenräume

- **Anzug:** echtes Revers mit dunkler Außenkante und weißem Hemd im V (Teil der Sakko-Oberfläche, gerade Kanten), Krawatte, Knöpfe und Anstecker liegen auf dem Stoff, Hemdkragen als Band um den Hals; keine schwebenden Reversplatten und keine „Gürteltasche“ mehr.
- **Haare:** lange Haare verdecken die Ohren.
- **Innenräume:** Lambris mit Füllungen, Abschlussleiste und Deckenstuck (Holz in Rathaus, Gasthaus, Ministerien; hell in Praxis und Jobcenter); Tische und Tresen mit überstehender Platte, Sockel und Füllungen; Alu-Trennwand mit Milchglas in der Praxis; Licht schräg durch die „Fenster“ mit Licht- und Schattenseiten.

### Neu in Version 1.7.3 – Licht bei Nacht

- **Echtes Laternenlicht (Stufen hoch und mittel):** Die Laternen um den Blickpunkt beleuchten Asphalt, Gehweg, Zebrastreifen, Fassaden, Figuren und Autos physikalisch – mit Abstandsabfall statt aufgeklebtem Lichtkreis. Ferne Laternen behalten einen weichen Lichtkreis, der Wechsel blendet ohne Aufpoppen über (hoch 8, mittel 4, am Handy 6 bzw. 3 Lichter).
- **Scheinwerfer:** Der Lichtkegel der Autos fächert sich auf der Fahrbahn auf und läuft weich aus.
- **Nachtfarben:** Mondlicht weniger blau (Fassaden behalten ihre Farbe), Wolken nachts dunkler mit leichtem Stadtschein.
- **Fenster und Türen:** Erleuchtete Zimmer nachts klar durch die Scheibe sichtbar (auch auf mittel), Glastüren zeigen einen erleuchteten Eingangsbereich mit Tresen statt einer weißen Fläche; weicher Lichtschein vor Schaufenstern.
- **Waldrand am Horizont:** einzelne Laubkronen und Nadelbäume mit Licht- und Schattenseite, ferne Reihe im Dunst – statt gezackter Pappkante.

### Neu in Version 1.7.2 – Schatten, Bus und Fassaden

- **Schatten überall:** Auf Stufe hoch werfen alle größeren Objekte Schatten (311 von 311, geprüft mit `tools/shadow-audit.mjs`): Schilder, Türrahmen, Vordächer, Stadtmöbel, Autos samt Felgen, Bus.
- **Autos:** bündige schwarze Fensterrahmen statt abstehender Säulen.
- **Linienbus:** echter Stadtbus mit Fensterband, Türen, Zielanzeige, nachts innen beleuchtet.
- **Haltestelle:** Werbevitrine nachts nicht mehr überstrahlt, Snackautomat mit Glasfront.
- **Gebäude:** Schule mit Fassadenuhr (Spielzeit), Parteihaus mit Fahnen und Banner, Jobcenter mit Öffnungszeiten-Tafel und Infostele, Angebotsplakate an den Werbetafeln.

### Neu in Version 1.7.1 – Läden und Stadt aufgehübscht

- **Discounter und Getränkemarkt:** echte Ladenregale mit Böden, Preisleisten und gemischter Ware; Kasse mit Förderband, Warentrenner und Kartenterminal; Obstkisten an der Tafel; Pfandautomat mit Flascheneinwurf.
- **Kiosk am Park:** Leuchtschild auf dem Dach, Verkaufsfenster mit Markise, Zeitungsständer – die Tür ist frei.
- **Ärztehaus:** Leuchtkasten mit grünem Kreuz, Messing-Praxisschilder.
- **Regierungsbauten:** nachts von Bodenstrahlern angestrahlt.
- **Figuren:** lockere Armbewegung im Stand.

### Neu in Version 1.7.0 – Selbst hingehen statt alles am Handy

- **Wocheneinkauf im Laden:** Im Discounter an den Regalen (Frisches, Snacks & Getränke, Haushalt & Zeitschriften) Ware in den Einkaufswagen legen und vorn an der Kasse bezahlen. Die Figur schiebt einen echten 3D-Einkaufswagen mit der Ware. Wer den Laden mit vollem Wagen verlässt, stellt ihn ab.
- **Nur vor Ort:** Einkaufen, Kochen (zu Hause), Restaurant, Imbiss, Kantine, Arzt, Kredit (Sparkasse), Kita/Schule/Kurse, Jobcenter-Termin, Schichten, Freizeit im Park und Reden/Sitzungen gehen nur am jeweiligen Ort. Im Handy steht dann „Nur vor Ort“ mit „Weg zeigen“ – die goldene Lichtsäule führt hin.
- **Stationen in der Stadt:** Geldautomaten (Kontoauszug, alle Rechnungen überweisen), gelbe Briefkästen (Bewerbung per Post), Mülleimer (Pfand), Parkbank am See.
- **Tutorial spricht:** In der Android-/iOS-App liest jetzt die Sprachausgabe des Geräts vor (vorher stumm). Der Prolog-Kameraflug wird nicht mehr durch eine zufällige Berührung abgebrochen; ohne deutsche Stimme auf dem Gerät erscheint ein Hinweis mit „Stimme installieren“.

### Neu in Version 1.6.2 – Grafik-Politur, zweite Runde

- **See:** echte Spiegelung von Ufer, Bäumen und Häusern (Stufe hoch am Desktop), dunkleres, realistisches Wasser auf allen Stufen.
- **Himmel und Natur:** Haufenwolken mit verschatteter Unterseite; Baumkronen und Büsche ohne glatte grüne Kugeln.
- **Gebäude:** Gasthaus „Goldener Hirsch“ als Fachwerkhaus mit Gaststube; Autohaus mit verglastem Showroom und Ausstellungswagen; Sparkasse mit Geldautomaten; Redaktion mit Titelseiten im Schaufenster; Wohnhäuser mit Hausschild und rundem Giebelfenster.
- **Figuren:** Finger schließen lückenlos an die Hand an, lockere Arme im Stand, natürliche Brustform; nachts ein weiches Aufhelllicht für die eigene Figur (nicht auf Stufe niedrig).

### Neu in Version 1.6.1 – Grafik-Politur

- **Autos:** moderne Karosserie (runde Nase und Heck, gewölbte Haube und Dach, eingezogene Kabine), sichtbare LED-Scheinwerfer mit Tagfahrlicht, Grill mit Chromrahmen, Kennzeichen, Rücklichtleiste, Türfugen, Chrom-Fensterleiste; schwarze Wagen spiegeln nachts und bleiben lesbar.
- **Straßen:** offene Kreuzungen mit sichtbaren Zebrastreifen, Bordsteine an allen Straßen, Reifenspuren, Ölstreifen und Flickstellen im Asphalt; moderne LED-Laternen mit geschwungenem Ausleger.
- **Regierungsviertel:** Rathaus mit Säulenportikus, Giebel und vergoldeter Inschrift; Bundestag und Präsidialamt mit Inschrift im Gebälk, Säulen mit Basis und Kapitell.
- **Figuren:** natürliche Schulterlinie, kräftigerer Hals, wacher Blick, Bart mit sichtbarem Mund.
- **Innenräume:** Fenster mit Ausblick (nachts dunkel), Raumlicht nach Tageszeit, kein milchiger Schleier mehr; Wohnungen mit Vorhängen, Bildern, Pflanzen, Teppich und Stehlampe; Etagenbetten mit Gestell.

### Neu in Version 1.6

- **Nie mehr feststecken:** Startpunkt in Zimmern immer frei, schlankere Figur (Radius 0,35), Sicherheitsnetz gegen Hängenbleiben, Joystick wird beim Raumwechsel zurückgesetzt; Kletter-Parcours mit leuchtendem Zielkreis im Kinderzimmer.
- **Pausemenü:** „Neues Leben starten (Zurücksetzen)“; Admin-Konsole (Passwort `nidirab23`) per Knopf oder 5× Tippen auf „Spieleentwickler: Niyadim“.
- **Flüssiger auf Handys:** Pixeldichte höchstens 1,25, leichtere Schatten, ohne SSAO.
- **Echte Gaming-Sounds:** Schritte, Klicks, Motor, Hupe, Handy-Pling, Münzen und Kasse, dezente Hintergrundmusik; Ton- und Sprachfreigabe beim ersten Tippen (iOS-tauglich).
- **Sprechendes Tutorial:** Eine deutsche Stimme liest alles vor – Laufen, Bedürfnisse, Älterwerden, Jobs oder Bürgergeld, Renovieren, Weg ins Präsidialamt (eigene Fassung für den Start als Baby).
- **Neue 3D-Menschen:** natürlich geformter Kopf mit Kinn und Kiefer, Augen mit Pupille und Glanzpunkt, Brauen, Nase, freundlicher Mund, echte 3D-Frisuren; Gangbild je Kleinkind, Kind, Erwachsene, Senioren sowie männlich/weiblich.
- **iPhone-PWA:** Apple-Tags, Apple-Touch-Icon, Touch-Optimierung, `_redirects` für Netlify; eigene `dist.zip` mit `index.html` auf oberster Ebene.

### Neu in Version 1.5 – vom Baby bis 150

- **Charakter-Editor:** Mann oder Frau (3D-Körper, Kleidung, Frisur, Porträt, Stimme), Biografie-Schnellstart oder eigener Text (z. B. „Lea Koch, 29 Jahre alt, war auf der Hochschule, hat Psychologie-Abschluss“) – oder klassisch bei 0 Jahren starten.
- **Alterung 0–150:** Großer Knopf „+1 Jahr älter werden“ oben in der Mitte – erst, wenn die Pflicht-Missionen des Lebensjahres erledigt sind (Laufen lernen, Kita, Schule, Prüfungen, Führerschein, Beruf, Familie, Rente …).
- **50 Berufe** mit fünf Stufen (Praktikant/Azubi bis Direktor/Chef), steigendem Gehalt, sichtbaren KI-Kolleg/innen und Chef/in (reden, Freundschaft, Rivalität). Jobbörse am Laptop, im Jobcenter und vor Ort – oder frei: Bürgergeld.
- **Sprechende Passanten** (Sprachausgabe mit Männer-, Frauen-, Kinder- und Seniorenstimmen): Smalltalk, Flirt, Komplimente, Geschenke, Weg erfragen, Politik. Dates (Café, Restaurant, Park, Kino), Zusammenziehen, Antrag, Hochzeit, Kinder, Erbe oder weiterspielen als eigenes Kind.
- **Supermarkt & Kiosk** mit Regalen; unter 18 verweigert die Kasse Zigaretten, Alkohol und Rubbellose – laut: „Tut mir leid, das darf ich erst ab 18 Jahren verkaufen!“
- **Fahrschule 2026** (am Autohaus und im Handy): Klassen AM (15), A1 (16), A (18), B (17), C (21), D (24); je 30 Theoriefragen mit Fehlerpunkten; Fahrstunden mit Ansagen der Fahrlehrerin; 3D-Praxisprüfung mit Roller, Motorrad, PKW, LKW oder Bus (Tempo 50, rote Ampeln, Fußgänger).
- **Nur Querformat:** Android `sensorLandscape`, iOS/PWA Querformat mit Hinweis zum Drehen; Daumen-Steuerung, Widescreen-HUD (Spielerkarte, Missionen + „+1 Jahr“, Minikarte, Daumen-Knöpfe).
- **Führung & Bedürfnisse:** Prolog-Kameraflug mit gesprochener Einführung, goldener 3D-Pfeil über der Figur, leuchtende Zielkreise, gesprochene Tipps. Hunger sinkt langsamer; Snack- und Kaffeeautomaten an den Haltestellen, Bäckerei-Stand auf dem Marktplatz, Powernap auf der Bank; Motivationsbonus über 75 %.
- **Schnellreise:** Bus ab jeder Haltestelle (2,90 €) oder Taxi über die Minikarte; Linienbusse fahren im Verkehr und halten an den Haltestellen.
- **Neue Handy-Apps:** Kleidung (Outfits an der 3D-Figur), Haustier (Hund folgt dir, Katze wartet zu Hause), Imperium (Unternehmen, Mietimmobilien, Tresor mit Gold und KesselCoin, Offshore, Handwerker-Talentbaum, Luxus-Upgrades), Märkte (Flohmarkt, Pfandhaus, Auktionen und Zwangsversteigerungen), Bote & FM (Kesselbacher Bote, Radio Kesselbach FM mit vorgelesenen Nachrichten), Erfolge (55 Trophäen im 3D-Regal), Action (Fahndungsstufe, Gefängnis und Kaution, KI-Erzrivale, Spielhalle, VIP-Partys, eigene Partei, Geheimdienst, Leibwächter in 3D, Untersuchungsausschuss, Anmelde-Serie).
- **Selfie-Modus** (Knopf oben rechts), Krankenhaus/Notaufnahme, Wahlkampf-Truck im Autohaus.

### Neu in Version 1.3

- **Haus renovieren:** Das *Sanierungsobjekt Lindenweg 7* (Wohnen → Kaufen, 29.900 €) ist eine Baustelle. Vier Gewerke – Elektrik, Heizung, Wände, Boden – erledigst du selbst per 10-Sekunden-Minispiel (Material + Energie + Zeit) oder beauftragst teure Handwerker, die nach einigen Tagen fertig sind. Wandfarbe wählen, Möbel kaufen, dann einziehen (Marktwert danach 92.000 €). Außen verschwinden Gerüst, vernagelte Fenster, Container und Bauzaun mit dem Fortschritt; innen wird aus Estrich ein Dielenboden, die Tapete bekommt deine Farbe, die Deckenlampe geht an, der rostige Kessel wird zum neuen Heizkörper.
- **Minispiele (je 10 Sekunden):** Kabel verbinden, Rohre verbinden, Wand streichen, Dielen verlegen, Pakete sortieren, Regale einräumen. Nebenjobs (Schicht, Zusatzschicht, Lagerhilfe, Kellnern) starten mit einem Minispiel; gute Ergebnisse bringen Prämie, Erfahrung und eine bessere Beurteilung.
- **Autos:** Autohaus Kesselbach am Park (Südosten): Gebrauchtwagen, Familien-Kombi, Elektroauto (Klimaprämie), Business-Limousine, SUV, Sportwagen, Dienstwagen (Minister) und die gepanzerte Präsidenten-Limousine mit Eskorte (zwei Polizeimotorräder + Begleitwagen mit Blaulicht, ab Kanzler). Das Auto parkt vor deinem Haus; einsteigen mit E, fahren mit W/A/S/D oder Joystick. Die KI-Autos halten an Ampeln und bremsen vor dir. Steuer, Versicherung, Sprit/Strom und Pannen werden täglich abgerechnet.
- **Echte Gespräche:** Passanten, Bürger und Abgeordnete ansprechen (E). Dialogbäume mit Antwortmöglichkeiten wirken auf Beziehung, Beliebtheit, Ansehen und Umfragen; Abgeordnete fragen nach Stimmen für laufende Abstimmungen.
- **Live-Pressekonferenz** (ab Stadtrat, in Redaktion, Rathaus, Bundestag, Präsidialamt): vier Fragen zur aktuellen Lage, je 14 Sekunden Zeit, vier Antwortstile. Am Ende steht die Schlagzeile im Tagesblatt.
- **Dynastie und Erbe:** Ab 67 Ruhestand, nach Abwahl, Urteil oder Tod übernimmt ein Kind (oder Neffe/Nichte): Haus, Autos, Depot und Geld (nach Erbschaftsteuer mit Freibeträgen), ein Teil von Ansehen, Beliebtheit, Netzwerk und Followern. Stammbaum in der App „Familie“.
- **Gesetze sichtbar in 3D:** Steuererhöhungen → Demo vor dem Rathaus, Sozialkürzungen → Demo vor dem Jobcenter und Müll auf den Gehwegen, Sicherheitsgesetze → Polizeistreifen und Beamte, Klimaschutz/Tempolimit/Ticket → E-Ladesäulen. Dazu Wetter (Regen, Gewitter mit Blitzen, Schnee, Nebel), Stadtfest mit Buden und Lichterketten, Stromausfall.
- **Wahlkampf auf dem Marktplatz** (Südwesten): Rednerpult aufbauen, Wahlgeschenke verteilen, Rede aus drei Themen halten. Das 3D-Publikum jubelt, murmelt oder buht – je nach Lage im Land, Parteilinie und Glaubwürdigkeit.
- **Netzwerk:** Journalisten, Richter und Unternehmer treffen. Aktientipps (Insider-Risiko), offizielle oder verdeckte Parteispenden, Skandale vertuschen – mit Lecks, die später auffliegen können, und Gefallen, die eingefordert werden.
- **Online-Mehrspieler (Supabase)** mit automatischem Offline-Fallback und **zehn Live-Admin-Werkzeugen** (siehe unten).

### Neu: Studio-Intro, Laptop-Login und Grafik-Upgrade

- **Studio-Intro und Ladebildschirm:** Beim Start erscheint das Studio-Logo „Developer Niyadim“ mit Lichtreflex (antippen überspringt, einmal pro App-Start). Der Ladebildschirm zeigt das Logo, einen Ladebalken von 0 bis 100 % und wechselnde Statustexte („Lade Stadt Kesselbach …“, „Synchronisiere Bundeshaushalt & Klipp-Algorithmus …“). Im Spiel, im Handy und im Pausemenü steht durchgehend „Spieleentwickler: Niyadim“.
- **Laptop mit Sperrbildschirm:** In jeder Wohnung steht ein Laptop (in der Notunterkunft ein Gemeinschafts-PC). Nach der Anmeldung mit dem persönlichen Passwort (`Kesselbach` + Geburtsjahr, z. B. `Kesselbach1997`) gibt es Posteingang, Online-Banking, Jobcenter-Portal (mit Bürgergeld-Antrag), Jobbörse und Klipp Studio. Drei falsche Eingaben sperren den Laptop für 30 Sekunden; „Passwort vergessen?“ gibt einen Hinweis; die Zugangsdaten stehen auch unter Handy → Status → Unterlagen. Das Tutorial (jetzt 17 Schritte) nennt das Passwort und führt bis zur ersten Anmeldung.
- **3D-Grafik:** Figuren mit natürlicher Körperform, Knie- und Ellbogengelenken, beweglichem Kopf (schauen sich im Stand um, verlagern das Gewicht), Lippen und Kinn; abgerundete Autos mit Glaskabine und Felgen, nachts mit Scheinwerferkegeln; Relief-Texturen für Asphalt (Risse, Flicken), Gehwegplatten (Fugen) und Fassaden (Ziegel, Putz, vertiefte Fenster, Fensterbänke); See mit Wellen, Himmelsspiegelung, Sonnenglitzern und Ringen um die Enten; weichere Schatten; Lichtkegel unter den Laternen und wärmere Fensterlichter bei Nacht.
- **Grafikstufen:** *Hoch* – alles inklusive, Schatten 2048 px mit weichem Rand, feinere Wellen. *Mittel* – Relief-Texturen und Schatten 1024 px. *Niedrig* – ohne Schatten, Relief und Lichtkegel, Figuren mit weniger Gelenken (spart Rechenleistung und Akku). *Automatisch* – Mittel am Handy, Hoch am PC.

### Neu: Tutorial, Uhrzeit und Klipp

- **Tutorial:** Beim ersten Spiel führt ein geführter Rundgang durch alles Wichtige (Spielerkarte, Laufen, Missionen, Minikarte, Passwort und Laptop-Login, Handy, Klipp, Uhrzeit, Tag beenden, Pause). Einzelne Schritte warten, bis du es selbst ausprobiert hast. Wiederholen: Pausemenü → **Tutorial wiederholen**.
- **Uhrzeit als Ressource:** Ein Tag beginnt um 7 Uhr. Laufen kostet Zeit (1 Spielstunde = 30 Sekunden), jede Aktion zusätzlich (Schicht 6 Std., Kurs 3 Std., Arztbesuch 2 Std. …). Gebäude haben Öffnungszeiten (Jobcenter Mo–Fr 7:30–16 Uhr, Sparkasse 9–17 Uhr, Kneipe 16–2 Uhr …); wer dort arbeitet, hat Mitarbeiterzugang. Ab 23 Uhr kommt eine Warnung, um 1:30 Uhr schläfst du erschöpft ein (−15 Energie, +8 Stress).
- **Klipp (Kurzvideo-App):** Clips drehen (Thema, Hook, Länge), Tagestrends nutzen, Drehort in der Stadt (Bundestag, Kesselsee bringen mehr). Ein Algorithmus berechnet Aufrufe, Likes, Kommentare und neue Follower über mehrere Tage; manche Clips gehen viral. Ausrüstung (Ringlicht, Mikro, Kamera …) erhöht die Qualität. Ab 1.000 Followern Live-Streams mit Geschenken, ab 10.000 Followern und 100.000 Aufrufen in 30 Tagen das Creator-Programm (bezahlt werden Clips über einer Minute, ca. 0,40–0,95 € pro 1.000 qualifizierte Aufrufe, Auszahlung monatlich ab 10 €). Kooperationen mit Marken (Werbung muss gekennzeichnet werden, sonst droht eine Abmahnung). Realistische Pflichten: Gewerbeanmeldung, Einkommensteuer über dem Grundfreibetrag, Meldung beim Jobcenter (Einnahmen werden aufs Bürgergeld angerechnet). Politische Clickbait-Clips können einen Shitstorm oder Verwarnungen auslösen (3 Verwarnungen = 30 Tage Sperre).
- **Grafik:** Figuren mit Gesicht und runden Gliedmaßen, Wolken, Ampeln (Autos halten bei Rot), Bushaltestellen, Mülleimer, Parkplatz mit parkenden Autos, Nadel- und Laubbäume, Büsche.

Tastatur am PC: **WASD** laufen, **Shift** rennen, **E** betreten/benutzen, **M** Handy, **Esc** Pause bzw. Handy schließen, **F** Vollbild.

**Zehn Ränge, jeder mit eigenem Arbeitsbereich** (die Karriere-App im Handy wechselt Name, Farbe und Inhalt):

| Rang | Bereich | Was du dort tust |
| --- | --- | --- |
| Arbeitsloser Bürger | Jobcenter | Bürgergeld-Antrag (Hauptantrag, Anlagen KdU/VM/EK, Nachweise, Unterschrift), Termine, Widersprüche, Minijobs, Bewerbungen |
| Minijobber | Schichtplan | Feste Schichten (Abmahnungen bei Fehlzeiten), Aufstocken mit Bürgergeld, Veränderungsmitteilung |
| Praktikant | Praktikum | Aufgabenboard mit Fristen, Beurteilung, Bewerbung als Sachbearbeiter mit Auswahlgespräch (Quiz) |
| Sachbearbeiter | Aktenstapel | Du prüfst selbst Bürgergeld-Anträge (IBAN-Prüfsumme, Kontoauszüge, fehlende Nachweise) – auch die der Mitspieler |
| Stadtrat | Stadtrat | Tagesordnung mit Fraktionslinie, eigene Anträge, Sprechstunde, Lobby |
| Bürgermeister | Rathaus | Stadtkasse, acht Großprojekte, Gewerbesteuer-Hebesatz, lokale Krisen |
| Abgeordneter | Plenum | Abstimmungen, Reden, Ausschüsse, Kleine Anfragen gegen Rivalen, Gruppenanträge |
| Minister | Ministerium | Gesetzentwürfe im Ressort, Reformen, Krisenstab |
| Bundeskanzler | Kanzleramt | Koalition, Kabinett ernennen und entlassen, Haushalt, Steuern, Bürgergeld-Satz, Polizei |
| Präsident | Präsidialamt | Dekrete, Veto, Notstand, Begnadigung, Oberbefehl über die Streitkräfte, Bundestag auflösen |

**Weitere Systeme:** Hunger und Vorrat, Psyche und Stress (Burnout, Therapieplätze mit Wartezeit), Energie, Familie, Partnerschaft bis zur Hochzeit und Nachwuchs, Hobbys mit Stufen, Social Media, Rechnungen mit Mahnstufen, Inkasso, Schufa und Pfändung, Lastschriftmandate, Ratenkredit, Börse mit neun Werten (Abgeltungsteuer, Dividenden, Insiderhandel), Immobilien zur Selbstnutzung und als Kapitalanlage, Schwarzmarkt mit Razzia-Risiko, Steuerprüfungen, Skandale, Ermittlungen, 25 Gesetze mit Parlamentsabstimmung nach Fraktionen, Bundeshaushalt mit zehn Budgetposten, elf Krisenarten, Kommunal-, Bundestags-, Kanzler- und Präsidentenwahlen mit Wahlkampf, über 40 Zufallsereignisse, Medienspiegel, Echtzeit-Zeitfluss, Soundeffekte.

**Ziel:** Präsident werden und die Wiederwahl gewinnen.

---

## Projektstruktur

```
praesidenten-simulator/
├── src/
│   ├── data.js          Spieldaten: Ränge, Gesetze, Krisen, Kurse, Mitspieler …
│   ├── engine.js        Simulation: Tagesablauf, Bürgergeld-Verfahren, Wahlen, Parlament, Börse, Admin
│   ├── actions.js       Alle Spieleraktionen mit Kosten, Voraussetzungen, Wirkung
│   ├── sound.js         Synthetische Soundeffekte + Laden eigener Audiodateien
│   ├── App.jsx          Spielschale: 3D-Welt, HUD, Handy, Pause, Szenen, Speichern, Echtzeit
│   ├── missions.js      Story-Kapitel je Rang und Tagesziele mit Ort in der Stadt
│   ├── ui.jsx           UI-Bausteine, Icons, Kennzahl-Kacheln (StatTile)
│   ├── styles.css       Design (Dunkelmodus, Farbwelt je Rang, HUD, Handy, 2-Spalten-Raster)
│   ├── game/            HUD, Ingame-Handy, Ladebildschirm, Kapitel, Beförderung, Pausemenü
│   ├── world/           3D-Stadt (Three.js): Stadt, Innenräume, Figuren, Himmel, Verkehr
│   ├── screens/         Titel, Charaktererstellung und die App-Inhalte (Leben, Amt, Staat, Welt, Post, Antrag)
│   └── admin/           Admin-Konsole, komplett getrennt vom Spielfeld
│       ├── adminApi.js      alle Eingriffe in den Spielzustand
│       ├── AdminLogin.jsx   Login: online Admin-Konto (E-Mail), offline lokales Passwort
│       ├── AdminModal.jsx   Vollbild-Overlay in eigenem DOM-Knoten #admin-root
│       ├── QuickControl.jsx Schnellsteuerung: Geld, Staatswerte, Krisen, Zeit, Speichern
│       ├── Inspector.jsx    Spieler-Inspektor mit geheimen Werten
│       └── controls.jsx     Schieberegler + Zahlenfeld + Fixieren
├── server/              Echtzeit-Server (Socket.io) für die 3D-Stadt, mit Test-Client
├── docs/                3D-MULTIPLAYER.md: Schritt-für-Schritt-Anleitung
├── public/              wird nach dist/pwa kopiert: Manifest, Service Worker, Icons, assets/
├── tools/               Icon-Generator, Headless-Simulation, Browser-Rauchtest
├── build.mjs            Build-Skript
└── capacitor.config.json
```

Den Entwicklernamen änderst du an einer einzigen Stelle: `DEVELOPER` in `src/data.js`.

---

## Als App auf dem Samsung-Handy (Android)

### Weg A: Web-App installieren (am schnellsten, kostenlos)

Eine PWA braucht eine HTTPS-Adresse. Einfache Möglichkeiten:

- **Netlify Drop:** `npm run build`, dann den Ordner `dist/pwa` auf <https://app.netlify.com/drop> ziehen. Du bekommst sofort eine HTTPS-Adresse.
- **GitHub Pages:** Den Inhalt von `dist/pwa` in einen eigenen Branch oder ein eigenes Repository legen und Pages in den Repository-Einstellungen aktivieren.

Auf dem Samsung-Handy:

1. Adresse in **Chrome** oder **Samsung Internet** öffnen.
2. Chrome: Menü (⋮) → **App installieren** bzw. **Zum Startbildschirm hinzufügen**.
   Samsung Internet: Menü (☰) → **Seite hinzufügen zu** → **Startbildschirm**.
3. Das Spiel startet danach im Vollbild wie eine normale App und läuft auch offline.

### Weg B: Fertige Android-App (APK) installieren

Die Android-App ist bereits fertig eingerichtet (Ordner `android/`, App-Symbol, Startbild, Vollbild, Paket `de.niyatim.praesidentensimulator`).

**APK direkt installieren (Samsung):**

1. `praesidenten-simulator.apk` aufs Handy laden (z. B. per Mail, Google Drive oder USB).
2. Datei antippen. Beim ersten Mal fragt Android: „Aus dieser Quelle installieren?“ → **Einstellungen** → erlauben → zurück → **Installieren**.
3. Das Spiel liegt danach als App „Präsidenten-Simulator“ auf dem Startbildschirm.

**APK selbst bauen** (Java 21 und Android-SDK nötig, z. B. über Android Studio):

```bash
npm install
npm run build
npx cap sync android         # kopiert das Spiel in die App (nach jeder Änderung)
cd android && ./gradlew assembleDebug        # → android/app/build/outputs/apk/debug/app-debug.apk
```

- **Signierte Release-APK / Play Store:** Eine Datei `android/keystore.properties` mit `storeFile`, `storePassword`, `keyAlias`, `keyPassword` anlegen (wird nie ins Repository übernommen), dann `./gradlew assembleRelease` bzw. `./gradlew bundleRelease` (AAB für den Play Store). Den Schlüssel gut aufheben: Updates müssen mit demselben Schlüssel signiert sein.
- **Automatisch in der Cloud:** Der Workflow `.github/workflows/android-apk.yml` baut bei jedem Push die APK. Auf GitHub unter **Actions** → letzter Lauf → **Artifacts** herunterladen.
- **Mit Android Studio:** `npx cap open android`, dann **Run ▶** (Handy per USB mit aktivem USB-Debugging) oder Build → Build APK(s).

---

## Als App auf dem iPhone (iOS)

### Weg A: Web-App auf den Home-Bildschirm (kostenlos)

**Am schnellsten mit Netlify Drop (ohne Konto-Einrichtung, ohne 404):**

1. Die Datei `praesidenten-simulator-dist.zip` entpacken – darin liegt `index.html` direkt auf der obersten Ebene (dazu `manifest.webmanifest`, `sw.js`, `_redirects`, `icons/`, `assets/`).
2. <https://app.netlify.com/drop> öffnen und den **entpackten Ordner** (oder die ZIP-Datei) in das Feld ziehen.
3. Netlify zeigt nach wenigen Sekunden einen Link wie `https://….netlify.app` – diesen Link aufs iPhone schicken.
4. Auf dem iPhone in **Safari** öffnen → **Teilen** → **Zum Home-Bildschirm** → Hinzufügen.
5. Das Spiel startet als App im Vollbild; das Handy einfach quer halten (hochkant erscheint ein Hinweis zum Drehen).

Die Datei `_redirects` sorgt dafür, dass jede Adresse das Spiel ausliefert – es gibt keine 404-Seite.

**Oder mit einer eigenen HTTPS-Adresse:**

1. Die HTTPS-Adresse (siehe oben) in **Safari** öffnen.
2. **Teilen**-Symbol → **Zum Home-Bildschirm** → Hinzufügen.
3. Das Spiel startet im Vollbild ohne Browserleiste.

Hinweise für iOS: Ton und Stimme werden beim ersten Tippen (z. B. auf „Neues Spiel“) eingeschaltet und kommen auch bei aktivem Lautlos-Schalter aus dem Lautsprecher (iOS 17+); bei älteren iOS-Versionen bitte den Lautlos-Schalter ausschalten. Vibration wird von iOS nicht unterstützt. iOS erlaubt Web-Apps keine echte Drehsperre – das Spiel zeigt hochkant einen Hinweis zum Drehen. Der Spielstand der Home-Bildschirm-App ist getrennt vom Safari-Spielstand.

### Weg B: Echte iOS-App mit Xcode

Das iOS-Projekt ist bereits angelegt (Ordner `ios/`, Swift Package Manager, App-Symbol, Startbild). Apple erlaubt das Bauen nur auf einem **Mac mit Xcode**:

```bash
npm install
npm run build
npx cap sync ios
npx cap open ios             # öffnet Xcode
```

In Xcode:

1. Projekt **App** auswählen → **Signing & Capabilities** → bei **Team** deine Apple-ID eintragen (kostenloses „Personal Team“ reicht zum Testen).
2. iPhone per Kabel verbinden, oben als Ziel auswählen, **Run ▶** klicken.
3. Auf dem iPhone beim ersten Start: Einstellungen → Allgemein → VPN & Geräteverwaltung → Entwickler-App **vertrauen**. Seit iOS 16 muss außerdem unter Datenschutz & Sicherheit der **Entwicklermodus** aktiv sein.

Mit dem kostenlosen Konto läuft die App 7 Tage, danach einfach erneut aus Xcode installieren. Für dauerhafte Installation, TestFlight oder den App Store brauchst du das kostenpflichtige Apple Developer Program. Ohne Mac ist die Web-App (Weg A) der Weg aufs iPhone: Im Spiel gibt es dafür den Knopf **„App installieren“** (Titelbild und Pausemenü) mit Anleitung.

Die Web-App veröffentlichst du automatisch mit `.github/workflows/web-pages.yml` (GitHub Pages aktivieren: Settings → Pages → Source „GitHub Actions“).

---

## Eigene Grafiken, Musik und Sounds einbinden

Alle eigenen Dateien kommen nach `public/assets/` und werden in `public/assets/manifest.json` eingetragen. Was fehlt, ersetzt das Spiel automatisch durch eingebaute Synthesizer-Sounds bzw. die Standardgrafik. Eine vollständige Vorlage liegt in `public/assets/manifest.beispiel.json`.

```json
{
  "sfx": {
    "tap": "sfx/tap.mp3",
    "success": "sfx/success.mp3",
    "fail": "sfx/fail.mp3",
    "coin": "sfx/coin.mp3",
    "mail": "sfx/mail.mp3",
    "day": "sfx/day.mp3",
    "levelup": "sfx/levelup.mp3",
    "vote": "sfx/vote.mp3",
    "alarm": "sfx/alarm.mp3",
    "open": "sfx/open.mp3"
  },
  "music": { "menu": "music/menu.m4a", "game": "music/game.m4a" },
  "images": { "title": "img/title.webp" },
  "portraits": { "b0": "img/portraits/demir.webp", "b9": "img/portraits/schroeder.webp" }
}
```

| Schlüssel | Wann er abgespielt bzw. angezeigt wird |
| --- | --- |
| `sfx.tap` | jeder Knopfdruck |
| `sfx.success` / `sfx.fail` | Aktion gelungen / gescheitert |
| `sfx.coin` | Geld verdient, Rechnung bezahlt |
| `sfx.mail` | neuer Brief im Postfach |
| `sfx.day` | Tagwechsel |
| `sfx.levelup` | Beförderung, Kursabschluss, Sieg |
| `sfx.vote` | Wahlabend |
| `sfx.alarm` | rote Admin-Warnung |
| `sfx.open` | Ereignis-Dialog öffnet sich |
| `music.menu` / `music.game` | Hintergrundmusik im Titelmenü / im Spiel (Endlosschleife) |
| `images.title` | Hintergrundbild des Titelbildschirms |
| `portraits.b0` … `portraits.b9` | Porträts der zehn Mitspieler (b0 Demir, b1 Hellwig, b2 Krüger, b3 Rehm, b4 von Ardeck, b5 Lehmann, b6 Vogt, b7 Becker, b8 Yılmaz, b9 Schröder) |

Empfohlene Formate, die auf Android **und** iPhone funktionieren:

- **Audio:** AAC in `.m4a` oder `.mp3` (kein OGG – ältere iPhones spielen es nicht ab). Effekte kurz und mono (44,1 kHz), Musik in Stereo mit 192–256 kbit/s.
- **Bilder:** `.webp` (oder `.jpg`). Porträts 512 × 512 px, Titelbild etwa 1290 × 2796 px (Hochformat).

Nach dem Eintragen: `npm run build` und (bei Capacitor) `npx cap sync`. Die PWA speichert große Assets nach dem ersten Laden dauerhaft im Cache (`sw.js`).

Weitere Bilder (zum Beispiel Hintergründe pro Rang) baust du so ein: Bild in `public/assets/img/` legen, in `manifest.json` unter `images` eintragen und in der gewünschten Komponente mit `assetImage("images.deinSchluessel")` aus `src/sound.js` abrufen, so wie es der Titelbildschirm in `src/screens/Title.jsx` vormacht.

---

## Das Spiel auf ca. 2 GB ausbauen

Der Code selbst ist nur rund 0,6 MB groß. Eine Größe von etwa 2 GB entsteht ausschließlich durch Medien, zum Beispiel:

| Inhalt | Beispielrechnung | Größe |
| --- | --- | --- |
| Soundtrack | 40 Stücke × 4 min in 256 kbit/s | ca. 300 MB |
| Sprachausgabe für Briefe und Ereignisse | 2.000 Clips × 15 s in 96 kbit/s | ca. 360 MB |
| Zwischensequenzen (Wahlabend, Amtseinführung) | 12 Videos × 90 s in 1080p | ca. 1 GB |
| Illustrationen und Porträts | 400 Bilder × 600 KB | ca. 240 MB |

Wichtig je nach Plattform:

- **Als PWA:** Browser begrenzen den Speicher pro Website (auf dem iPhone besonders streng). 2 GB als PWA sind nicht zuverlässig. Große Medien besser **bei Bedarf nachladen** (der Service Worker cacht nur, was tatsächlich abgespielt wurde) oder Capacitor verwenden.
- **Als Android-App (APK direkt installiert):** Alles in `public/assets/` landet in der APK. Für die Installation auf dem eigenen Samsung gibt es kein Store-Limit.
- **Im Google Play Store:** Das Basis-Paket ist in der Größe begrenzt (derzeit rund 200 MB komprimiert). Größere Inhalte verteilst du über **Play Asset Delivery** (Asset-Packs). Prüfe die aktuellen Grenzen in der Play-Console-Hilfe, bevor du hochlädst.
- **Als iOS-App:** Apps dürfen unkomprimiert mehrere Gigabyte groß sein; sehr große Downloads fragen auf Mobilfunk nach. Auch hier lohnt es sich, selten genutzte Videos erst bei Bedarf herunterzuladen.

---

## Admin-Konsole

Die Konsole ist ein eigenes Vollbild-Overlay außerhalb des Spielfelds (eigener DOM-Knoten `#admin-root`). Solange sie offen ist, wird das Spielfeld nicht gerendert. Zugang:

- im Spiel über **Pause (Esc oder ⏸ oben rechts) → Admin-Konsole**,
- im Titelbildschirm fünfmal schnell auf **„Entwickelt von Niyadim“** tippen,
- im Spiel fünfmal auf **„Spieleentwickler: Niyadim“** tippen (unten in der Mitte des Bildschirms, im Handy unter der App-Leiste oder im Pausemenü),
- unter **Einstellungen → Systemdiagnose** (kleine graue Zeile ganz unten) oder in **Info & Credits** fünfmal auf den Namen.

Nach drei falschen Passwörtern sperrt sich die Konsole für 30 Sekunden. Nach erfolgreicher Anmeldung bleibt sie bis zum Schließen des Browsers (oder „Abmelden“ in der Konsole) freigeschaltet. Das Passwort steht in `src/admin/AdminLogin.jsx` (Konstante `KEY`) und gilt **nur offline** für die lokalen Werkzeuge (eigenes Spiel und KI-Mitspieler) – weil es im Spielcode steht, ist es kein echter Schutz.

**Online (ab 1.8.7):** Die Konsole fragt nach E-Mail und Passwort des Admin-Kontos. Die Anmeldung wird erst mit einem getrennten Zugang geprüft; nur wenn der Server bestätigt, dass es das Admin-Konto ist (`is_admin`), übernimmt das Gerät diese Sitzung. Für die Übersicht aller Spieler gibt es die Admin-Seite `admin.html` (siehe [`supabase/ADMIN-ANLEITUNG.md`](supabase/ADMIN-ANLEITUNG.md)).

**Schnellsteuerung** (Startseite der Konsole): eigenes Geld, Energie, Gesundheit, Stress, Sättigung, Psyche, Ansehen, Beliebtheit und Rang sowie Staatskasse, Zufriedenheit, Arbeitslosigkeit, Inflation, Wachstum, Schulden, Bürgergeld-Satz, Sicherheit, Spannung, Koalitionsstabilität und Stadtkasse. Jeder Wert hat einen Schieberegler und ein Zahlenfeld (übernehmen mit Enter oder durch Verlassen des Feldes). Mit dem Schloss-Symbol fixierst du einen Staatswert, sonst entwickelt er sich ab dem nächsten Tag nach der Spiellogik weiter. Dazu: alle elf Krisen auslösen und beenden, Ereignisse auslösen, 1/7/30 Tage vorspulen, Zeitfluss, „Jetzt speichern“.

Weitere Bereiche: Live-Inspektor aller elf Spieler mit allen Werten (auch geheimen wie Korruption, Verdacht, Karma, Schwarzgeld, Geheimnisse), Wahrscheinlichkeiten und Wartezeiten, Manipulation von Geld, Rang, Werten und Bürgergeld-Antrag, rotes Warnsystem an einzelne oder alle Spieler (blinkendes Vollbild-Overlay mit Alarmton, Stress- und Ansehensverlust, Panikreaktionen der Mitspieler), Weltsteuerung (Zeit, Krisen, Ereignisse, Staatswerte) und Eingriffsprotokoll.

---

## 3D-Stadt und Multiplayer

Das Spiel läuft komplett in der **3D-Stadt Kesselbach** (Vollbild). Alle Menüs stecken im Ingame-Handy; in den Einstellungen lässt sich einstellen, dass beim Start das Handy geöffnet ist.

- **Begehbare Gebäude:** Jobcenter (Wartenummer, Schalter 1 = Antrag, Schalter 2 = Leistungsabteilung, Zimmer 1.08 = Termine), Zuhause (Bett = Tag beenden, Küche, Laptop, Sofa, Briefkasten, Partner/in und Kind), Rathaus mit Ratssaal, Bundestag mit Plenarsaal (Sitze in den Farben der aktuellen Sitzverteilung, Rednerpult), Getränkemarkt, Discounter mit Tafel, VHS, Sparkasse (Geldautomat, Kreditberatung, Börsenterminal), Kneipe, Ärztehaus, Parteihaus, Redaktion, Kabinettssaal und Präsidialamt. Drinnen markieren goldene Ringe die Stellen, an denen du etwas tun kannst; die Kamera blendet Wände automatisch aus (Puppenhaus-Ansicht).
- **Figuren:** Arme, Beine, Lauf- und Rennanimation. Die Kleidung wechselt mit dem Rang (Kapuzenpulli → Arbeitsweste → Hemd → Lanyard → Sakko → Amtskette → Anzug → Präsidentenschärpe). Aussehen (Hautton, Haare, Frisur, Kleidung) wählst du in der Charaktererstellung mit 3D-Vorschau.
- **Lebendige Stadt:** Tageszeit mit Sonnenstand, Abendrot und Sternenhimmel (ein neuer Spieltag beginnt um 7 Uhr), beleuchtete Fenster und Straßenlaternen bei Nacht, Schatten, Autos mit Rechtsverkehr (halten vor Fußgängern), Passanten, Enten auf dem See, Springbrunnen, wehende Flaggen und Wahlplakate (bei eigener Kandidatur mit deinem Namen).
- **Grafikqualität** in den Einstellungen: Automatisch, Hoch (Schatten 2048, 14 Autos), Mittel (Schatten 1024), Niedrig (ohne Schatten, schont den Akku).
- Das Titelbild zeigt einen Kameraflug über Kesselbach im Zeitraffer.

| Steuerung | Handy | PC |
| --- | --- | --- |
| Laufen | Joystick links unten | WASD oder Pfeiltasten |
| Rennen | Joystick ganz nach außen | Shift |
| Kamera | auf dem Bild wischen | Maus ziehen, Mausrad zoomt |
| Betreten / Benutzen | Knopf in der Karte | E |
| Verlassen | „Verlassen“ oben links oder Ausgang | E am Ausgang |
| Vollbild | Knopf unter der Minikarte | F |

Code in `src/world/`:

| Datei | Inhalt |
| --- | --- |
| `layout.js` | Stadtplan: Straßen, Gebäude, Eingänge, Laufziele der Mitspieler |
| `city.js` | Stadtbau: Fassaden, Dächer, Gehwege, Zebrastreifen, Laternen, Bänke, Brunnen, Bäume, See, Plakate |
| `textures.js` | prozedurale Texturen (Fassaden mit Nachtlicht, Asphalt, Gras, Böden, Schilder) |
| `sky.js` | Himmel, Sonne, Sterne, Licht je Uhrzeit |
| `traffic.js` | Autoverkehr (InstancedMesh) |
| `characters.js` | Spielfiguren mit Rangkleidung und Animationen |
| `interiors.js` | alle Innenräume mit Möbeln, Personen und Interaktionspunkten |
| `CityWorld.js` | Szene, Kamera mit Kollision, Innenräume betreten/verlassen, Online-Spieler |
| `World3D.jsx`, `Backdrop.jsx`, `avatar.js` | Oberfläche, Titel-Hintergrund, Avatar-Vorschau |

Online-Spieler sind vorbereitet: `CityWorld.upsertRemote(id, name, look, rank) / remoteState(id, x, z, ry, anim) / removeRemote(id)`.

Die Schritt-für-Schritt-Anleitung steht in [`docs/3D-MULTIPLAYER.md`](docs/3D-MULTIPLAYER.md). Ein getesteter Socket.io-Server liegt in `server/`:

```bash
cd server && npm install && npm start   # Port 3001
npm test                                # zwei Test-Spieler
```

---

## Online-Mehrspieler mit Supabase

Ohne Konfiguration läuft das Spiel im **Offline-Modus**: Die zehn Mitspieler sind KI-Bots, alle Admin-Werkzeuge wirken lokal. Sobald ein Supabase-Projekt eingetragen ist, verbindet sich das Spiel automatisch; fällt die Verbindung aus, spielt es offline weiter und versucht es später erneut (Statusanzeige in der App „Online“).

1. Projekt auf [supabase.com](https://supabase.com) anlegen, unter *Authentication → Providers* **Anonymous sign-ins** aktivieren.
2. Admin-Konto anlegen (Authentication → Users → Add user), dessen E-Mail in [`supabase/setup.sql`](supabase/setup.sql) im Block „ADMIN-KONTO“ eintragen und das Skript im SQL-Editor ausführen (mehrfach ausführbar). Ausführlich: [`supabase/ADMIN-ANLEITUNG.md`](supabase/ADMIN-ANLEITUNG.md).
3. *Project Settings → API*: **Project URL** (`SUPABASE_URL`) und **anon public key** (`SUPABASE_ANON_KEY`) eintragen – wahlweise
   - im Spiel: Handy → App **Online**,
   - in `dist/pwa/config.js` (bzw. `public/config.js` vor dem Build),
   - oder beim Build: `SUPABASE_URL=… SUPABASE_ANON_KEY=… npm run build`.

   Den geheimen `service_role`-Schlüssel nie ins Spiel eintragen.

Das Skript legt an: Cloud-Spielstände (`saves`), Spielerstatistik mit **Anti-Cheat-Trigger** (`player_stats` → `suspicions` bei Sprüngen > 250.000 € oder > 50.000 Follower in 10 Minuten), **globale Wahlen** (`elections`, `candidates`, `votes`, RPCs `run_for_office`, `cast_vote`, `open_election`, `close_elections`), **Adminrechte** (`admins`, RPC `claim_admin` mit bcrypt-Hash und Brute-Force-Sperre), Admin-Ereignisse (`admin_events`), Server-Zustand (`server_state`: Wartung, Eilmeldung, Wetter, Ereignis), Verwarnungen, Bans, Klipp-Beiträge und Trends, Support-Tickets mit Chat. Alle Tabellen haben Row Level Security; nur Admins dürfen Ereignisse senden, Bans setzen oder den Server-Zustand ändern. Echtzeit-Positionen laufen über Realtime-Channels (Presence + Broadcast), Admin-Ereignisse und Tickets über `postgres_changes`.

**Die zehn Live-Admin-Werkzeuge** (Pause → Admin-Konsole → „Live-Werkzeuge“, oder das grüne Schild-Symbol im Spiel, wenn du als Admin angemeldet bist):

| # | Werkzeug | Offline (KI-Mitspieler) | Online (alle Spieler) |
| --- | --- | --- | --- |
| 1 | Ghost-Modus | unsichtbar, durch Wände gehen | keine Position an den Server |
| 2 | Breaking News | Laufband + News | `server_state.news` + Ereignis an alle |
| 3 | Admin-Polizei | Live-Radar, Zuschauerkamera, rote Warnung mit Alarm und Zähler, Freeze, Kick, Bann | dasselbe für Online-Spieler (`warnings`, `bans`) |
| 4 | Belohnungen | Geld, Follower, Baumaterial an einzelne oder alle | Ereignis `reward` |
| 5 | Teleport | zu jedem Gebäude oder Spieler | Positionen aus den Realtime-Channels |
| 6 | Anti-Cheat | rote Markierung bei Geld-/Follower-Sprüngen | `suspicions` (Datenbank-Trigger) |
| 7 | Wetter & Ereignisse | Regen, Gewitter, Schnee, Nebel; Stadtfest, Krise, Demo, Stromausfall | `server_state.weather/event` |
| 8 | Klipp-Zensur & Trends | Videos löschen, Hashtags/Themen in die Trends | `klipp_posts.deleted`, `trends` |
| 9 | Support-Chat | Tickets (App „Support“) beantworten | `tickets`, `ticket_messages` live |
| 10 | Wartungsmodus | Countdown, automatisches Speichern, Sperre | `server_state.maintenance` |

Prüfen lässt sich das Skript lokal mit PostgreSQL 16: `tools/sql-test.sh` (Supabase-Ersatzschema in `tools/supabase-stub.sql`).

`tools/online-test.sh` startet PostgreSQL mit `supabase/setup.sql`, einen lokalen Supabase-Ersatz (`tools/supabase-mock.mjs`: Auth, REST mit Row Level Security, Realtime mit Presence, Broadcast und `postgres_changes`) und zwei Browser-„Geräte“: Spieler A und Admin B. Geprüft werden Anmeldung, Presence, Live-Positionen, Cloud-Spielstand, Adminrechte per Passwort, rote Warnung mit Alarm auf Gerät A, Zuschauerkamera, Teleport, Eilmeldung, Belohnung, Wetter/Stadtfest, globale Wahl (inkl. Sperre doppelter Stimmen), Support-Chat, Anti-Cheat-Trigger, Klipp-Zensur und Trends, Freeze, Ghost-Modus, Wartung mit Cloud-Sicherung, Kick, Bann und der Offline-Fallback. Der Ersatz dient nur zum Testen; im Betrieb verbindet sich das Spiel mit deinem echten Supabase-Projekt.

---

## Tests

```bash
node tools/sim.mjs 6 300          # 6 Durchläufe × 300 Spieltage mit Zufallsaktionen auf allen Rängen
node tools/features-test.mjs      # neue Systeme ohne Browser (Renovierung, Autos, Dialoge, Presse, Dynastie, Netzwerk, Admin)
node tools/life-test.mjs          # Lebenssimulation: Biografie, Alterung, Berufe, Dating, Läden, Fahrschule, Bedürfnisse
node tools/extras-test.mjs        # Kleidung, Haustiere, Märkte, Imperium, Polizei, Rivale, Medien, Politik, Erfolge
node tools/story-test.mjs         # Hauptaufträge: alle 20 Aufträge, Schritte, Gespräche, Belohnungen, Schnell-Bonus
node tools/carlife-test.mjs       # Tank, Tanken/Laden, Pannendienst, Waschen, Tuning, Blitzer, Punkte, Fahrverbot, Taxi
node tools/story-ui.mjs           # Browser: Hauptauftrag „Ein Neuanfang“ zu Fuß und mit dem Auto spielen
node tools/carlife-ui.mjs         # Browser: Tankstelle, Waschanlage, Blitzer, Panne, Taxi-Fahrt, Tuning im Autohaus
node tools/station-shots.mjs      # Fotos: Tankstelle, Ladesäule, Waschanlage, Blitzer, Nacht
node tools/fahrschule-ui.mjs      # Browser: Theorieprüfung, Fahrstunde und Praxisprüfung in 3D
node tools/needs-ui.mjs           # Browser: Prolog, Navigationspfeil, Haltestelle, Bus, Taxi, Bäckerei
node tools/extras-ui.mjs          # Browser: neue Handy-Apps, Hund und Leibwächter in 3D, Selfie
npm run build && npm test         # Browser: Rauchtest (Handy), 3D-Test, Funktions-Test (Fahren, Minispiele, Live-Admin)
tools/sql-test.sh                 # Supabase-SQL gegen lokales PostgreSQL 16
tools/online-test.sh              # Online mit zwei Browser-Geräten gegen lokalen Supabase-Ersatz (echtes SQL)
```
