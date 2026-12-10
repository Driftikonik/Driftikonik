// =====================================================================
//  Fahrschule Kesselbach (Stand 2026)
//  Klassen AM, A1, A, B, C, D mit Mindestalter, Kosten, Theorie (je
//  Klasse ein eigener Bogen mit 30 Fragen, Fehlerpunkte wie in der echten
//  Prüfung: bestanden bis 10 Fehlerpunkte, aber nicht zwei 5-Punkte-Fehler),
//  Fahrstunden mit gesprochenen Anweisungen und 3D-Praxisprüfung.
//  Spieleentwickler: Niyadim
// =====================================================================
import { fx, log } from "./engine.js";
import { lifeMark } from "./life.js";

export const CLASSES = {
  AM: { name: "Klasse AM", fahrzeug: "Roller (45 km/h)", minAge: 15, kosten: 600, stunden: 2, model: "roller", speed: 12.5, accel: 4, desc: "Mofa- und Rollerführerschein ab 15." },
  A1: { name: "Klasse A1", fahrzeug: "Leichtkraftrad (125 cm³)", minAge: 16, kosten: 1100, stunden: 3, model: "motorrad", speed: 22, accel: 7, desc: "Motorräder bis 125 cm³ und 11 kW ab 16." },
  A: { name: "Klasse A", fahrzeug: "Motorrad", minAge: 18, kosten: 1500, stunden: 3, model: "motorrad", speed: 30, accel: 9, desc: "Motorrad (mit 18 zunächst A2-Leistungsgrenze, ab 24 unbeschränkt)." },
  B: { name: "Klasse B", fahrzeug: "PKW", minAge: 17, kosten: 2400, stunden: 3, model: "pkw", speed: 26, accel: 6, desc: "Auto bis 3,5 t. Ab 17 begleitetes Fahren (BF17), allein ab 18." },
  C: { name: "Klasse C", fahrzeug: "LKW", minAge: 21, kosten: 3600, stunden: 3, model: "lkw", speed: 18, accel: 2.8, needs: "B", desc: "LKW über 3,5 t. Voraussetzung: Klasse B." },
  D: { name: "Klasse D", fahrzeug: "Linienbus", minAge: 24, kosten: 4900, stunden: 3, model: "bus", speed: 17, accel: 2.5, needs: "B", desc: "Bus mit mehr als 8 Fahrgastplätzen. Voraussetzung: Klasse B." },
};
export const CLASS_IDS = Object.keys(CLASSES);

