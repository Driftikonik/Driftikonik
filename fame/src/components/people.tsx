// Profilbild und Name mit Besitzer-Symbol.
// Das Krone-Symbol erscheint NUR, wenn der Server is_owner = true meldet.
// Der Server setzt das nur für das eine eingetragene Besitzer-Konto (Tabelle app_owner).
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { StyleSheet, Text, View, type TextStyle } from "react-native";
import { publicUrl } from "../lib/supabase";
import { C } from "../lib/theme";

export function Avatar({ path, name, size = 40 }: { path: string | null | undefined; name: string; size?: number }) {
  const url = publicUrl("avatare", path);
  const letter = (name || "?").trim().charAt(0).toUpperCase() || "?";
  return (
    <View style={[s.av, { width: size, height: size, borderRadius: size / 2 }]}>
      {url ? (
        <Image source={{ uri: url }} style={{ width: size, height: size, borderRadius: size / 2 }} contentFit="cover" cachePolicy="memory-disk" accessibilityLabel={`Profilbild von ${name}`} />
      ) : (
        <Text style={{ color: C.text, fontWeight: "800", fontSize: size * 0.42 }}>{letter}</Text>
      )}
    </View>
  );
}

// Besitzer-Symbol: goldene Krone in einem Kreis. Es gibt kein anderes Abzeichen in dieser Farbe/Form.
export function OwnerBadge({ size = 16 }: { size?: number }) {
  return (
    <View
      testID="owner-badge"
      accessibilityLabel="Gründer und Besitzer der App"
      style={[s.badge, { width: size + 6, height: size + 6, borderRadius: (size + 6) / 2 }]}
    >
      <MaterialCommunityIcons name="crown" size={size - 3} color={C.bg} />
    </View>
  );
}

export function Name({ name, owner, style, size = 16 }: { name: string; owner: boolean; style?: TextStyle; size?: number }) {
  return (
    <View style={s.nameRow}>
      <Text style={[s.name, { fontSize: size }, style]} numberOfLines={1}>
        {name}
      </Text>
      {owner ? <OwnerBadge size={Math.max(12, size - 2)} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  av: { backgroundColor: C.card2, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 1, borderColor: C.line },
  badge: { backgroundColor: C.owner, alignItems: "center", justifyContent: "center", marginLeft: 5 },
  nameRow: { flexDirection: "row", alignItems: "center", flexShrink: 1 },
  name: { color: C.text, fontWeight: "700", flexShrink: 1 },
});
