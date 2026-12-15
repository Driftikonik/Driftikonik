// Passwort vergessen: Code per E-Mail, dann neues Passwort setzen
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text } from "react-native";
import { Btn, Field, Header, Notice, Screen, st } from "../../components/ui";
import { useAuth } from "../../lib/auth";
import { errText } from "../../lib/errors";
import { sb } from "../../lib/supabase";
import { passwordProblem } from "../../lib/validate";

export default function Forgot() {
  const params = useLocalSearchParams<{ email?: string }>();
  const { setRecovering } = useAuth();
  const [step, setStep] = useState<"mail" | "code" | "done">("mail");
  const [email, setEmail] = useState(params.email ?? "");
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const sendCode = async () => {
    setBusy(true);
    setErr(null);
    const { error } = await sb().auth.resetPasswordForEmail(email.trim().toLowerCase());
    setBusy(false);
    if (error) return setErr(errText(error));
    setStep("code");
  };

  const setNew = async () => {
    const problem = passwordProblem(pw);
    if (problem) return setErr("Neues Passwort: " + problem);
    setBusy(true);
    setErr(null);
    // Anmeldebereich offen halten, bis das neue Passwort gespeichert ist
    setRecovering(true);
    const v = await sb().auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: "recovery" });
    if (v.error) {
      setRecovering(false);
      setBusy(false);
      return setErr(errText(v.error));
    }
    const u = await sb().auth.updateUser({ password: pw });
    setBusy(false);
    if (u.error) {
      // Code ist verbraucht – abmelden, damit man neu anfangen kann
      await sb().auth.signOut({ scope: "local" });
      setRecovering(false);
      setStep("mail");
      return setErr(errText(u.error) + " Bitte fordere einen neuen Code an.");
    }
    setStep("done");
  };

  return (
    <Screen testID="forgot">
      <Header title="Passwort zurücksetzen" />
      <Screen scroll edges={[]}>
        {step === "mail" ? (
          <>
            <Text style={[st.p, { marginBottom: 20 }]}>Gib deine E-Mail-Adresse ein. Wenn es dazu ein Konto gibt, schicken wir dir einen 6-stelligen Code.</Text>
            <Field label="E-Mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="du@beispiel.de" testID="forgot-email" />
            <Notice text={err} testID="forgot-error" />
            <Btn label="Code senden" icon="mail" onPress={sendCode} loading={busy} disabled={!email.includes("@")} testID="forgot-send" />
          </>
        ) : step === "code" ? (
          <>
            <Notice kind="ok" text={`Falls es ein Konto mit ${email.trim()} gibt, ist ein Code unterwegs. Schau auch im Spam-Ordner nach.`} />
            <Field label="Code aus der E-Mail" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" placeholder="123456" maxLength={6} testID="forgot-code" />
            <Field
              label="Neues Passwort"
              value={pw}
              onChangeText={setPw}
              secureTextEntry
              autoCapitalize="none"
              hint="Mindestens 8 Zeichen mit Buchstaben und Zahlen."
              error={pw ? passwordProblem(pw) : null}
              testID="forgot-password"
            />
            <Notice text={err} testID="forgot-error" />
            <Btn label="Passwort speichern" onPress={setNew} loading={busy} disabled={code.length !== 6 || !pw} testID="forgot-save" />
            <Btn label="Code erneut senden" variant="ghost" small onPress={sendCode} style={{ marginTop: 14 }} />
          </>
        ) : (
          <>
            <Notice kind="ok" text="Dein neues Passwort ist gespeichert. Du bist jetzt angemeldet." testID="forgot-done" />
            <Btn
              label="Weiter zur App"
              onPress={() => {
                setRecovering(false);
                router.replace("/");
              }}
              testID="forgot-continue"
            />
          </>
        )}
      </Screen>
    </Screen>
  );
}
