// =====================================================================
//  Hauptaufträge (2.2): je Kapitel zwei kleine Geschichten in der Stadt.
//  Jeder Auftrag besteht aus Schritten:
//   go   – zu einem Ort gehen oder fahren (fast = Bonus, wenn man schnell da ist)
//   talk – vor Ort ein Gespräch führen und eine Entscheidung treffen
//  Belohnung gibt es am Ende des Auftrags. Die Aufträge sind kein Muss für
//  die Beförderung, helfen aber bei Erfahrung, Ansehen, Netzwerk & Co.
//  Spieleentwickler: Niyadim
// =====================================================================
import { fx, log, addNews } from "./engine.js";
import { PLACE } from "./places.js";

const W = (alter) => ({ gender: "w", alter });
const M = (alter) => ({ gender: "m", alter });

// Kapitel = Rang (0 = Ganz unten … 9 = Staatsoberhaupt)
export const STORY = [
  [
    {
      id: "neuanfang",
      title: "Ein Neuanfang",
      intro: "Bei der Tafel im Discounter gibt es Essen – und Menschen, die zusammenhalten.",
      reward: { geld: 20, netzwerk: 3, psyche: 5 },
      stages: [
        { k: "go", text: "Geh zur Tafel im Discounter", target: "markt" },
        {
          k: "talk", text: "Mit Renate von der Tafel sprechen", target: "markt",
          who: { name: "Renate Vogel", role: "Ehrenamtliche bei der Tafel, 61 Jahre", voice: W(61) },
          say: "Neu hier? Jeden Dienstag verteilen wir Lebensmittel. Und ehrlich gesagt: Wir suchen auch Leute, die mit anpacken.",
          opts: [
            { l: "Ich helfe gern mit.", r: "Wunderbar! Dann bring gleich diese Kiste zum Kiosk am Park – die warten schon.", eff: { netzwerk: 3, psyche: 4, karma: 3 } },
            { l: "Ich brauche gerade selbst Hilfe.", r: "Dafür sind wir da, Kopf hoch. Hier ist eine Tüte für dich – und bring bitte die Kiste zum Kiosk, ja?", eff: { vorrat: 4, psyche: 2 } },
          ],
        },
        { k: "go", text: "Bring die Kiste zum Kiosk am Park", target: "kiosk", fast: 150 },
      ],
      done: "Der Kioskbesitzer bedankt sich. Renate schreibt dir: „Du bist immer willkommen.“",
    },
    {
      id: "beratung",
      title: "Der Termin beim Berater",
      intro: "Das Jobcenter lädt dich zu einem Beratungsgespräch ein.",
      reward: { bildung: 2, ansehen: 2, erfahrung: 1 },
      stages: [
        { k: "go", text: "Geh zum Jobcenter", target: "jobcenter" },
        {
          k: "talk", text: "Mit deinem Berater sprechen", target: "jobcenter",
          who: { name: "Daniel Okafor", role: "Berater im Jobcenter, 44 Jahre", voice: M(44) },
          say: "Schön, dass Sie da sind. Ich sehe zwei Wege für Sie: einen Kurs an der Volkshochschule – oder wir suchen sofort einen Minijob. Was passt besser?",
          opts: [
            { l: "Ich will erst etwas lernen.", r: "Gute Entscheidung. Bildung öffnet Türen – im Rathaus schauen sie genau darauf.", eff: { bildung: 2 } },
            { l: "Ich will sofort arbeiten.", r: "Respekt. Schauen Sie an den Stellenaushang – da hängt jeden Tag etwas Neues.", eff: { netzwerk: 2, ansehen: 1 } },
          ],
        },
      ],
      done: "Herr Okafor gibt dir seine Karte: „Melden Sie sich, wenn Sie Hilfe brauchen.“",
    },
  ],
  [
    {
      id: "inventur",
      title: "Inventur im Getränkemarkt",
      intro: "Einmal im Jahr wird jede Kiste gezählt – und der Chef schaut genau hin.",
      reward: { geld: 40, erfahrung: 3, ansehen: 1 },
      stages: [
        { k: "go", text: "Geh zum Getränkemarkt", target: "getraenke" },
        {
          k: "talk", text: "Mit Chef Brandt über die Inventur sprechen", target: "getraenke",
          who: { name: "Holger Brandt", role: "Marktleiter Kessel-Quelle, 52 Jahre", voice: M(52) },
          say: "Heute ist Inventur. 400 Kisten. Zählst du jede einzeln – oder schätzt du schnell, damit wir früher Feierabend haben?",
          opts: [
            { l: "Ich zähle jede Kiste.", r: "So mag ich das. Genau ist besser als schnell.", eff: { erfahrung: 2, ansehen: 2, stress: 4 } },
            { l: "Schätzen reicht doch.", r: "Hm. Na gut … aber wenn die Zahlen nicht stimmen, reden wir.", eff: { energie: 4, karma: -2 } },
          ],
        },
        { k: "go", text: "Bring die Tageskasse zur Sparkasse", target: "sparkasse", fast: 150 },
      ],
      done: "Die Kasse stimmt auf den Cent. Brandt legt dir 40 € Prämie hin.",
    },
    {
      id: "stammtisch",
      title: "Gerüchte am Stammtisch",
      intro: "Im Gasthaus erfährt man mehr als in jeder Zeitung.",
      reward: { netzwerk: 4, erfahrung: 2 },
      stages: [
        { k: "go", text: "Geh ins Gasthaus Goldener Hirsch", target: "kneipe" },
        {
          k: "talk", text: "Mit Wirt Jupp plaudern", target: "kneipe",
          who: { name: "Jupp Hartmann", role: "Wirt im Goldenen Hirsch, 63 Jahre", voice: M(63) },
          say: "Hast du's schon gehört? Im Rathaus suchen sie einen Praktikanten. Der Bürgermeister trinkt hier jeden Freitag sein Bier …",
          opts: [
            { l: "Kannst du mich empfehlen?", r: "Für dich lege ich ein gutes Wort ein. Aber bewerben musst du dich schon selbst!", eff: { netzwerk: 4 } },
            { l: "Ich schaffe das auch ohne Beziehungen.", r: "Ha! So einer gefällt mir. Dann zeig's ihnen.", eff: { ansehen: 2, bildung: 1 } },
          ],
        },
        { k: "go", text: "Sieh dir das Rathaus von innen an", target: "rathaus" },
      ],
      done: "Am Schwarzen Brett im Rathaus hängt die Praktikumsstelle. Jetzt weißt du, wo du hinwillst.",
    },
  ],
  [
    {
      id: "akte",
      title: "Die verschwundene Akte",
      intro: "Die Bauakte „Mühlenweg“ ist weg – und morgen tagt der Bauausschuss.",
      reward: { erfahrung: 4, ansehen: 3 },
      stages: [
        {
          k: "talk", text: "Mit Amtsleiterin Dr. Lindner sprechen", target: "rathaus",
          who: { name: "Dr. Karin Lindner", role: "Amtsleiterin im Rathaus, 55 Jahre", voice: W(55) },
          say: "Die Bauakte Mühlenweg ist verschwunden. Zuletzt hatte sie jemand von der Zeitung zur Einsicht. Können Sie das klären – diskret?",
          opts: [
            { l: "Ich kümmere mich sofort darum.", r: "Danke. Und bitte: kein Wort zu viel.", eff: { erfahrung: 1 } },
            { l: "Warum ich? Ich bin nur Praktikant.", r: "Genau deshalb. Sie fallen nicht auf. Ich verlasse mich auf Sie.", eff: { stress: 3, netzwerk: 1 } },
          ],
        },
        { k: "go", text: "Fahr oder geh zur Redaktion", target: "presse", fast: 150 },
        {
          k: "talk", text: "Mit Journalist Tim Becker reden", target: "presse",
          who: { name: "Tim Becker", role: "Reporter beim Tagesblatt, 34 Jahre", voice: M(34) },
          say: "Die Akte? Ja, die liegt hier. Spannend, was da drinsteht … Was bekomme ich, wenn ich sie zurückgebe?",
          opts: [
            { l: "Nichts. Sie gehört der Stadt.", r: "Schon gut, schon gut. Hier. Aber ich behalte Sie im Auge!", eff: { ansehen: 3, karma: 2 } },
            { l: "Ein Interview, wenn ich mal im Rat sitze.", r: "Abgemacht! Ich halte Sie beim Wort.", eff: { netzwerk: 3, beliebtheit: 2 } },
          ],
        },
        { k: "go", text: "Bring die Akte ins Rathaus zurück", target: "rathaus", fast: 150 },
      ],
      done: "Dr. Lindner atmet auf: „Das vergesse ich Ihnen nicht.“ Der Bauausschuss kann tagen.",
    },
    {
      id: "kaffee",
      title: "Kaffee für den Bürgermeister",
      intro: "Eine kleine Aufgabe – aber der Bürgermeister hat nur zehn Minuten Zeit.",
      reward: { erfahrung: 3, netzwerk: 3 },
      stages: [
        { k: "go", text: "Hol Kaffee und Brezeln an der Bäckerei", target: "baeckerei" },
        { k: "go", text: "Schnell zurück ins Rathaus", target: "rathaus", fast: 100 },
        {
          k: "talk", text: "Mit Bürgermeister Hoffmann sprechen", target: "rathaus",
          who: { name: "Frank Hoffmann", role: "Bürgermeister von Kesselbach, 58 Jahre", voice: M(58) },
          say: "Ah, der Kaffee! Danke. Sagen Sie mal ehrlich – was würden Sie in Kesselbach als Erstes ändern?",
          opts: [
            { l: "Mehr Busse, die pünktlich fahren.", r: "Das höre ich oft. Vielleicht machen Sie ja eines Tages Politik daraus.", eff: { netzwerk: 2, ansehen: 2 } },
            { l: "Weniger Papierkram in den Ämtern.", r: "Ha! Da sagen Sie was. Ich unterschreibe heute schon 80 Formulare.", eff: { ansehen: 3 } },
            { l: "Mehr Angebote für junge Leute.", r: "Ein Jugendzentrum … ja, darüber sollten wir reden.", eff: { beliebtheit: 2, netzwerk: 1 } },
          ],
        },
      ],
      done: "Der Bürgermeister merkt sich deinen Namen. Im Rathaus spricht man über dich.",
    },
  ],
  [
    {
      id: "haertefall",
      title: "Ein schwerer Fall",
      intro: "Am Schalter steht eine Mutter, deren Antrag an einer fehlenden Seite gescheitert ist.",
      reward: { beliebtheit: 3, erfahrung: 3 },
      stages: [
        {
          k: "talk", text: "Mit Frau Krüger am Schalter sprechen", target: "jobcenter",
          who: { name: "Sandra Krüger", role: "Alleinerziehende Mutter, 31 Jahre", voice: W(31) },
          say: "Mein Antrag wurde abgelehnt, weil eine Seite gefehlt hat. Die Miete ist übermorgen fällig, und meine Tochter braucht einen Kitaplatz, damit ich arbeiten kann …",
          opts: [
            { l: "Ich prüfe das sofort persönlich.", r: "Wirklich? Danke … Sie sind die erste Person hier, die mir zuhört.", eff: { beliebtheit: 3, stress: 5, karma: 4 } },
            { l: "Regeln sind Regeln. Neuer Antrag.", r: "… Dann stehe ich wohl wieder ganz hinten in der Schlange.", eff: { erfahrung: 2, karma: -3 } },
          ],
        },
        { k: "go", text: "Frag an der Schule & VHS nach einem Kitaplatz", target: "vhs", fast: 180 },
        { k: "go", text: "Zurück zum Jobcenter", target: "jobcenter" },
      ],
      done: "Ab Montag hat Frau Krügers Tochter einen Platz in der Kita. Sie schreibt dir eine Dankeskarte.",
    },
    {
      id: "infostand",
      title: "Parteiluft schnuppern",
      intro: "Die Ortsgruppe braucht Hilfe am Infostand auf dem Marktplatz.",
      reward: { beliebtheit: 3, loyalitaet: 3, netzwerk: 2 },
      stages: [
        { k: "go", text: "Geh zum Parteihaus", target: "partei" },
        {
          k: "talk", text: "Mit Ortsvorsitzender Petra Schwarz sprechen", target: "partei",
          who: { name: "Petra Schwarz", role: "Vorsitzende der Ortsgruppe, 49 Jahre", voice: W(49) },
          say: "Wir brauchen frische Gesichter. Samstag haben wir einen Infostand auf dem Marktplatz. Bist du dabei?",
          opts: [
            { l: "Klar, ich bin dabei!", r: "Super! Flyer liegen schon bereit. Wir sehen uns am Marktplatz.", eff: { loyalitaet: 4, netzwerk: 2 } },
            { l: "Ich schaue mir das erst mal an.", r: "Auch gut. Komm einfach vorbei und hör zu.", eff: { loyalitaet: 1 } },
          ],
        },
        { k: "go", text: "Geh zum Infostand auf dem Marktplatz", target: "marktplatz", fast: 160 },
        {
          k: "talk", text: "Mit einem Bürger am Stand reden", target: "marktplatz",
          who: { name: "Murat Demir", role: "Busfahrer, 47 Jahre", voice: M(47) },
          say: "Und was wollt ihr eigentlich für Kesselbach tun? Versprechen hören wir jedes Jahr.",
          opts: [
            { l: "Bezahlbare Wohnungen bauen.", r: "Das wäre was. Meine Miete steigt jedes Jahr.", eff: { beliebtheit: 2 } },
            { l: "Sichere Straßen und mehr Licht im Park.", r: "Meine Frau traut sich abends nicht mehr raus. Ich höre zu.", eff: { beliebtheit: 2 } },
            { l: "Ehrlich: Ich lerne selbst noch.", r: "Na, wenigstens einer, der ehrlich ist. Viel Glück!", eff: { ansehen: 1, karma: 2 } },
          ],
        },
      ],
      done: "Am Abend klopft dir Petra auf die Schulter: „Du hast Talent für so etwas.“",
    },
  ],
  [
    {
      id: "schlagloch",
      title: "Schlagloch-Alarm",
      intro: "Die Bürger beschweren sich über kaputte Straßen. Fahr hin und sieh es dir selbst an.",
      reward: { erfahrung: 4, beliebtheit: 3 },
      stages: [
        {
          k: "talk", text: "Mit Bauamtsleiter Kowalski sprechen", target: "rathaus",
          who: { name: "Piotr Kowalski", role: "Leiter des Bauamts, 50 Jahre", voice: M(50) },
          say: "Am Bürgerpark und vorm Autohaus sind Schlaglöcher wie Krater. Fahren Sie doch mal selbst hin – mit dem Auto merkt man es am besten.",
          opts: [
            { l: "Ich fahre sofort los.", r: "Gut. Aber bitte langsam über die Löcher!", eff: { erfahrung: 1 } },
            { l: "Schicken Sie mir Fotos.", r: "Fotos lügen nicht, aber sie rütteln auch nicht. Fahren Sie hin!", eff: { stress: 2 } },
          ],
        },
        { k: "go", text: "Fahr zur Straße am Bürgerpark", target: "park", fast: 140 },
        { k: "go", text: "Fahr weiter zum Autohaus", target: "autohaus", fast: 140 },
        {
          k: "talk", text: "Kowalski Bericht erstatten", target: "rathaus",
          who: { name: "Piotr Kowalski", role: "Leiter des Bauamts, 50 Jahre", voice: M(50) },
          say: "Und? Lassen wir sofort reparieren – oder warten wir auf den nächsten Haushalt? Sofort kostet 80 000 Euro extra.",
          opts: [
            { l: "Sofort. Sicherheit geht vor.", r: "Ich rufe die Baufirma an. Die Leute werden sich freuen.", eff: { beliebtheit: 4, ansehen: 2 } },
            { l: "Nächstes Jahr. Wir müssen sparen.", r: "Vernünftig, aber die Beschwerden werden nicht weniger.", eff: { ansehen: 3, beliebtheit: -1 } },
          ],
        },
      ],
      done: "Das Tagesblatt titelt: „Stadtrat fährt Schlaglöcher selbst ab“.",
      news: "Stadtrat {name} fährt Kesselbachs Schlaglöcher selbst ab.",
    },
    {
      id: "sprechstunde",
      title: "Bürgersprechstunde",
      intro: "Einmal im Monat dürfen alle mit dir reden. Heute ist es so weit.",
      reward: { netzwerk: 3, beliebtheit: 3 },
      stages: [
        { k: "go", text: "Geh zur Sprechstunde ins Rathaus", target: "rathaus" },
        {
          k: "talk", text: "Frau Albers zuhören", target: "rathaus",
          who: { name: "Gerda Albers", role: "Rentnerin, 78 Jahre", voice: W(78) },
          say: "Die Bank vor meinem Haus ist weg! Da habe ich jeden Tag gesessen. Jetzt muss ich mit meinem Rollator stehen bleiben.",
          opts: [
            { l: "Ich kümmere mich darum.", r: "Ach, Sie sind ein Schatz. Ich backe Ihnen einen Kuchen!", eff: { beliebtheit: 3, karma: 2 } },
            { l: "Dafür ist das Grünflächenamt zuständig.", r: "Zuständig, zuständig … Immer ist jemand anderes zuständig.", eff: { erfahrung: 1, beliebtheit: -1 } },
          ],
        },
        { k: "go", text: "Erzähl der Redaktion von der Sprechstunde", target: "presse" },
        {
          k: "talk", text: "Mit Journalistin Mia Schulz sprechen", target: "presse",
          who: { name: "Mia Schulz", role: "Lokalreporterin, 29 Jahre", voice: W(29) },
          say: "Eine Bürgersprechstunde? Gibt es dazu eine Schlagzeile für morgen?",
          opts: [
            { l: "Ja: Ab jetzt jeden Monat.", r: "Das drucke ich. Mit Foto, wenn Sie wollen!", eff: { beliebtheit: 3, ansehen: 2 } },
            { l: "Keine Show. Das ist einfach meine Arbeit.", r: "Selten, dass ein Politiker das sagt. Ich schreibe es trotzdem.", eff: { ansehen: 2, karma: 2 } },
          ],
        },
      ],
      done: "Frau Albers hat wieder ihre Bank – und du einen Kuchen.",
    },
  ],
  [
    {
      id: "stadtfest",
      title: "Das Stadtfest",
      intro: "Ganz Kesselbach feiert – und du eröffnest das Fest.",
      reward: { beliebtheit: 5, ansehen: 3 },
      stages: [
        {
          k: "talk", text: "Mit Kulturamtsleiterin Yilmaz planen", target: "rathaus",
          who: { name: "Elif Yilmaz", role: "Leiterin des Kulturamts, 41 Jahre", voice: W(41) },
          say: "Das Stadtfest! Wer soll auftreten? Bands aus Kesselbach – oder holen wir einen bekannten Star? Der kostet aber richtig.",
          opts: [
            { l: "Bands aus Kesselbach!", r: "Die werden sich freuen. Und die Stadtkasse auch.", eff: { beliebtheit: 3, karma: 1 } },
            { l: "Einen bekannten Star.", r: "Das wird voll! Hoffentlich fragt keiner nach den Kosten.", eff: { beliebtheit: 5, ansehen: -1 } },
          ],
        },
        { k: "go", text: "Eröffne das Fest auf dem Marktplatz", target: "marktplatz", fast: 160 },
        {
          k: "talk", text: "Die Eröffnungsrede halten", target: "marktplatz",
          who: { name: "Festbühne", role: "Hunderte Menschen schauen zu", voice: W(40) },
          say: "Das Mikrofon ist an. Alle warten auf dich. Womit beginnst du?",
          opts: [
            { l: "„Kesselbach, ihr seid großartig!“", r: "Jubel! Die Menge klatscht und ruft deinen Namen.", eff: { beliebtheit: 3 } },
            { l: "Ein Dank an alle Helferinnen und Helfer.", r: "Warmer Applaus. Die Ehrenamtlichen strahlen.", eff: { beliebtheit: 2, netzwerk: 2 } },
            { l: "Eine kurze Rede über die Zukunft der Stadt.", r: "Die Leute hören aufmerksam zu. Einige nicken.", eff: { ansehen: 3 } },
          ],
        },
      ],
      done: "Das Stadtfest war ein voller Erfolg. Im Tagesblatt: „Bestes Fest seit Jahren“.",
      news: "Stadtfest Kesselbach: Bürgermeister/in {name} eröffnet das beste Fest seit Jahren.",
    },
    {
      id: "fuhrpark",
      title: "Neue Autos für die Stadt",
      intro: "Der alte Fuhrpark der Stadtverwaltung qualmt. Zeit für etwas Neues.",
      reward: { erfahrung: 4, ansehen: 3 },
      stages: [
        { k: "go", text: "Fahr zum Autohaus", target: "autohaus", fast: 150 },
        {
          k: "talk", text: "Mit Verkaufsleiter Nordmann verhandeln", target: "autohaus",
          who: { name: "Lars Nordmann", role: "Verkaufsleiter im Autohaus, 46 Jahre", voice: M(46) },
          say: "Zwölf Wagen für die Stadt? Ich mache Ihnen ein Angebot: zwölf Volta Pfeil E – elektrisch, leise, modern. Oder günstige Gebrauchte.",
          opts: [
            { l: "Elektroautos für alle Ämter.", r: "Eine gute Wahl. Kesselbach fährt bald leise!", eff: { beliebtheit: 2, ansehen: 2 } },
            { l: "Gebrauchte. Wir müssen sparen.", r: "Verstehe. Die laufen auch noch ein paar Jahre.", eff: { ansehen: 2 } },
            { l: "Weniger Autos, mehr Dienstfahrräder.", r: "Fahrräder? … Na gut, die verkaufen wir auch.", eff: { beliebtheit: 3, gesundheit: 2 } },
          ],
        },
        { k: "go", text: "Bring den Vertrag ins Rathaus", target: "rathaus", fast: 150 },
      ],
      done: "Der Stadtrat stimmt dem Kauf zu. Die neuen Dienstwagen kommen nächsten Monat.",
    },
  ],
  [
    {
      id: "ersterede",
      title: "Die erste Rede",
      intro: "Zum ersten Mal sprichst du im Bundestag. Das ganze Land kann zuschauen.",
      reward: { ansehen: 4, netzwerk: 3 },
      stages: [
        { k: "go", text: "Geh in den Bundestag", target: "bundestag" },
        {
          k: "talk", text: "Mit Fraktionskollege Dr. Albrecht sprechen", target: "bundestag",
          who: { name: "Dr. Jens Albrecht", role: "Fraktionskollege, 60 Jahre", voice: M(60) },
          say: "Ihre erste Rede! Hier ist der Text der Fraktion – sicher und erprobt. Oder wollen Sie frei reden? Das kann gut gehen … oder schiefgehen.",
          opts: [
            { l: "Ich nehme den Text der Fraktion.", r: "Klug. Die Fraktion wird es Ihnen danken.", eff: { loyalitaet: 4 } },
            { l: "Ich rede frei und ehrlich.", r: "Mutig! Dann zeigen Sie mal, was Sie können.", eff: { beliebtheit: 3, ansehen: 2, loyalitaet: -1 } },
          ],
        },
        { k: "go", text: "Gib der Redaktion ein Interview", target: "presse", fast: 160 },
      ],
      done: "Deine Rede läuft in den Nachrichten. Zum ersten Mal kennt man dich über Kesselbach hinaus.",
      news: "Erste Rede im Bundestag: {name} überzeugt viele Zuschauer.",
    },
    {
      id: "ausschuss",
      title: "Der Verkehrsausschuss",
      intro: "Der Ausschuss soll über Elektroautos entscheiden. Du sollst einen Bericht schreiben.",
      reward: { erfahrung: 4, ansehen: 2, netzwerk: 2 },
      stages: [
        {
          k: "talk", text: "Mit Staatssekretärin Brandner sprechen", target: "ministerien",
          who: { name: "Claudia Brandner", role: "Staatssekretärin für Verkehr, 52 Jahre", voice: W(52) },
          say: "Wir brauchen jemanden, der sich mit Autos auskennt. Testen Sie ein Elektroauto und schreiben Sie uns einen ehrlichen Bericht.",
          opts: [
            { l: "Gern – ich mache eine Probefahrt.", r: "Perfekt. Das Autohaus weiß Bescheid.", eff: { erfahrung: 1 } },
            { l: "Ist das nicht Aufgabe der Fachleute?", r: "Die Fachleute haben noch nie selbst getankt – oder geladen. Fahren Sie!", eff: { stress: 2 } },
          ],
        },
        { k: "go", text: "Fahr zur Probefahrt ins Autohaus", target: "autohaus", fast: 150 },
        { k: "go", text: "Bring den Bericht in den Bundestag", target: "bundestag", fast: 150 },
      ],
      done: "Dein Bericht wird im Ausschuss gelobt: „Praktisch, ehrlich, verständlich.“",
    },
  ],
  [
    {
      id: "krisensitzung",
      title: "Krisensitzung",
      intro: "Hochwasserwarnung im Süden. Jede Minute zählt.",
      reward: { ansehen: 5, beliebtheit: 3 },
      stages: [
        {
          k: "talk", text: "Mit Büroleiter Falk sprechen", target: "ministerien",
          who: { name: "Martin Falk", role: "Dein Büroleiter, 45 Jahre", voice: M(45) },
          say: "Hochwasserwarnung! Der Krisenstab tagt im Präsidialamt – Sie müssen sofort hin. Ihr Dienstwagen steht bereit!",
          opts: [
            { l: "Ich fahre sofort.", r: "Ich gebe Bescheid, dass Sie unterwegs sind.", eff: { stress: 3 } },
            { l: "Schicken Sie mir alle Daten aufs Handy.", r: "Schon unterwegs. Fahren Sie trotzdem schnell!", eff: { erfahrung: 1, stress: 2 } },
          ],
        },
        { k: "go", text: "Fahr schnell zum Präsidialamt", target: "praesidialamt", fast: 120 },
        {
          k: "talk", text: "Im Krisenstab entscheiden", target: "praesidialamt",
          who: { name: "Generalin Anja Weber", role: "Leiterin des Krisenstabs, 57 Jahre", voice: W(57) },
          say: "Die Deiche halten vielleicht noch zwölf Stunden. Schicken wir die Bundeswehr zum Helfen – oder reichen Feuerwehr und Technisches Hilfswerk?",
          opts: [
            { l: "Alle Kräfte schicken. Sofort.", r: "Verstanden. In zwei Stunden sind die ersten Helfer da.", eff: { beliebtheit: 4, ansehen: 2, stress: 4 } },
            { l: "Erst Feuerwehr und Hilfswerk.", r: "Gut. Wir halten die Bundeswehr in Bereitschaft.", eff: { ansehen: 3 } },
          ],
        },
      ],
      done: "Die Deiche halten. Niemand wurde verletzt. Das Land spricht über deine schnelle Reaktion.",
      news: "Hochwasser im Süden: Ministerin/Minister {name} reagiert schnell – Deiche halten.",
    },
    {
      id: "lobbyist",
      title: "Der Lobbyist",
      intro: "Ein freundlicher Herr will dich auf ein Bier einladen. Freundlich – oder gefährlich?",
      reward: { erfahrung: 4 },
      stages: [
        { k: "go", text: "Treffe den Unbekannten im Gasthaus", target: "kneipe" },
        {
          k: "talk", text: "Mit Herrn Kessler sprechen", target: "kneipe",
          who: { name: "Robert Kessler", role: "Berater einer Baufirma, 54 Jahre", voice: M(54) },
          say: "Herr Minister, Frau Ministerin – ich will gar nicht lange reden. Ein kleiner Umschlag für eine kleine Änderung im Baugesetz. Niemand erfährt davon.",
          opts: [
            { l: "Nein. Und das Gespräch ist beendet.", r: "Schade. Sie werden es noch bereuen … oder auch nicht.", eff: { karma: 5, ansehen: 2 } },
            { l: "Ich höre zu …", r: "Wusste ich doch, dass wir uns verstehen. Hier, 2 000 Euro – nur der Anfang.", eff: { geld: 2000, korruption: 8, verdacht: 6, karma: -6 } },
          ],
        },
        { k: "go", text: "Zurück ins Ministerium", target: "ministerien" },
      ],
      done: "Du sitzt wieder an deinem Schreibtisch. Ob das Gespräch noch Folgen hat?",
    },
  ],
  [
    {
      id: "staatsbesuch",
      title: "Staatsbesuch aus Norland",
      intro: "Der Präsident von Norland kommt zu Besuch. Du empfängst ihn persönlich.",
      reward: { ansehen: 5, netzwerk: 4 },
      stages: [
        {
          k: "talk", text: "Mit Protokollchefin von Arnim sprechen", target: "bundestag",
          who: { name: "Henriette von Arnim", role: "Chefin des Protokolls, 59 Jahre", voice: W(59) },
          say: "Präsident Lund aus Norland landet gleich. Er erwartet Sie im Präsidialamt. Bitte pünktlich – das gehört sich so.",
          opts: [
            { l: "Ich bin gleich da.", r: "Sehr gut. Die Ehrengarde steht bereit.", eff: { erfahrung: 1 } },
            { l: "Worüber will er sprechen?", r: "Handel und Klima. Und er mag Fußball.", eff: { bildung: 1 } },
          ],
        },
        { k: "go", text: "Fahr pünktlich zum Präsidialamt", target: "praesidialamt", fast: 120 },
        {
          k: "talk", text: "Präsident Lund begrüßen", target: "praesidialamt",
          who: { name: "Präsident Erik Lund", role: "Staatsoberhaupt von Norland, 62 Jahre", voice: M(62) },
          say: "Danke für den herzlichen Empfang! Was ist Ihnen für unsere beiden Länder am wichtigsten?",
          opts: [
            { l: "Mehr Handel und neue Arbeitsplätze.", r: "Dann unterschreiben wir heute noch das Abkommen!", eff: { ansehen: 3, netzwerk: 2 } },
            { l: "Gemeinsam etwas fürs Klima tun.", r: "Windkraft aus Norland für Ihr Land – eine schöne Idee.", eff: { beliebtheit: 3, ansehen: 1 } },
            { l: "Sind Sie eigentlich auch Fußballfan?", r: "(lacht) Und wie! Wir müssen unbedingt zusammen ein Spiel schauen.", eff: { netzwerk: 4, psyche: 3 } },
          ],
        },
      ],
      done: "Der Staatsbesuch war ein Erfolg. Die Bilder gehen um die Welt.",
      news: "Staatsbesuch: Präsident Lund aus Norland lobt {name} für den herzlichen Empfang.",
    },
    {
      id: "haushaltsnacht",
      title: "Die Haushaltsnacht",
      intro: "Bis Mitternacht muss der Haushalt stehen. Es fehlen drei Milliarden.",
      reward: { erfahrung: 5, ansehen: 2 },
      stages: [
        { k: "go", text: "Geh in die Ministerien", target: "ministerien" },
        {
          k: "talk", text: "Mit Finanzminister Roth verhandeln", target: "ministerien",
          who: { name: "Thomas Roth", role: "Finanzminister, 61 Jahre", voice: M(61) },
          say: "Drei Milliarden fehlen. Wir können sparen, neue Schulden machen – oder Steuern für Reiche erhöhen. Sie entscheiden.",
          opts: [
            { l: "Sparen – aber nicht bei Schulen.", r: "Schwierig, aber machbar. Wir streichen bei den Dienstreisen.", eff: { ansehen: 3 } },
            { l: "Neue Schulden. Investieren lohnt sich.", r: "Die Opposition wird toben. Aber gut.", eff: { beliebtheit: 2, ansehen: -1 } },
            { l: "Wer viel hat, gibt etwas mehr.", r: "Das wird Diskussionen geben … aber es ist gerecht.", eff: { beliebtheit: 3, loyalitaet: -1 } },
          ],
        },
        { k: "go", text: "Bring den Haushalt in den Bundestag", target: "bundestag", fast: 150 },
      ],
      done: "Um 23:58 Uhr steht der Haushalt. Müde, aber stolz gehst du nach Hause.",
    },
  ],
  [
    {
      id: "ansprache",
      title: "Ansprache an die Nation",
      intro: "Heute Abend sprichst du im Fernsehen zu allen Menschen im Land.",
      reward: { beliebtheit: 6, ansehen: 2 },
      stages: [
        { k: "go", text: "Geh ins Präsidialamt", target: "praesidialamt" },
        {
          k: "talk", text: "Mit Redenschreiberin Lea Kraus sprechen", target: "praesidialamt",
          who: { name: "Lea Kraus", role: "Deine Redenschreiberin, 36 Jahre", voice: W(36) },
          say: "Die Rede heute Abend. Worüber wollen Sie sprechen? Die Menschen hören genau hin.",
          opts: [
            { l: "Zusammenhalt in schweren Zeiten.", r: "Das berührt die Menschen. Ich schreibe etwas Warmes.", eff: { beliebtheit: 3 } },
            { l: "Mut zur Zukunft: Arbeit, Bildung, Technik.", r: "Optimistisch und klar. Gefällt mir.", eff: { ansehen: 3 } },
            { l: "Meine eigene Geschichte – von ganz unten.", r: "Das ist es. Echt und ehrlich. Das wird man nicht vergessen.", eff: { beliebtheit: 4, psyche: 3 } },
          ],
        },
        { k: "go", text: "Fahr zum Fernsehstudio in der Redaktion", target: "presse", fast: 150 },
      ],
      done: "Millionen Menschen sehen deine Rede. Am nächsten Morgen ist sie überall Gesprächsthema.",
      news: "Ansprache an die Nation: Millionen sehen die Rede von {name}.",
    },
    {
      id: "wurzeln",
      title: "Zurück zu den Wurzeln",
      intro: "Alles begann in Kesselbach. Zeit, die Menschen von früher zu besuchen.",
      reward: { psyche: 10, beliebtheit: 4, netzwerk: 3 },
      stages: [
        { k: "go", text: "Besuche das Jobcenter, in dem alles begann", target: "jobcenter" },
        {
          k: "talk", text: "Herrn Okafor wiedersehen", target: "jobcenter",
          who: { name: "Daniel Okafor", role: "Berater im Jobcenter", voice: M(50) },
          say: "Ich glaube es nicht! Sie standen hier einmal vor meinem Schreibtisch – und jetzt sind Sie Staatsoberhaupt. Wie fühlt sich das an?",
          opts: [
            { l: "Ohne Leute wie Sie wäre ich nicht hier.", r: "(gerührt) Das … das sage ich heute Abend meiner Frau.", eff: { psyche: 4, beliebtheit: 2 } },
            { l: "Unwirklich. Manchmal vermisse ich die einfachen Zeiten.", r: "Das verstehe ich. Aber das Land braucht Sie.", eff: { psyche: 3 } },
          ],
        },
        { k: "go", text: "Besuche die Tafel im Discounter", target: "markt" },
        {
          k: "talk", text: "Renate von der Tafel überraschen", target: "markt",
          who: { name: "Renate Vogel", role: "Ehrenamtliche bei der Tafel", voice: W(70) },
          say: "Na, so was! Hilfst du heute wieder beim Kistenpacken, oder bist du dafür jetzt zu wichtig?",
          opts: [
            { l: "Gib mir eine Kiste!", r: "Ha! Genau so habe ich dich in Erinnerung.", eff: { beliebtheit: 3, karma: 3 } },
            { l: "Ich spende der Tafel einen neuen Kühlwagen.", r: "Wirklich? Damit können wir doppelt so viele Menschen versorgen!", eff: { geld: -500, beliebtheit: 3, karma: 4 } },
          ],
        },
      ],
      done: "Ein Tag ohne Termine, nur mit Menschen. Du weißt wieder, warum du das alles machst.",
      news: "Überraschungsbesuch: Staatsoberhaupt {name} packt bei der Tafel Kesselbach mit an.",
    },
  ],
];

