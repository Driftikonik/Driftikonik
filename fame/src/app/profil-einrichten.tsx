// Registrierung abschließen: öffentliches Profil + privates Geburtsdatum (mind. 16 Jahre)
import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import { AvatarPicker, InterestPicker, uploadAvatar, UsernameField, type NameState } from "../components/profile-form";
import { Btn, Field, Notice, Screen, st } from "../components/ui";
import { createProfile } from "../lib/api";
import { useAuth } from "../lib/auth";
import { errText } from "../lib/errors";
import type { Src } from "../lib/media";
import { sb } from "../lib/supabase";
import { C, R } from "../lib/theme";
import { birthDate } from "../lib/validate";

export default function ProfileSetup() {
  const { session, refreshProfile, signOut } = useAuth();
  const [username, setUsername] = useState("");
  const [nameState, setNameState] = useState<NameState>("leer");
  const [display, setDisplay] = useState("");
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [bio, setBio] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [avatar, setAvatar] = useState<Src | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const bd = day || month || year ? birthDate(day, month, year) : {};
  const ready = nameState === "frei" && display.trim().length > 0 && !!bd.iso;

  const save = async () => {
    if (!session || !bd.iso) return;
    setBusy(true);
    setErr(null);
    let avatarPath: string | null = null;
    try {
      if (avatar) avatarPath = await uploadAvatar(session.user.id, avatar);
      await createProfile({ username, display_name: display, birth_date: bd.iso, bio, interests, avatar_path: avatarPath });
      await refreshProfile();
    } catch (e) {
      // Hochgeladenes Bild wieder entfernen, wenn das Profil nicht angelegt wurde
      if (avatarPath) await sb().storage.from("avatare").remove([avatarPath]);
      setErr(errText(e));
      setBusy(false);
    }
  };

  const dateBox = { backgroundColor: C.card, borderRadius: R.m, borderWidth: 1, borderColor: bd.error ? C.danger : C.line, color: C.text, fontSize: 16, minHeight: 50, textAlign: "center" as const };

  return (
    <Screen scroll testID="profile-setup">
      <Text style={st.h1}>Dein Profil</Text>
      <Text style={[st.p, { marginTop: 6, marginBottom: 22 }]}>Fast geschafft! So sehen dich andere.</Text>
      <AvatarPicker path={null} local={avatar} onPicked={setAvatar} onError={setErr} />
      <UsernameField value={username} onChange={setUsername} onState={setNameState} />
      <Field label="Anzeigename" value={display} onChangeText={setDisplay} maxLength={40} placeholder="So wirst du angezeigt" testID="display-name" />
      <Text style={st.label}>Geburtsdatum (privat – nur für die Altersprüfung, nie öffentlich)</Text>
      <View style={{ flexDirection: "row", gap: 10, marginBottom: 6 }}>
        <TextInput style={[dateBox, { flex: 1, minWidth: 0 }]} value={day} onChangeText={(t) => setDay(t.replace(/\D/g, "").slice(0, 2))} placeholder="TT" placeholderTextColor={C.faint} keyboardType="number-pad" accessibilityLabel="Tag" testID="birth-day" />
        <TextInput style={[dateBox, { flex: 1, minWidth: 0 }]} value={month} onChangeText={(t) => setMonth(t.replace(/\D/g, "").slice(0, 2))} placeholder="MM" placeholderTextColor={C.faint} keyboardType="number-pad" accessibilityLabel="Monat" testID="birth-month" />
        <TextInput style={[dateBox, { flex: 1.6, minWidth: 0 }]} value={year} onChangeText={(t) => setYear(t.replace(/\D/g, "").slice(0, 4))} placeholder="JJJJ" placeholderTextColor={C.faint} keyboardType="number-pad" accessibilityLabel="Jahr" testID="birth-year" />
      </View>
      {bd.error && year.length === 4 ? <Text style={[st.err, { marginTop: 0 }]} testID="birth-error">{bd.error}</Text> : null}
      <View style={{ height: 18 }} />
      <Field label="Über dich (optional)" value={bio} onChangeText={setBio} maxLength={160} multiline placeholder="Ein Satz über dich" hint={`${bio.length}/160`} testID="bio" />
      <InterestPicker value={interests} onChange={setInterests} />
      <Notice text={err} testID="setup-error" />
      <Btn label="Profil speichern" icon="checkmark" onPress={save} loading={busy} disabled={!ready} testID="setup-save" />
      <Btn label="Abmelden" variant="ghost" small onPress={signOut} style={{ marginTop: 16 }} />
    </Screen>
  );
}
