import { router } from "expo-router";
import { Text, View } from "react-native";
import { Btn, Screen, st } from "../../components/ui";
import { useAuth } from "../../lib/auth";
import { APP_NAME, brand } from "../../lib/brand";
import { C } from "../../lib/theme";

export default function Welcome() {
  const { config, resetConfig } = useAuth();
  return (
    <Screen testID="welcome">
      <View style={{ flex: 1, padding: 24, justifyContent: "center" }}>
        <Text style={{ color: C.primary, fontSize: 56, fontWeight: "900", letterSpacing: 6 }}>{APP_NAME}</Text>
        <Text style={[st.h2, { marginTop: 12 }]}>{brand.slogan}</Text>
        <Text style={[st.p, { marginTop: 12 }]}>
          Kurze Videos und Fotos von kleinen Creatorn. Jeder neue Beitrag wird einer echten Testgruppe gezeigt – ganz egal, wie viele Follower du hast.
        </Text>
      </View>
      <View style={{ padding: 24, gap: 12 }}>
        <Btn label="Konto erstellen" icon="person-add" onPress={() => router.push("/registrieren")} testID="go-register" />
        <Btn label="Anmelden" variant="secondary" icon="log-in" onPress={() => router.push("/anmelden")} testID="go-login" />
        {config?.source === "app" ? (
          <Btn label="Anderen Server verbinden" variant="ghost" small onPress={resetConfig} testID="change-server" />
        ) : null}
      </View>
    </Screen>
  );
}
