import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text } from "react-native";
import { Btn, Check, Field, Header, Notice, Screen, st } from "../../components/ui";
import { errText } from "../../lib/errors";
import { sb } from "../../lib/supabase";
import { C } from "../../lib/theme";
import { passwordProblem } from "../../lib/validate";

export default function Register() {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [show, setShow] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const pwErr = pw ? passwordProblem(pw) : null;
  const pw2Err = pw2 && pw2 !== pw ? "Die Passwörter stimmen nicht überein." : null;
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  const canSend = emailOk && !passwordProblem(pw) && pw === pw2 && agree;

  const submit = async () => {
    setBusy(true);
    setErr(null);
    const mail = email.trim().toLowerCase();
    const { data, error } = await sb().auth.signUp({ email: mail, password: pw });
    setBusy(false);
    if (error) return setErr(errText(error));
    // Supabase meldet bei bereits registrierter E-Mail einen Nutzer ohne Identitäten
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return setErr("Mit dieser E-Mail gibt es schon ein Konto. Melde dich an oder setze dein Passwort zurück.");
    }
    router.replace({ pathname: "/bestaetigen", params: { email: mail } });
  };

  return (
    <Screen testID="register">
      <Header title="Konto erstellen" />
      <Screen scroll edges={[]}>
        <Text style={[st.p, { marginBottom: 20 }]}>Wir schicken dir einen 6-stelligen Code per E-Mail, um deine Adresse zu bestätigen.</Text>
        <Field
          label="E-Mail"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          placeholder="du@beispiel.de"
          error={email && !emailOk ? "Bitte gib eine gültige E-Mail-Adresse ein." : null}
          testID="reg-email"
        />
        <Field
          label="Passwort"
          value={pw}
          onChangeText={setPw}
          secureTextEntry={!show}
          autoCapitalize="none"
          autoComplete="new-password"
          placeholder="Mindestens 8 Zeichen, Buchstaben und Zahlen"
          error={pwErr}
          hint="Mindestens 8 Zeichen mit Buchstaben und Zahlen."
          testID="reg-password"
          right={
            <Pressable onPress={() => setShow(!show)} accessibilityLabel={show ? "Passwort verbergen" : "Passwort zeigen"} style={{ padding: 12 }}>
              <Ionicons name={show ? "eye-off" : "eye"} size={20} color={C.dim} />
            </Pressable>
          }
        />
        <Field label="Passwort wiederholen" value={pw2} onChangeText={setPw2} secureTextEntry={!show} autoCapitalize="none" error={pw2Err} testID="reg-password2" />
        <Check value={agree} onChange={setAgree} testID="reg-agree">
          <Text style={st.p}>
            Ich bin mindestens 16 Jahre alt und akzeptiere die{" "}
            <Text style={st.link} onPress={() => router.push("/rechtliches/nutzungsbedingungen")}>
              Nutzungsbedingungen
            </Text>
            , die{" "}
            <Text style={st.link} onPress={() => router.push("/rechtliches/community-regeln")}>
              Community-Regeln
            </Text>{" "}
            und habe die{" "}
            <Text style={st.link} onPress={() => router.push("/rechtliches/datenschutz")}>
              Datenschutzerklärung
            </Text>{" "}
            gelesen.
          </Text>
        </Check>
        <Notice text={err} testID="reg-error" />
        <Btn label="Code anfordern" icon="mail" onPress={submit} loading={busy} disabled={!canSend} style={{ marginTop: 12 }} testID="reg-submit" />
        <Pressable onPress={() => router.replace("/anmelden")} style={{ marginTop: 20, alignSelf: "center" }}>
          <Text style={st.p}>
            Schon ein Konto? <Text style={st.link}>Anmelden</Text>
          </Text>
        </Pressable>
      </Screen>
    </Screen>
  );
}
