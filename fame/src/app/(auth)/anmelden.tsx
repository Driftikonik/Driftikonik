import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text } from "react-native";
import { Btn, Field, Header, Notice, Screen, st } from "../../components/ui";
import { errText } from "../../lib/errors";
import { sb } from "../../lib/supabase";
import { C } from "../../lib/theme";

export default function Login() {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);

  const login = async () => {
    setBusy(true);
    setErr(null);
    setUnconfirmed(false);
    const { error } = await sb().auth.signInWithPassword({ email: email.trim().toLowerCase(), password: pw });
    setBusy(false);
    if (error) {
      setErr(errText(error));
      setUnconfirmed(/not confirmed/i.test(error.message));
    }
    // Bei Erfolg schaltet die App automatisch weiter (Zugangsregeln im Wurzel-Layout)
  };

  const confirmNow = async () => {
    setBusy(true);
    const { error } = await sb().auth.resend({ type: "signup", email: email.trim().toLowerCase() });
    setBusy(false);
    if (error) return setErr(errText(error));
    router.push({ pathname: "/bestaetigen", params: { email: email.trim().toLowerCase() } });
  };

  return (
    <Screen edges={["top", "bottom"]} testID="login">
      <Header title="Anmelden" />
      <Screen scroll edges={[]}>
        <Text style={[st.h1, { marginBottom: 24 }]}>Willkommen zurück</Text>
        <Field label="E-Mail" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="du@beispiel.de" testID="login-email" />
        <Field
          label="Passwort"
          value={pw}
          onChangeText={setPw}
          secureTextEntry={!show}
          autoCapitalize="none"
          autoComplete="password"
          placeholder="Dein Passwort"
          testID="login-password"
          onSubmitEditing={login}
          right={
            <Pressable onPress={() => setShow(!show)} accessibilityLabel={show ? "Passwort verbergen" : "Passwort zeigen"} style={{ padding: 12 }}>
              <Ionicons name={show ? "eye-off" : "eye"} size={20} color={C.dim} />
            </Pressable>
          }
        />
        <Notice text={err} testID="login-error" />
        {unconfirmed ? <Btn label="Neuen Bestätigungscode senden" variant="secondary" small onPress={confirmNow} style={{ marginBottom: 16 }} testID="login-confirm" /> : null}
        <Btn label="Anmelden" onPress={login} loading={busy} disabled={!email.trim() || !pw} testID="login-submit" />
        <Pressable onPress={() => router.push({ pathname: "/passwort-vergessen", params: { email: email.trim() } })} style={{ marginTop: 22, alignSelf: "center" }} testID="go-forgot">
          <Text style={st.link}>Passwort vergessen?</Text>
        </Pressable>
        <Pressable onPress={() => router.replace("/registrieren")} style={{ marginTop: 18, alignSelf: "center" }}>
          <Text style={st.p}>
            Noch kein Konto? <Text style={st.link}>Registrieren</Text>
          </Text>
        </Pressable>
      </Screen>
    </Screen>
  );
}