export const STORY_BY_ID = Object.fromEntries(STORY.flatMap((ch, rank) => ch.map((m) => [m.id, { ...m, rank }])));

const state = (p) => (p.story ||= { done: {}, st: {}, t: {} });
const peek = (p) => p.story || { done: {}, st: {}, t: {} };

// Aufträge erst als Erwachsene/r – und ganz unten erst nach dem ersten Behördengang (Bürgergeld oder Job)
export function storyOpen(g) {
  const p = g.player;
  if ((p.alter ?? 30) < 18) return false;
  if (p.rank === 0 && !p.job && (p.bg?.status || "none") === "none") return false;
  return true;
}

// Aufträge des aktuellen Kapitels mit Stand: done | active (mit Schritt) | locked
export function storyMissions(g) {
  const p = g.player;
  const S = peek(p);
  const list = STORY[p.rank] || [];
  let free = storyOpen(g);
  return list.map((m) => {
    if (S.done[m.id] != null) return { m, status: "done" };
    if (!free) return { m, status: "locked" };
    free = false; // der zweite Auftrag beginnt erst nach dem ersten
    const i = Math.min(S.st[m.id] || 0, m.stages.length - 1);
    return { m, status: "active", i, stage: m.stages[i] };
  });
}

const fmtSec = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} Minuten` : `${s} Sekunden`);

// wann ein Schritt zum ersten Mal angezeigt wurde (Startzeit des allerersten Schritts für den Schnell-Bonus)
const firstSeen = new Map();
// Schritte für die Hauptmission (Kapitel-Liste im HUD und im Handy)
export function storySteps(g) {
  const out = [];
  for (const x of storyMissions(g)) {
    if (x.status === "active" && !firstSeen.has(x.m.id + ":" + x.i)) firstSeen.set(x.m.id + ":" + x.i, Date.now());
    if (x.status === "done") out.push({ id: "story-" + x.m.id, text: `★ ${x.m.title}`, done: true, story: { mid: x.m.id } });
    else if (x.status === "active") {
      const s = x.stage;
      const hint = s.k === "talk" ? `Hauptauftrag · Gespräch ${PLACE[s.target] || "auf dem Marktplatz"}` : s.fast ? `Hauptauftrag · Bonus, wenn du in ${fmtSec(s.fast)} da bist – am schnellsten mit dem Auto` : `Hauptauftrag · ${x.m.intro}`;
      out.push({ id: "story-" + x.m.id, text: `★ ${x.m.title}: ${s.text}`, hint, done: false, target: s.target, story: { mid: x.m.id, stage: x.i, k: s.k, fast: s.fast || 0 }, stageNo: x.i + 1, stages: x.m.stages.length });
    }
  }
  return out;
}

// Nächster Schritt. fast = rechtzeitig angekommen. Liefert, was passiert ist (für Meldungen).
export function storyAdvance(g, mid, opts = {}) {
  const p = g.player;
  const m = STORY_BY_ID[mid];
  const S = state(p);
  if (!m || S.done[mid] != null) return null;
  const i = S.st[mid] || 0;
  const stage = m.stages[i];
  const out = [];
  let bonus = false;
  if (stage?.k === "go" && stage.fast && opts.fast) {
    bonus = true;
    fx(p, { geld: 25 + p.rank * 15, ansehen: 1 }, out, g);
  }
  S.st[mid] = i + 1;
  S.t[mid] = Date.now();
  if (S.st[mid] < m.stages.length) return { mid, title: m.title, finished: false, next: m.stages[S.st[mid]].text, bonus, out };
  S.done[mid] = g.day;
  delete S.st[mid];
  delete S.t[mid];
  fx(p, m.reward, out, g);
  log(g, "karriere", `Hauptauftrag erledigt: ${m.title}. ${m.done}`, "good");
  if (m.news) addNews(g, m.news.replace("{name}", `${p.vorname} ${p.nachname}`), "tagesblatt", "good", "player");
  return { mid, title: m.title, finished: true, text: m.done, bonus, out };
}

// Startzeit des aktuellen Schritts (für den Schnell-Bonus); null, wenn unbekannt
export function storyStageStart(p, mid) {
  return peek(p).t[mid] || firstSeen.get(mid + ":" + (peek(p).st[mid] || 0)) || null;
}

// Gesprächs-Skript für das Gesprächsfenster (who = { kind: "story", mid })
export function storyScript(g, who) {
  const x = storyMissions(g).find((y) => y.m.id === who.mid);
  if (!x || x.status !== "active" || x.stage.k !== "talk") return null;
  const s = x.stage;
  const nodes = {
    start: { say: s.say, options: s.opts.map((o) => ({ label: o.l, reply: o.r, eff: { me: o.eff }, next: "ende" })) },
    ende: { say: s.bye || "Danke. Bis bald!", end: true, mood: 1 },
  };
  return { who, name: s.who.name, role: `${s.who.role} · ★ ${x.m.title}`, nodes, voice: s.who.voice, story: true };
}

// Ist man am Ziel des Schritts? ws = Weltstatus ({ room, near, mode, wp }); focus = ob der Schritt verfolgt wird
export function storyArrived(step, ws, focus) {
  if (!step?.story || step.story.k !== "go" || !ws) return false;
  if (ws.room === step.target || ws.near === step.target) return true;
  // im Auto gibt es keinen Eingang: angekommen, wenn die Wegmarke (dieses Ziels) nah ist
  return !!focus && ws.mode === "drive" && ws.wp?.target === step.target && ws.wp.dist != null && ws.wp.dist < 16;
}