// Frage: [Frage, [Antworten], richtige Antwort (Index), Fehlerpunkte]
const Q = (q, a, ok, pts) => ({ q, a, ok, pts });
// Grundstoff (für alle Klassen)
const GRUND = [
  Q("Wie verhalten Sie sich, wenn sich auf der Autobahn ein Stau bildet?", ["Rettungsgasse zwischen dem linken und den übrigen Fahrstreifen bilden", "Auf dem Standstreifen weiterfahren", "Erst eine Rettungsgasse bilden, wenn Blaulicht zu sehen ist"], 0, 4),
  Q("Wie hoch ist die zulässige Höchstgeschwindigkeit innerhalb geschlossener Ortschaften (ohne Schilder)?", ["30 km/h", "50 km/h", "60 km/h"], 1, 4),
  Q("Wie viel Promille Blutalkohol sind für Fahranfänger in der Probezeit und unter 21 Jahren erlaubt?", ["0,0 Promille", "0,3 Promille", "0,5 Promille"], 0, 5),
  Q("Ab welchem THC-Wert im Blutserum gilt seit 2024 für erfahrene Fahrer eine Ordnungswidrigkeit?", ["1,0 ng/ml", "3,5 ng/ml", "10 ng/ml"], 1, 4),
  Q("Was gilt für Fahranfänger in der Probezeit beim Cannabis-Konsum?", ["Absolutes Verbot vor und während der Fahrt", "Bis 3,5 ng/ml erlaubt", "Erlaubt, wenn man sich fit fühlt"], 0, 5),
  Q("Darf ein Handy während der Fahrt in der Hand gehalten werden, um eine Nachricht zu lesen?", ["Ja, wenn der Verkehr ruhig ist", "Nein, das ist verboten (100 € und 1 Punkt)", "Ja, an roten Ampeln mit laufendem Motor"], 1, 5),
  Q("Welcher Mindestabstand gilt beim Überholen von Radfahrern innerorts?", ["1 Meter", "1,5 Meter", "2 Meter"], 1, 4),
  Q("Welcher Mindestabstand gilt beim Überholen von Radfahrern außerorts?", ["1,5 Meter", "2 Meter", "3 Meter"], 1, 4),
  Q("An einer Kreuzung ohne Verkehrszeichen und Ampel gilt …", ["Rechts vor links", "Wer zuerst kommt, fährt zuerst", "Das größere Fahrzeug hat Vorrang"], 0, 5),
  Q("Wie verhalten Sie sich bei gelbem Ampellicht?", ["Gas geben, um noch durchzukommen", "Vor der Kreuzung anhalten, wenn das gefahrlos möglich ist", "Immer sofort scharf bremsen"], 1, 4),
  Q("Was bedeutet ein grüner Pfeil-Schild neben der roten Ampel?", ["Rechts abbiegen ohne Anhalten erlaubt", "Nach dem Anhalten darf rechts abgebogen werden, wenn niemand behindert wird", "Nur für Radfahrer"], 1, 4),
  Q("Ein Fahrzeug mit Blaulicht und Martinshorn nähert sich. Was tun Sie?", ["Sofort freie Bahn schaffen", "Weiterfahren, es hat keinen Vorrang", "Mitten auf der Fahrbahn anhalten"], 0, 5),
  Q("Wie errechnet sich der Anhalteweg?", ["Reaktionsweg plus Bremsweg", "Nur Bremsweg", "Bremsweg minus Reaktionsweg"], 0, 3),
  Q("Faustformel für den Reaktionsweg bei 50 km/h?", ["5 × 3 = 15 Meter", "50 × 2 = 100 Meter", "5 × 5 = 25 Meter"], 0, 3),
  Q("Welche Reifen brauchen Sie seit Oktober 2024 bei Glatteis und Schnee?", ["Reifen mit Alpine-Symbol (Bergpiktogramm mit Schneeflocke)", "Reine M+S-Reifen ohne Symbol genügen", "Sommerreifen mit 3 mm Profil"], 0, 4),
  Q("Ein Linienbus hält mit eingeschaltetem Warnblinklicht an einer Haltestelle. Wie dürfen Sie vorbeifahren?", ["Mit höchstens Schrittgeschwindigkeit", "Mit 30 km/h", "Gar nicht"], 0, 4),
  Q("Wie verhalten Sie sich an einem Fußgängerüberweg (Zebrastreifen)?", ["Fußgängern das Überqueren ermöglichen, notfalls warten", "Hupen und zügig weiterfahren", "Nur halten, wenn Kinder kommen"], 0, 4),
  Q("Wie lange dauert die Probezeit nach dem ersten Führerschein?", ["1 Jahr", "2 Jahre", "5 Jahre"], 1, 3),
  Q("Was sollten Sie aus Umweltschutzgründen beim längeren Warten tun?", ["Motor abstellen", "Motor laufen lassen, damit die Heizung arbeitet", "Mit Gasstößen den Motor warm halten"], 0, 2),
  Q("Wie fahren Sie besonders energiesparend?", ["Vorausschauend fahren und früh hochschalten bzw. rekuperieren", "Oft stark beschleunigen und bremsen", "Im niedrigen Gang hochtourig fahren"], 0, 2),
  Q("Ein Elektroauto fährt bei niedrigem Tempo fast lautlos. Worauf müssen Sie achten?", ["Fußgänger hören es schlecht – besonders aufmerksam sein", "Gar nicht, das Warngeräusch genügt immer", "Häufig hupen"], 0, 3),
  Q("Ein Abstandsregeltempomat (ACC) ist eingeschaltet. Wer ist verantwortlich?", ["Das Assistenzsystem", "Der Fahrzeughersteller", "Immer Sie als Fahrer/in"], 2, 4),
  Q("Der Spurhalteassistent warnt mehrfach. Was bedeutet das?", ["Sie sind möglicherweise müde oder abgelenkt – Pause machen", "Das System ist kaputt", "Sie sollten schneller fahren"], 0, 3),
  Q("Wie verhalten Sie sich, wenn Kinder am Fahrbahnrand spielen?", ["Bremsbereit und mit verminderter Geschwindigkeit vorbeifahren", "Hupen und normal weiterfahren", "Gas geben, um schnell vorbei zu sein"], 0, 5),
  Q("Was ist beim Einfahren auf die Autobahn richtig?", ["Auf dem Beschleunigungsstreifen zügig beschleunigen und in Lücken einfädeln", "Am Ende des Streifens anhalten", "Sofort auf den linken Fahrstreifen wechseln"], 0, 4),
  Q("Wann müssen Sie vor dem Abbiegen den Schulterblick machen?", ["Immer, um den toten Winkel zu prüfen", "Nur nachts", "Nur auf der Autobahn"], 0, 4),
  Q("Welche Kinder müssen im Auto in einem Kindersitz gesichert werden?", ["Kinder unter 12 Jahren, die kleiner als 150 cm sind", "Nur Babys", "Alle Kinder unter 16"], 0, 4),
  Q("Was ist bei Nebel mit Sichtweite unter 50 Metern vorgeschrieben?", ["Höchstens 50 km/h, Nebelschlussleuchte darf an", "Fernlicht einschalten", "Mindestens 80 km/h, um schnell durchzukommen"], 0, 4),
  Q("Wer muss eine Unfallstelle absichern?", ["Alle Unfallbeteiligten – Warnblinker, Warnweste, Warndreieck", "Nur die Polizei", "Niemand, man soll weiterfahren"], 0, 4),
  Q("Wie viele Punkte in Flensburg führen zum Entzug der Fahrerlaubnis?", ["4 Punkte", "8 Punkte", "18 Punkte"], 1, 3),
];
// Zusatzstoff je Klasse
const ZUSATZ = {
  AM: [
    Q("Wie schnell darf ein Fahrzeug der Klasse AM bauartbedingt höchstens fahren?", ["25 km/h", "45 km/h", "60 km/h"], 1, 4),
    Q("Darf ein Roller der Klasse AM auf der Autobahn fahren?", ["Ja, auf dem rechten Fahrstreifen", "Nein, Autobahnen sind tabu", "Nur bei wenig Verkehr"], 1, 4),
    Q("Muss beim Rollerfahren ein Schutzhelm getragen werden?", ["Ja, Helmpflicht", "Nur außerorts", "Nein"], 0, 5),
    Q("Wo fahren Sie mit dem Roller auf einer Straße mit Radweg?", ["Auf dem Radweg", "Auf der Fahrbahn", "Auf dem Gehweg"], 1, 3),
    Q("Darf mit dem Roller eine zweite Person mitgenommen werden?", ["Nur wenn das Fahrzeug für zwei zugelassen ist", "Immer", "Nie"], 0, 3),
    Q("Welche Kleidung ist beim Rollerfahren sinnvoll?", ["Feste Schutzkleidung, Handschuhe, helle Farben", "Kurze Hose und Sandalen", "Dunkle Kleidung bei Nacht"], 0, 2),
    Q("Wie verhalten Sie sich mit dem Roller bei Nässe in Kurven?", ["Früher bremsen und weniger Schräglage", "Stärker beschleunigen", "In der Kurve voll bremsen"], 0, 4),
    Q("Welches Kennzeichen braucht ein Roller der Klasse AM?", ["Ein Versicherungskennzeichen", "Kein Kennzeichen", "Ein Saisonkennzeichen ist Pflicht"], 0, 3),
    Q("Wie überholen Sie als Rollerfahrer eine Kolonne im Stau?", ["Gar nicht – im Stau einreihen", "Zwischen den Autos durchschlängeln", "Über den Gehweg"], 0, 4),
    Q("Was müssen Sie vor jeder Fahrt am Roller prüfen?", ["Licht, Bremsen und Reifen", "Nur den Tankinhalt", "Nichts, das macht die Werkstatt"], 0, 2),
  ],
  MOTO: [
    Q("Wohin richten Sie beim Kurvenfahren mit dem Motorrad den Blick?", ["Zum Kurvenausgang", "Auf das Vorderrad", "Auf die Mittellinie direkt vor dem Rad"], 0, 4),
    Q("Was bewirkt ABS beim Motorrad?", ["Es verhindert das Blockieren der Räder beim Bremsen", "Es verkürzt immer den Bremsweg auf Schotter", "Es ersetzt die Hinterradbremse"], 0, 3),
    Q("Welche Schutzkleidung ist beim Motorradfahren sinnvoll?", ["Helm, Protektorenjacke, Handschuhe, Stiefel", "Nur ein Helm", "Leichte Sommerkleidung"], 0, 3),
    Q("Wie sollte ein Mitfahrer sich in Kurven verhalten?", ["Mit dem Fahrer in die Kurve legen", "Gegen die Schräglage lehnen", "Aufstehen"], 0, 3),
    Q("Wie viel Leistung darf ein A1-Motorrad höchstens haben?", ["11 kW", "35 kW", "Unbegrenzt"], 0, 4),
    Q("Was ist beim Bremsen in Schräglage richtig?", ["Gefühlvoll bremsen oder das Motorrad vorher aufrichten", "Voll in die Vorderbremse greifen", "Nur die Kupplung ziehen"], 0, 4),
    Q("Was ist bei Fahrbahnmarkierungen bei Nässe zu beachten?", ["Sie sind besonders rutschig", "Sie bieten mehr Grip", "Man kann dort stärker bremsen"], 0, 3),
    Q("Wie stark darf die Leistung einer A2-Maschine höchstens sein?", ["35 kW", "11 kW", "70 kW"], 0, 3),
    Q("Wie verhalten Sie sich, wenn das Motorrad zu pendeln beginnt?", ["Lenker locker halten und Gas gefühlvoll wegnehmen", "Stark gegenlenken", "Vollgas geben"], 0, 4),
    Q("Warum ist beim Motorrad das Fahren mit Licht am Tag sinnvoll?", ["Bessere Sichtbarkeit für andere", "Es spart Kraftstoff", "Es ist verboten"], 0, 2),
    Q("Auf welcher Fahrbahnposition fahren Sie in einer Rechtskurve?", ["Eher Fahrbahnmitte, um frühe Einsicht zu haben", "Ganz rechts am Rand", "Auf der Gegenfahrbahn"], 0, 3),
    Q("Was gilt für das Mitnehmen eines Kindes auf dem Motorrad?", ["Ab 7 Jahren mit eigenem Sitz und Fußrasten", "Ab 2 Jahren auf dem Tank", "Nie erlaubt"], 0, 3),
  ],
  B: [
    Q("Welche Höchstgeschwindigkeit gilt für PKW außerorts auf Landstraßen?", ["80 km/h", "100 km/h", "120 km/h"], 1, 4),
    Q("Was bedeutet begleitetes Fahren ab 17 (BF17)?", ["Fahren nur mit eingetragener Begleitperson bis 18", "Allein fahren erlaubt, aber nur tagsüber", "Fahren nur auf Parkplätzen"], 0, 4),
    Q("Wie hoch ist die Richtgeschwindigkeit auf deutschen Autobahnen?", ["100 km/h", "130 km/h", "150 km/h"], 1, 3),
    Q("Was müssen Sie vor dem Laden eines Elektroautos an einer öffentlichen Ladesäule tun?", ["Fahrzeug abstellen, Kabel verbinden und Ladevorgang freigeben", "Motor laufen lassen", "Nichts, es lädt automatisch beim Vorbeifahren"], 0, 2),
    Q("Was macht ein Notbremsassistent?", ["Er warnt und bremst automatisch bei drohendem Auffahrunfall", "Er ersetzt die Bremse vollständig", "Er bremst nur auf der Autobahn"], 0, 3),
    Q("Wie hoch muss die Mindestprofiltiefe bei PKW-Reifen sein?", ["1,6 mm", "4 mm", "0,8 mm"], 0, 3),
    Q("Welcher Sicherheitsabstand ist außerorts eine gute Faustregel?", ["Halber Tacho in Metern", "Eine Wagenlänge", "Zehn Meter"], 0, 3),
    Q("Wo dürfen Sie nicht parken?", ["Vor Grundstückseinfahrten und 5 Meter vor Kreuzungen", "Auf gekennzeichneten Parkplätzen", "Am rechten Fahrbahnrand in Wohngebieten"], 0, 3),
    Q("Darf man mit einem PKW einen Anhänger ziehen?", ["Ja, bis 750 kg (größere nur mit B96/BE)", "Nein, nie", "Ja, unbegrenzt"], 0, 3),
    Q("Wann blenden Sie das Fernlicht ab?", ["Bei Gegenverkehr und wenn Sie dicht hinter jemandem fahren", "Nur in Ortschaften", "Nie"], 0, 3),
  ],
  C: [
    Q("Nach welcher Lenkzeit muss ein LKW-Fahrer spätestens eine Pause von 45 Minuten machen?", ["4,5 Stunden", "6 Stunden", "8 Stunden"], 0, 5),
    Q("Wie lange darf die tägliche Lenkzeit normalerweise höchstens sein?", ["9 Stunden (zweimal pro Woche 10)", "12 Stunden", "14 Stunden"], 0, 4),
    Q("Welche Höchstgeschwindigkeit gilt für LKW über 7,5 t außerorts?", ["60 km/h", "80 km/h", "100 km/h"], 0, 4),
    Q("Warum ist der Abbiegeassistent beim LKW so wichtig?", ["Er warnt vor Radfahrern und Fußgängern im toten Winkel", "Er lenkt automatisch", "Er spart Kraftstoff"], 0, 5),
    Q("Was zeichnet der digitale Fahrtenschreiber auf?", ["Lenk-, Ruhe- und Arbeitszeiten sowie Geschwindigkeit", "Nur den Kraftstoffverbrauch", "Die Musik im Radio"], 0, 3),
    Q("Wer ist für die Ladungssicherung verantwortlich?", ["Fahrer, Halter und Verlader", "Nur der Empfänger", "Niemand"], 0, 4),
    Q("Wann gilt auf der Autobahn ein Überholverbot für LKW über 3,5 t?", ["Wenn ein entsprechendes Zeichen steht", "Nie", "Immer im Sommer"], 0, 3),
    Q("Was ist beim Rechtsabbiegen mit dem LKW zu beachten?", ["Schrittgeschwindigkeit, Spiegel prüfen, notfalls Einweiser", "Schnell abbiegen, um niemanden aufzuhalten", "Nur den linken Spiegel nutzen"], 0, 5),
    Q("Wie lange muss die tägliche Ruhezeit normalerweise mindestens sein?", ["11 Stunden", "6 Stunden", "4 Stunden"], 0, 4),
    Q("Was müssen Sie bei langen Gefällstrecken mit dem LKW tun?", ["Dauerbremse (Retarder/Motorbremse) nutzen, Betriebsbremse schonen", "Im Leerlauf rollen", "Nur die Feststellbremse ziehen"], 0, 4),
  ],
  D: [
    Q("Welche Höchstgeschwindigkeit gilt für Linienbusse mit Fahrgästen außerorts (ohne Tempo-100-Zulassung)?", ["60 km/h", "80 km/h", "120 km/h"], 1, 4),
    Q("Wann dürfen Sie mit dem Bus von der Haltestelle abfahren?", ["Wenn Türen geschlossen sind und niemand gefährdet wird", "Sobald der Fahrplan es sagt", "Mit offenen Türen, wenn es eilig ist"], 0, 5),
    Q("Was müssen Sie bei stehenden Fahrgästen besonders beachten?", ["Sanft anfahren und bremsen", "Schnell durch Kurven fahren", "Nichts Besonderes"], 0, 4),
    Q("Wie helfen Sie einem Fahrgast im Rollstuhl beim Einstieg?", ["Bus absenken (Kneeling) und Rampe ausklappen", "Fahrgast stehen lassen", "Rollstuhl in den Kofferraum"], 0, 3),
    Q("Ein Fahrgast fühlt sich während der Fahrt unwohl. Was tun Sie?", ["Sicher anhalten und Erste Hilfe leisten bzw. Notruf wählen", "Weiterfahren bis zur Endhaltestelle", "Fahrgast aussteigen lassen und weiterfahren"], 0, 4),
    Q("Was gilt für die Lenkzeiten von Busfahrern im Linienverkehr bis 50 km?", ["Lenkzeitunterbrechungen nach Arbeitszeitgesetz und Fahrplan", "Keine Pausen nötig", "Nur eine Pause pro Woche"], 0, 3),
    Q("Wie verhalten Sie sich, wenn Kinder an der Haltestelle drängeln?", ["Besonders vorsichtig anfahren und Türbereich beobachten", "Hupen und losfahren", "Türen schnell schließen"], 0, 5),
    Q("Warum ist der Überhang des Busses beim Abbiegen gefährlich?", ["Das Heck schwenkt aus und kann Personen oder Masten treffen", "Er ist ungefährlich", "Er verbessert die Kurvenlage"], 0, 4),
    Q("Was müssen Sie vor Fahrtbeginn am Bus prüfen?", ["Bremsen, Türen, Notausstiege, Beleuchtung und Reifen", "Nur das Radio", "Nur den Kraftstoff"], 0, 3),
    Q("Darf ein Busfahrer während der Fahrt mit Fahrgästen diskutieren?", ["Nein, nur das Nötigste – die Aufmerksamkeit gilt dem Verkehr", "Ja, beliebig lange", "Ja, wenn er dabei telefoniert"], 0, 3),
  ],
};
// Prüfungsbogen: 20 Grundstoff-Fragen + 10 Zusatzstoff-Fragen. Wie in der echten Prüfung wird jeder
// Bogen gemischt (Bericht T1-27: vorher fester Bogen, die richtige Antwort stand fast immer oben).
// „bogen“ ist die Nummer des Bogens (fahrschule[cls].bogen); gleiche Nummer = gleicher Bogen,
// damit Anzeige und Auswertung übereinstimmen. Nach jedem Versuch gibt es einen neuen Bogen.
function seeded(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled(list, rnd) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
export const newBogen = () => 1 + Math.floor(Math.random() * 2147483646);
export function examSheet(cls, bogen = 0) {
  const clsNr = CLASS_IDS.indexOf(cls) + 1;
  const rnd = seeded(Math.imul(bogen || 1, 31) + clsNr * 7919);
  const grund = shuffled(GRUND, rnd).slice(0, 20);
  const pool = shuffled(cls === "A1" || cls === "A" ? ZUSATZ.MOTO : ZUSATZ[cls] || [], rnd).slice(0, 10);
  return [...grund, ...pool].map((x, i) => {
    // Antworten mischen, die richtige merkt sich ihren neuen Platz
    const order = shuffled(x.a.map((_, k) => k), rnd);
    return { ...x, a: order.map((k) => x.a[k]), ok: order.indexOf(x.ok), nr: i + 1 };
  });
}
export const QUESTION_COUNT = GRUND.length + Object.values(ZUSATZ).reduce((s, l) => s + l.length, 0);

// Auswertung wie in der echten Prüfung
export function gradeExam(cls, answers, bogen = 0) {
  const sheet = examSheet(cls, bogen);
  let punkte = 0, fuenfer = 0;
  const wrong = [];
  sheet.forEach((q, i) => {
    if (answers[i] !== q.ok) {
      punkte += q.pts;
      if (q.pts === 5) fuenfer++;
      wrong.push(i);
    }
  });
  const passed = punkte <= 10 && fuenfer < 2;
  return { punkte, fuenfer, wrong, passed, total: sheet.length };
}

// ---------------- Fortschritt ----------------
export const fsOf = (p, cls) => (p.fahrschule ||= {})[cls] || null;
export function classStatus(p, cls) {
  const C = CLASSES[cls];
  const s = fsOf(p, cls);
  if (p.licenses?.[cls]) return { done: true, step: "Führerschein vorhanden" };
  if ((p.alter ?? 30) < C.minAge) return { blocked: `Ab ${C.minAge} Jahren` };
  if (C.needs && !p.licenses?.[C.needs]) return { blocked: `Erst Klasse ${C.needs}` };
  if (!s) return { step: "anmelden" };
  if (!s.theorie) return { step: "theorie" };
  if (s.stunden < C.stunden) return { step: "stunde", left: C.stunden - s.stunden };
  return { step: "pruefung" };
}
export function register(g, cls) {
  const p = g.player;
  const C = CLASSES[cls];
  const st = classStatus(p, cls);
  if (st.blocked) return { error: st.blocked };
  if (st.done) return { error: "Du hast diesen Führerschein schon." };
  if (fsOf(p, cls)) return { error: "Schon angemeldet." };
  if (p.money < C.kosten) return { error: `Kosten ${C.kosten} € – zu wenig Geld.` };
  fx(p, { geld: -C.kosten }, null, g);
  p.fahrschule[cls] = { theorie: false, theorieVersuche: 0, stunden: 0, praxisVersuche: 0, since: g.day, bogen: newBogen() };
  log(g, "leben", `Angemeldet in der Fahrschule Kesselbach: ${C.name} (${C.kosten} €).`, "neutral");
  return { ok: true };
}
// Theorie üben (kostenloser Übungsbogen, auch ohne Anmeldung): Energie gegen Bildung,
// zählt für die Lebens-Mission „Führerschein“
export function practiceTheory(g, cls) {
  const p = g.player;
  const st = classStatus(p, cls);
  if (st.blocked) return { error: st.blocked };
  if (st.done) return { error: "Du hast diesen Führerschein schon." };
  if ((p.energie ?? 100) < 8) return { error: "Zu müde zum Lernen." };
  const out = [];
  fx(p, { energie: -8, bildung: 0.6, stress: 1 }, out, g);
  const s = fsOf(p, cls);
  if (s) s.geuebt = (s.geuebt || 0) + 1;
  lifeMark(g, "fahrschule");
  return { ok: true, deltas: out };
}
export function submitTheory(g, cls, answers) {
  const p = g.player;
  const s = fsOf(p, cls);
  if (!s) return { error: "Erst anmelden." };
  const r = gradeExam(cls, answers, s.bogen || 0);
  s.theorieVersuche++;
  s.bogen = newBogen(); // nächster Versuch: neuer Bogen
  lifeMark(g, "fahrschule");
  if (r.passed) s.theorie = true;
  else if (s.theorieVersuche > 1) fx(p, { geld: -22 }, null, g); // Wiederholungsgebühr
  log(g, "leben", `Theorieprüfung ${CLASSES[cls].name}: ${r.passed ? "bestanden" : "nicht bestanden"} (${r.punkte} Fehlerpunkte).`, r.passed ? "good" : "bad");
  return r;
}
// Ergebnis einer Fahrstunde oder der Praxisprüfung (aus der 3D-Fahrt)
export function finishDrive(g, cls, exam, result) {
  const p = g.player;
  const s = fsOf(p, cls);
  if (!s) return { error: "Nicht angemeldet." };
  const serious = result.faults.filter((f) => f.serious).length;
  const minor = result.faults.length - serious;
  fx(p, { energie: -6, stress: exam ? 3 : 1 }, null, g);
  lifeMark(g, "fahrschule");
  if (!exam) {
    if (result.completed) s.stunden++;
    return { lesson: true, completed: result.completed, stunden: s.stunden, serious, minor };
  }
  s.praxisVersuche++;
  const passed = result.completed && serious === 0 && minor <= 2;
  if (passed) {
    p.licenses ||= {};
    p.licenses[cls] = true;
    if (cls === "A") p.licenses.A1 = true;
    lifeMark(g, "fuehrerschein");
    fx(p, { psyche: 8, ansehen: 1 }, null, g);
  } else fx(p, { geld: -120, stress: 5 }, null, g);
  log(g, "leben", `Praktische Prüfung ${CLASSES[cls].name}: ${passed ? "bestanden – Führerschein!" : "nicht bestanden"} (${serious} schwere, ${minor} leichte Fehler).`, passed ? "good" : "bad");
  return { exam: true, passed, serious, minor };
}

// ---------------- Routen für Fahrstunde und Prüfung ----------------
// Punkte auf den Straßen von Kesselbach; Abbiege-Anweisungen werden daraus berechnet
export const ROUTES = {
  start: { x: 50, z: 40, ry: -Math.PI / 2 },
  lesson: [[36, 40], [36, 0], [0, 0], [0, 40], [24, 40]],
  exam: [[36, 40], [36, 0], [36, -36], [0, -36], [0, 0], [-36, 0], [-36, 40], [-8, 40]],
};
// Anweisung an einem Punkt: links/rechts/geradeaus aus der Fahrtrichtung
export function turnAt(route, i, start = ROUTES.start) {
  const prev = i === 0 ? [start.x, start.z] : route[i - 1];
  const cur = route[i], next = route[i + 1];
  if (!next) return "ziel";
  const h1 = [cur[0] - prev[0], cur[1] - prev[1]], h2 = [next[0] - cur[0], next[1] - cur[1]];
  const n1 = Math.hypot(...h1) || 1, n2 = Math.hypot(...h2) || 1;
  const cross = (h1[0] * h2[1] - h1[1] * h2[0]) / (n1 * n2);
  return cross > 0.5 ? "rechts" : cross < -0.5 ? "links" : "geradeaus";
}
export function instruction(route, i) {
  const t = turnAt(route, i);
  if (t === "ziel") return "Am Fahrbahnrand anhalten – wir sind am Ziel.";
  const tip = ["Auf die Ampel achten!", "Schulterblick nicht vergessen!", "Blinker rechtzeitig setzen!", "Tempo 50 einhalten!"][i % 4];
  return t === "geradeaus" ? `An der nächsten Kreuzung geradeaus – ${tip}` : `An der nächsten Kreuzung ${t} abbiegen – ${tip}`;
}
export const INSTRUCTOR = { name: "Fahrlehrerin Petra Schwarz", gender: "w", alter: 48 };
