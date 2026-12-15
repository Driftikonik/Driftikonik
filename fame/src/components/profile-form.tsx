// Bausteine für Profil anlegen / bearbeiten
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { INTEREST_LABEL, INTERESTS, usernameStatus } from "../lib/api";
import { compressPhoto, LIMITS, newPath, pickMedia, uploadFile, type Src } from "../lib/media";
import { publicUrl } from "../lib/supabase";
import { C } from "../lib/theme";
import { usernameProblem } from "../lib/validate";
import { Chip, Field, st } from "./ui";

export type NameState = "leer" | "pruefe" | "frei" | "vergeben" | "reserviert" | "ungueltig" | "fehler";

// Benutzername mit Live-Prüfung beim Server
export function UsernameField({ value, onChange, current, onState }: { value: string; onChange: (v: string) => void; current?: string; onState: (s: NameState) => void }) {
  const [state, setState] = useState<NameState>("leer");
  const local = value ? usernameProblem(value) : null;

  useEffect(() => {
    const v = value.trim().toLowerCase();
    let alive = true;
    const set = (s: NameState) => {
      if (!alive) return;
      setState(s);
      onState(s);
    };
    if (!v) return set("leer");
    if (usernameProblem(v)) return set("ungueltig");
    if (current && v === current) return set("frei");
    set("pruefe");
    const t = setTimeout(async () => {
      try {
        set((await usernameStatus(v)) as NameState);
      } catch {
        set("fehler");
      }
    }, 350);
    return () => {
      alive = false;
      clearTimeout(t);
    };
    // onState ist stabil genug (setState vom Eltern-Element)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, current]);

  const msg: Record<NameState, string | null> = {
    leer: null,
    pruefe: null,
    frei: null,
    vergeben: "Dieser Benutzername ist schon vergeben.",
    reserviert: "Dieser Name ist geschützt und kann nicht verwendet werden.",
    ungueltig: local,
    fehler: "Prüfung nicht möglich. Bitte versuche es erneut.",
  };

  return (
    <Field
      label="Benutzername"
      value={value}
      onChangeText={(t) => onChange(t.toLowerCase().replace(/\s/g, ""))}
      autoCapitalize="none"
      autoCorrect={false}
      placeholder="z. B. lena.tanzt"
      maxLength={24}
      error={msg[state]}
      hint={state === "frei" ? "✓ Verfügbar" : "3–24 Zeichen: a–z, 0–9, Punkt, Unterstrich"}
      testID="username"
      right={
        state === "pruefe" ? (
          <ActivityIndicator color={C.dim} style={{ marginRight: 12 }} />
        ) : state === "frei" ? (
          <Ionicons name="checkmark-circle" size={22} color={C.ok} style={{ marginRight: 12 }} />
        ) : null
      }
    />
  );
}

// Profilbild auswählen (wird quadratisch auf 400 px verkleinert)
export function AvatarPicker({ path, local, onPicked, onError }: { path: string | null; local: Src | null; onPicked: (s: Src | null) => void; onError: (e: string) => void }) {
  const [busy, setBusy] = useState(false);
  const url = local?.uri ?? publicUrl("avatare", path);
  const pick = async () => {
    setBusy(true);
    try {
      const p = await pickMedia("foto", { square: true });
      if (p) onPicked(await compressPhoto(p, LIMITS.avatarSize, true));
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ alignItems: "center", marginBottom: 20 }}>
      <Pressable onPress={pick} accessibilityRole="button" accessibilityLabel="Profilbild auswählen" testID="avatar-pick" style={{ width: 104, height: 104, borderRadius: 52, backgroundColor: C.card2, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 2, borderColor: C.line }}>
        {busy ? <ActivityIndicator color={C.primary} /> : url ? <Image source={{ uri: url }} style={{ width: 104, height: 104 }} contentFit="cover" /> : <Ionicons name="camera" size={34} color={C.dim} />}
      </Pressable>
      <Pressable onPress={pick} style={{ marginTop: 10 }}>
        <Text style={st.link}>{url ? "Profilbild ändern" : "Profilbild hinzufügen (optional)"}</Text>
      </Pressable>
      {url ? (
        <Pressable onPress={() => onPicked(null)} style={{ marginTop: 6 }} testID="avatar-remove">
          <Text style={[st.p, { fontSize: 13 }]}>Entfernen</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export async function uploadAvatar(userId: string, src: Src): Promise<string> {
  const path = newPath(userId, "jpg");
  await uploadFile({ bucket: "avatare", path, src, mime: "image/jpeg" });
  return path;
}

export function InterestPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <View style={{ marginBottom: 20 }}>
      <Text style={st.label}>Interessen (bis zu 10) – hilft beim Finden passender Videos</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
        {INTERESTS.map((i) => {
          const on = value.includes(i);
          return (
            <Chip
              key={i}
              label={INTEREST_LABEL[i]}
              active={on}
              testID={`interest-${i}`}
              onPress={() => (on ? onChange(value.filter((x) => x !== i)) : value.length < 10 ? onChange([...value, i]) : null)}
            />
          );
        })}
      </View>
    </View>
  );
}
