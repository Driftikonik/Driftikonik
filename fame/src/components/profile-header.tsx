// Kopf eines Profils: Bild, Name mit Besitzer-Symbol, Zahlen, Beschreibung
import { StyleSheet, Text, View } from "react-native";
import type { Profile } from "../lib/api";
import { APP_NAME } from "../lib/brand";
import { num } from "../lib/format";
import { C } from "../lib/theme";
import { Avatar, Name } from "./people";

export function ProfileHeader({ p, owner }: { p: Profile; owner: boolean }) {
  return (
    <View style={s.wrap} testID="profile-header">
      <Avatar path={p.avatar_path} name={p.display_name} size={92} />
      <View style={{ marginTop: 12, alignItems: "center" }}>
        <Name name={p.display_name} owner={owner} size={20} />
        <Text style={s.user}>@{p.username}</Text>
        {owner ? <Text style={s.ownerNote}>Gründer von {APP_NAME}</Text> : null}
      </View>
      <View style={s.stats}>
        <Stat n={p.post_count} label="Beiträge" />
        <Stat n={p.follower_count} label="Follower" testID="stat-followers" />
        <Stat n={p.following_count} label="Folge ich" />
        <Stat n={p.like_count} label="Likes" />
      </View>
      {p.bio ? <Text style={s.bio}>{p.bio}</Text> : null}
    </View>
  );
}

function Stat({ n, label, testID }: { n: number; label: string; testID?: string }) {
  return (
    <View style={{ alignItems: "center", minWidth: 64 }}>
      <Text style={s.num} testID={testID}>
        {num(n)}
      </Text>
      <Text style={s.label}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { alignItems: "center", paddingTop: 20, paddingHorizontal: 20 },
  user: { color: C.dim, fontSize: 14, marginTop: 2 },
  ownerNote: { color: C.owner, fontSize: 12, fontWeight: "700", marginTop: 4 },
  stats: { flexDirection: "row", justifyContent: "center", gap: 10, marginTop: 16 },
  num: { color: C.text, fontSize: 18, fontWeight: "800" },
  label: { color: C.dim, fontSize: 12 },
  bio: { color: C.text, fontSize: 14, lineHeight: 20, textAlign: "center", marginTop: 14, maxWidth: 420 },
});
