// Einstellungen: Profil, Blockierte, Rechtliches, Abmelden, Konto löschen, Admin (nur Besitzer)
import { router } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useFeedback } from "../components/feedback";
import { Header, Row, Screen } from "../components/ui";
import { deleteMyAccount } from "../lib/api";
import { useAuth } from "../lib/auth";
import { APP_NAME, brand } from "../lib/brand";
import { errText } from "../lib/errors";
import { C } from "../lib/theme";

export default function Settings() {
  const { isOwner, signOut, session, config, resetConfig } = useAuth();
  const { confirm, toast } = useFeedback();

  const logout = async () => {
    const r = await confirm({ title: "Abmelden?", confirm: "Abmelden" });
    if (r.ok) await signOut();
  };

  const remove = async () => {
    const r = await confirm({
      title: "Konto endgültig löschen?",
      text: "Dein Profil, alle Videos, Fotos, Kommentare, Likes und Follower werden gelöscht. Das kann nicht rückgängig gemacht werden. Tippe LÖSCHEN zur Bestätigung.",
      confirm: "Endgültig löschen",
      danger: true,
      input: { placeholder: "LÖSCHEN", required: true },
    });
    if (!r.ok) return;
    if (r.text.toUpperCase() !== "LÖSCHEN" && r.text.toUpperCase() !== "LOESCHEN") return toast("Nicht gelöscht – bitte genau LÖSCHEN eintippen.");
    try {
      await deleteMyAccount();
      toast("Dein Konto wurde gelöscht.");
    } catch (e) {
      toast(errText(e));
    }
  };

  return (
    <Screen testID="settings">
      <Header title="Einstellungen" />
      <ScrollView>
        <Text style={s.section}>Konto</Text>
        <Row icon="person-circle-outline" label="Profil bearbeiten" onPress={() => router.push("/profil-bearbeiten")} testID="set-edit" />
        <Row icon="ban-outline" label="Blockierte Konten" onPress={() => router.push("/blockiert")} testID="set-blocked" />
        {isOwner ? <Row icon="shield-checkmark-outline" label="Admin-Bereich" onPress={() => router.push("/admin")} testID="set-admin" /> : null}
        <View style={s.info}>
          <Text style={s.infoText}>Angemeldet als {session?.user.email}</Text>
          <Text style={s.infoText}>Deine E-Mail und dein Geburtsdatum sind privat und für niemanden sichtbar.</Text>
        </View>

        <Text style={s.section}>Hilfe</Text>
        <Row icon="help-circle-outline" label={`So funktioniert ${APP_NAME}`} onPress={() => router.push("/hilfe/so-funktioniert")} testID="settings-how" />

        <Text style={s.section}>Rechtliches</Text>
        <Row icon="document-text-outline" label="Nutzungsbedingungen" onPress={() => router.push("/rechtliches/nutzungsbedingungen")} />
        <Row icon="people-outline" label="Community-Regeln" onPress={() => router.push("/rechtliches/community-regeln")} />
        <Row icon="lock-closed-outline" label="Datenschutz" onPress={() => router.push("/rechtliches/datenschutz")} />
        <Row icon="copy-outline" label="Urheberrecht" onPress={() => router.push("/rechtliches/urheberrecht")} />
        <Row icon="information-circle-outline" label="Impressum" onPress={() => router.push("/rechtliches/impressum")} />

        <Text style={s.section}>Sitzung</Text>
        <Row icon="log-out-outline" label="Abmelden" onPress={logout} testID="set-logout" />
        {config?.source === "app" ? (
          <Row
            icon="server-outline"
            label="Server-Verbindung ändern"
            onPress={async () => {
              const r = await confirm({ title: "Server-Verbindung ändern?", text: "Du wirst abgemeldet und kannst einen anderen Server eintragen.", confirm: "Ändern" });
              if (r.ok) await resetConfig();
            }}
          />
        ) : null}
        <Row icon="trash-outline" label="Konto löschen" danger onPress={remove} testID="set-delete" />
        <Text style={s.version}>
          {APP_NAME} {brand.version}
        </Text>
      </ScrollView>
    </Screen>
  );
}

const s = StyleSheet.create({
  section: { color: C.faint, fontSize: 12, fontWeight: "800", textTransform: "uppercase", letterSpacing: 1, paddingHorizontal: 16, paddingTop: 22, paddingBottom: 4 },
  info: { paddingHorizontal: 16, paddingVertical: 8, gap: 4 },
  infoText: { color: C.dim, fontSize: 13 },
  version: { color: C.faint, textAlign: "center", padding: 24, fontSize: 12 },
});
