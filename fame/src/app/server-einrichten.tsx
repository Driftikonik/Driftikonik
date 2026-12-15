// Erster Start einer Test-App ohne fest eingebaute Server-Adresse:
// Hier trägt man die Supabase-Adresse und den ÖFFENTLICHEN Schlüssel ein.
import { useState } from "react";
import { Text, View } from "react-native";
import { Btn, Field, Notice, Screen, st } from "../components/ui";
import { useAuth } from "../lib/auth";
import { APP_NAME } from "../lib/brand";
import { saveConfig, testServer } from "../lib/config";
import { C } from "../lib/theme";

export default function ServerSetup() {
  const { applyConfig } = useAuth();
  const [url, setUrl] = useState("");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setErr(null);
    const problem = await testServer(url, key);
    if (problem) {
      setErr(problem);
      setBusy(false);
      return;
    }
    const cfg = await saveConfig(url, key);
    setBusy(false);
    applyConfig(cfg);
  };

  return (
    <Screen scroll testID="server-setup">
      <Text style={[st.h1, { color: C.primary, letterSpacing: 3 }]}>{APP_NAME}</Text>
      <Text style={[st.h2, { marginTop: 18 }]}>Server verbinden</Text>
      <Text style={[st.p, { marginTop: 8, marginBottom: 22 }]}>
        Diese Testversion hat noch keinen festen Server. Trage die Daten deines Supabase-Projekts ein (Supabase → Project Settings → API). Das musst du nur einmal machen.
      </Text>
      <Notice kind="info" text="Nur den ÖFFENTLICHEN Schlüssel (sb_publishable_… oder anon) eintragen – niemals den geheimen service_role- oder sb_secret-Schlüssel." />
      <Field label="Projekt-Adresse" placeholder="https://xxxx.supabase.co" value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" testID="server-url" />
      <Field label="Öffentlicher Schlüssel" placeholder="sb_publishable_…" value={key} onChangeText={setKey} autoCapitalize="none" autoCorrect={false} testID="server-key" />
      <Notice text={err} testID="server-error" />
      <Btn label="Verbinden" icon="link" onPress={save} loading={busy} disabled={!url.trim() || !key.trim()} testID="server-save" />
      <View style={{ height: 16 }} />
      <Text style={[st.p, { fontSize: 13 }]}>Für die fertige App wird der Server beim Bauen fest eingetragen (Datei .env, siehe README). Dann erscheint diese Seite nicht.</Text>
    </Screen>
  );
}
