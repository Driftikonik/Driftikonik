// E-Mail mit dem 6-stelligen Code bestätigen
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Text } from "react-native";
import { Btn, Field, Header, Notice, Screen, st } from "../../components/ui";
import { errText } from "../../lib/errors";
import { sb } from "../../lib/supabase";
import { C } from "../../lib/theme";

export default function Confirm() {
  const { email } = useLocalSearchParams<{ email: string }>();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [wait, setWait] = useState(60);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  if (!email) {
    return (
      <Screen>
        <Header title="E-Mail bestätigen" />
        <Screen scroll edges={[]}>
          <Notice text="Es fehlt die E-Mail-Adresse. Bitte starte die Registrierung erneut." />
          <Btn label="Zur Registrierung" onPress={() => router.replace("/registrieren")} />
        </Screen>
      </Screen>
    );
  }

  const verify = async () => {
    setBusy(true);
    setErr(null);
    const { error } = await sb().auth.verifyOtp({ email, token: code.trim(), type: "signup" });
    setBusy(false);
    if (error) setErr(errText(error));
    // Bei Erfolg geht es automatisch zur Profil-Einrichtung
  };

  const resend = async () => {
    setErr(null);
    setInfo(null);
    const { error } = await sb().auth.resend({ type: "signup", email });
    if (error) return setErr(errText(error));
    setInfo("Neuer Code wurde gesendet. Schau auch im Spam-Ordner nach.");
    setWait(60);
  };

  return (
    <Screen testID="confirm">
      <Header title="E-Mail bestätigen" />
      <Screen scroll edges={[]}>
        <Text style={[st.p, { marginBottom: 20 }]}>
          Wir haben einen 6-stelligen Code an <Text style={{ color: C.text, fontWeight: "700" }}>{email}</Text> geschickt. Gib ihn hier ein.
        </Text>
        <Field
          label="Code"
          value={code}
          onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          placeholder="123456"
          maxLength={6}
          testID="confirm-code"
          onSubmitEditing={verify}
        />
        <Notice text={err} testID="confirm-error" />
        <Notice kind="ok" text={info} />
        <Btn label="Bestätigen" onPress={verify} loading={busy} disabled={code.length !== 6} testID="confirm-submit" />
        <Btn
          label={wait > 0 ? `Neuen Code senden (${wait} s)` : "Neuen Code senden"}
          variant="ghost"
          small
          disabled={wait > 0}
          onPress={resend}
          style={{ marginTop: 16 }}
          testID="confirm-resend"
        />
      </Screen>
    </Screen>
  );
}
