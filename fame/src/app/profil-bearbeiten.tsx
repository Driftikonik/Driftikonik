import { router } from "expo-router";
import { useEffect, useState } from "react";
import { useFeedback } from "../components/feedback";
import { AvatarPicker, InterestPicker, uploadAvatar, UsernameField, type NameState } from "../components/profile-form";
import { Btn, Field, Header, Loading, Notice, Screen } from "../components/ui";
import { myInterests, setInterests, updateProfile } from "../lib/api";
import { useAuth } from "../lib/auth";
import { errText } from "../lib/errors";
import type { Src } from "../lib/media";
import { sb } from "../lib/supabase";

export default function EditProfile() {
  const { profile, refreshProfile } = useAuth();
  const { toast } = useFeedback();
  const [username, setUsername] = useState(profile?.username ?? "");
  const [nameState, setNameState] = useState<NameState>("frei");
  const [display, setDisplay] = useState(profile?.display_name ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [avatarPath, setAvatarPath] = useState<string | null>(profile?.avatar_path ?? null);
  const [newAvatar, setNewAvatar] = useState<Src | null>(null);
  const [interests, setInt] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    myInterests()
      .then(setInt)
      .catch((e) => {
        setInt([]);
        setErr(errText(e));
      });
  }, []);

  if (!profile) return <Loading />;

  const save = async () => {
    setBusy(true);
    setErr(null);
    let uploaded: string | null = null;
    try {
      let path = avatarPath;
      if (newAvatar) {
        uploaded = await uploadAvatar(profile.id, newAvatar);
        path = uploaded;
      }
      await updateProfile({ username, display_name: display, bio, avatar_path: path });
      if (interests) await setInterests(interests);
      // Altes Profilbild löschen (spart Speicher)
      if (profile.avatar_path && profile.avatar_path !== path) await sb().storage.from("avatare").remove([profile.avatar_path]);
      await refreshProfile();
      toast("Profil gespeichert");
      router.back();
    } catch (e) {
      if (uploaded) await sb().storage.from("avatare").remove([uploaded]);
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen testID="edit-profile">
      <Header title="Profil bearbeiten" />
      <Screen scroll edges={[]}>
        <AvatarPicker
          path={avatarPath}
          local={newAvatar}
          onPicked={(s) => {
            setNewAvatar(s);
            if (!s) setAvatarPath(null);
          }}
          onError={setErr}
        />
        <UsernameField value={username} onChange={setUsername} current={profile.username} onState={setNameState} />
        <Field label="Anzeigename" value={display} onChangeText={setDisplay} maxLength={40} testID="edit-display" />
        <Field label="Über dich" value={bio} onChangeText={setBio} maxLength={160} multiline hint={`${bio.length}/160`} testID="edit-bio" />
        {interests ? <InterestPicker value={interests} onChange={setInt} /> : <Loading />}
        <Notice text={err} testID="edit-error" />
        <Btn label="Speichern" icon="checkmark" onPress={save} loading={busy} disabled={nameState !== "frei" || !display.trim()} testID="edit-save" />
      </Screen>
    </Screen>
  );
}
