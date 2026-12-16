// Willkommen: Bühne mit Wortmarke, drei Schritte, wie FAME funktioniert, und die Knöpfe.
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Btn, Screen, type IconName } from "../../components/ui";
import { useAuth } from "../../lib/auth";
import { APP_NAME, brand } from "../../lib/brand";
import { C, R } from "../../lib/theme";

const STEPS: { icon: IconName; title: string; text: string; color: string }[] = [
  { icon: "people", title: "Testgruppe", text: "Dein Beitrag wird zuerst 30 echten Leuten gezeigt – auch ohne Follower.", color: C.violet },
  { icon: "trending-up", title: "Wachsen", text: "Kommt er gut an, sehen ihn Stufe für Stufe mehr Menschen.", color: C.primary },
  { icon: "star", title: "Entdecken", text: "Like neue Beiträge früh. Schaffen sie den Durchbruch, ist das dein Volltreffer.", color: C.goldText },
];

export default function Welcome() {
  const { config, resetConfig } = useAuth();
  return (
    <Screen testID="welcome">
      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        <View style={s.hero}>
          {/* weicher Lichtkegel wie ein Scheinwerfer */}
          <View style={s.spot} pointerEvents="none" />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Text style={s.word}>{APP_NAME}</Text>
            <Ionicons name="star" size={30} color={C.gold} />
          </View>
          <Text style={s.slogan}>{brand.slogan}</Text>
          <Text style={s.heroText}>Kurze Videos und Fotos. Ob dein Beitrag weiterkommt, entscheidet nicht deine Follower-Zahl, sondern wie er ankommt.</Text>
        </View>

        <View style={{ paddingHorizontal: 20, paddingTop: 20, gap: 14 }}>
          {STEPS.map((x, i) => (
            <View key={x.title} style={s.step}>
              <View style={[s.num, { backgroundColor: x.color }]}>
                <Ionicons name={x.icon} size={18} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.stepTitle}>
                  {i + 1}. {x.title}
                </Text>
                <Text style={s.stepText}>{x.text}</Text>
              </View>
            </View>
          ))}
          <Pressable onPress={() => router.push("/hilfe/so-funktioniert")} accessibilityRole="link" style={s.how} testID="welcome-how">
            <Text style={s.howText}>So funktioniert {APP_NAME} genau</Text>
            <Ionicons name="arrow-forward" size={16} color={C.primary} />
          </Pressable>
        </View>

        <View style={{ flexGrow: 1 }} />
        <View style={{ padding: 20, gap: 12 }}>
          <Btn label="Konto erstellen" icon="person-add" onPress={() => router.push("/registrieren")} testID="go-register" />
          <Btn label="Anmelden" variant="secondary" icon="log-in" onPress={() => router.push("/anmelden")} testID="go-login" />
          {config?.source === "app" ? <Btn label="Anderen Server verbinden" variant="ghost" small onPress={resetConfig} testID="change-server" /> : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

const s = StyleSheet.create({
  hero: { margin: 16, marginBottom: 0, borderRadius: 28, backgroundColor: "#3128AA", padding: 24, paddingTop: 36, overflow: "hidden" },
  spot: { position: "absolute", top: -120, left: "15%", width: 300, height: 300, borderRadius: 150, backgroundColor: "rgba(124,115,255,0.45)" },
  word: { color: "#fff", fontSize: 54, fontWeight: "900", letterSpacing: 6 },
  slogan: { color: "#fff", fontSize: 20, fontWeight: "800", marginTop: 8 },
  heroText: { color: "rgba(255,255,255,0.86)", fontSize: 15, lineHeight: 22, marginTop: 8 },
  step: { flexDirection: "row", gap: 14, alignItems: "flex-start" },
  num: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  stepTitle: { color: C.text, fontSize: 16, fontWeight: "800" },
  stepText: { color: C.dim, fontSize: 14, lineHeight: 20, marginTop: 2 },
  how: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 8, marginLeft: 52, borderRadius: R.s },
  howText: { color: C.primary, fontSize: 15, fontWeight: "700" },
});
