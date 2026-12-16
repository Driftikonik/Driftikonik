// Wurzel der App: Anbieter (Anmeldung, Dialoge) und Zugangsregeln für die Bereiche.
import { router, Stack, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { FeedbackProvider } from "../components/feedback";
import { Btn } from "../components/ui";
import { AuthProvider, useAuth } from "../lib/auth";
import { APP_NAME } from "../lib/brand";
import "../lib/web-fixes";
import { C, STATUS_BAR } from "../lib/theme";

SystemUI.setBackgroundColorAsync(C.bg).catch(() => {});

function Gates() {
  const {
    ready,
    config,
    session,
    profile,
    profileError,
    banned,
    recovering,
    refreshProfile,
    signOut,
  } = useAuth();
  const configured = !!config;
  const signedIn = configured && !!session && !recovering;
  const needsProfile = signedIn && profile === null;
  const inside = signedIn && !!profile;
  const profileLoading = signedIn && profile === undefined;
  const path = usePathname();
  // Die Seiten erst einhängen, wenn feststeht, wer angemeldet ist. Sonst leitet der Router beim Start
  // um, und ein geöffneter Link (z. B. zu einem Beitrag) ginge verloren.
  const [booted, setBooted] = useState(false);
  useEffect(() => {
    if (ready && !profileLoading) setBooted(true);
  }, [ready, profileLoading]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {booted ? (
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: C.bg },
            animation: "fade",
          }}
        >
          <Stack.Protected guard={inside}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen
              name="nutzer/[username]"
              options={{ animation: "slide_from_right" }}
            />
            <Stack.Screen
              name="beitrag/[id]"
              options={{ animation: "slide_from_right" }}
            />
            <Stack.Screen
              name="hashtag/[tag]"
              options={{ animation: "slide_from_right" }}
            />
            <Stack.Screen
              name="statistik"
              options={{ animation: "slide_from_right" }}
            />
            <Stack.Screen
              name="einstellungen"
              options={{ animation: "slide_from_right" }}
            />
            <Stack.Screen
              name="profil-bearbeiten"
              options={{ animation: "slide_from_right" }}
            />
            <Stack.Screen
              name="blockiert"
              options={{ animation: "slide_from_right" }}
            />
            <Stack.Screen
              name="admin"
              options={{ animation: "slide_from_right" }}
            />
            <Stack.Screen
              name="challenge/[id]"
              options={{ animation: "slide_from_right" }}
            />
          </Stack.Protected>
          <Stack.Protected guard={needsProfile}>
            <Stack.Screen name="profil-einrichten" />
          </Stack.Protected>
          {/* Solange das Profil lädt, bleibt der Anmelde-Bereich (unter dem Ladebildschirm) bestehen,
            damit der Router nicht auf eine zufällige andere Seite ausweicht. */}
          <Stack.Protected
            guard={configured && (!session || recovering || profileLoading)}
          >
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          <Stack.Protected guard={!configured}>
            <Stack.Screen name="server-einrichten" />
          </Stack.Protected>
          <Stack.Screen
            name="rechtliches/[seite]"
            options={{ animation: "slide_from_bottom" }}
          />
          <Stack.Screen
            name="so-funktioniert"
            options={{ animation: "slide_from_bottom" }}
          />
        </Stack>
      ) : null}

      {inside && banned && !path.startsWith("/rechtliches") ? (
        // Gesperrtes Konto: nur Grund, Regeln und Abmelden
        <View style={[StyleSheet.absoluteFill, s.splash]} testID="banned">
          <View style={{ alignItems: "center", gap: 14, padding: 24, maxWidth: 420 }}>
            <Text style={s.bannedTitle}>Dein Konto ist gesperrt</Text>
            <Text style={s.splashErr}>Grund: {banned}</Text>
            <Text style={[s.splashErr, { color: C.dim, fontSize: 14 }]}>
              Wenn du glaubst, dass das ein Fehler ist, melde dich über die Kontaktdaten im Impressum.
            </Text>
            <Btn label="Community-Regeln" variant="secondary" onPress={() => router.push("/rechtliches/community-regeln")} />
            <Btn label="Impressum" variant="ghost" onPress={() => router.push("/rechtliches/impressum")} />
            <Btn label="Abmelden" onPress={signOut} testID="banned-logout" />
          </View>
        </View>
      ) : null}

      {!ready || profileLoading ? (
        <View style={[StyleSheet.absoluteFill, s.splash]}>
          {profileError ? (
            <View style={{ alignItems: "center", gap: 14, padding: 24 }}>
              <Text style={s.splashErr}>{profileError}</Text>
              <Btn
                label="Nochmal versuchen"
                icon="refresh"
                variant="secondary"
                onPress={refreshProfile}
              />
              <Btn label="Abmelden" variant="ghost" onPress={signOut} />
            </View>
          ) : (
            <>
              <Text style={s.logo}>{APP_NAME}</Text>
              <ActivityIndicator color={C.primary} style={{ marginTop: 18 }} />
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider style={{ backgroundColor: C.bg }}>
      <StatusBar style={STATUS_BAR} />
      <AuthProvider>
        <FeedbackProvider>
          <Gates />
        </FeedbackProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  splash: {
    backgroundColor: C.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  logo: { color: C.primary, fontSize: 44, fontWeight: "900", letterSpacing: 4 },
  bannedTitle: { color: C.danger, fontSize: 22, fontWeight: "900", textAlign: "center" },
  splashErr: {
    color: C.text,
    fontSize: 15,
    textAlign: "center",
    lineHeight: 22,
  },
});
