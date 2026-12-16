// Hilfe-Seiten. Bisher eine: „So funktioniert FAME“ (/hilfe/so-funktioniert) – erklärt in einfachen
// Worten, wie Beiträge verteilt werden. (Eine Adresse mit Platzhalter wie bei /rechtliches, damit der
// Router sie beim Start nie als Ausweich-Seite wählt.)
// Alle Zahlen hier sind genau die, mit denen der Server rechnet (schema.sql: stage_target, post_score).
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Empty, Header, Screen, type IconName } from "../../components/ui";
import { APP_NAME } from "../../lib/brand";
import { C, R } from "../../lib/theme";

const STUFEN = ["30", "150", "600", "2.500", "10.000"];

export default function HelpScreen() {
  const { thema } = useLocalSearchParams<{ thema: string }>();
  if (thema !== "so-funktioniert")
    return (
      <Screen testID="help">
        <Header title="Hilfe" />
        <Empty icon="help-circle-outline" title="Seite nicht gefunden" />
      </Screen>
    );
  return <HowItWorks />;
}

function HowItWorks() {
  return (
    <Screen testID="how">
      <Header title={`So funktioniert ${APP_NAME}`} />
      <Screen scroll edges={[]}>
        <View style={s.hero}>
          <Ionicons name="star" size={26} color={C.gold} />
          <Text style={s.heroTitle}>Jeder Beitrag bekommt eine echte Chance.</Text>
          <Text style={s.heroText}>Nicht die Zahl deiner Follower entscheidet, sondern wie dein Beitrag bei echten Menschen ankommt.</Text>
        </View>

        <Part icon="people" title="1. Die Testgruppe">
          Jeder neue Beitrag wird zuerst {STUFEN[0]} zufälligen Leuten gezeigt, die ihn noch nicht kennen – auch wenn du gerade erst angefangen hast.
        </Part>

        <Part icon="trending-up" title="2. Die Stufen">
          Kommt der Beitrag gut an, geht er eine Stufe weiter und wird mehr Leuten gezeigt:
        </Part>
        <View style={s.ladder} testID="how-ladder">
          {STUFEN.map((n, i) => (
            <View key={n} style={{ flexDirection: "row", alignItems: "center" }}>
              <View style={[s.step, i === 0 && { backgroundColor: C.violet }]}>
                <Text style={s.stepText}>{n}</Text>
              </View>
              {i < STUFEN.length - 1 ? <Ionicons name="chevron-forward" size={14} color={C.faint} /> : null}
            </View>
          ))}
        </View>
        <Text style={s.small}>Nach der letzten Stufe läuft ein starker Beitrag einfach weiter.</Text>

        <Part icon="analytics" title="3. Was zählt">
          Gemessen wird im Verhältnis zu den Aufrufen: Am wichtigsten ist, ob Leute bis zum Ende schauen. Danach zählen Likes, Teilen, Speichern und Kommentare. Erreicht ein Beitrag mindestens 30 von 100 Punkten, geht er weiter.
        </Part>

        <Part icon="moon" title="4. Ruhen ist keine Strafe">
          Reicht es diesmal nicht, ruht der Beitrag – er wird dann seltener gezeigt. Deinem Konto schadet das nicht: Der nächste Beitrag startet wieder ganz neu mit einer Testgruppe.
        </Part>

        <Part icon="star" iconColor={C.gold} title="5. Entdecker">
          Neue Beiträge in der Testgruppe tragen den Hinweis „Neu · Testgruppe“. Like sie früh. Schafft so ein Beitrag den Durchbruch, bekommst du einen Volltreffer und einen Stern in deinem Profil. Deine Bilanz siehst du unter „Ich“ → „Entdeckt“.
        </Part>

        <Part icon="stats-chart" title="6. Umfragen">
          Beim Hochladen kannst du eine Frage mit 2 bis 4 Antworten anhängen. Jedes Konto stimmt einmal ab. Die Prozente sind echte Stimmen.
        </Part>

        <Part icon="trophy" iconColor={C.goldText} title="7. Challenge der Woche">
          Manchmal gibt es ein Wochenthema mit eigenem Hashtag. Mitmachen heißt: Beitrag mit dem Hashtag hochladen. Am Ende kommen die 3 besten Beiträge aufs Podest – pro Person höchstens ein Platz, und nur Beiträge mit mindestens 3 Aufrufen.
        </Part>

        <Part icon="shield-checkmark" title="Was es hier nicht gibt">
          Keine gekaufte Reichweite und keine erfundenen Zahlen. Ein Aufruf zählt nur von angemeldeten Konten, einmal pro Konto und erst nach kurzem Hinschauen (Video 1,5 Sekunden, Foto 1 Sekunde). Deine eigenen Aufrufe zählen nicht.
        </Part>
        <View style={{ height: 24 }} />
      </Screen>
    </Screen>
  );
}

function Part({ icon, title, children, iconColor = C.primary }: { icon: IconName; title: string; children: ReactNode; iconColor?: string }) {
  return (
    <View style={s.part}>
      <View style={s.icon}>
        <Ionicons name={icon} size={20} color={iconColor} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.title}>{title}</Text>
        <Text style={s.text}>{children}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  hero: { backgroundColor: C.primary, borderRadius: R.l, padding: 20, marginBottom: 8 },
  heroTitle: { color: "#fff", fontSize: 20, fontWeight: "800", marginTop: 8 },
  heroText: { color: "rgba(255,255,255,0.88)", fontSize: 15, lineHeight: 22, marginTop: 6 },
  part: { flexDirection: "row", gap: 14, marginTop: 20 },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.primarySoft, alignItems: "center", justifyContent: "center" },
  title: { color: C.text, fontSize: 16, fontWeight: "800" },
  text: { color: C.dim, fontSize: 15, lineHeight: 22, marginTop: 4 },
  ladder: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 2, marginTop: 12, marginLeft: 54 },
  step: { backgroundColor: C.primary, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  stepText: { color: "#fff", fontSize: 13, fontWeight: "800" },
  small: { color: C.faint, fontSize: 13, marginTop: 8, marginLeft: 54 },
});
