import { useCallback, useEffect, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { useFeedback } from "../components/feedback";
import { Avatar } from "../components/people";
import { Btn, Empty, ErrorState, Header, Loading, Screen } from "../components/ui";
import { blockedUsers, unblock } from "../lib/api";
import { errText } from "../lib/errors";
import { C } from "../lib/theme";

type B = { id: string; username: string; display_name: string; avatar_path: string | null };

export default function Blocked() {
  const { toast } = useFeedback();
  const [list, setList] = useState<B[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setErr(null);
    try {
      setList(await blockedUsers());
    } catch (e) {
      setErr(errText(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <Screen testID="blocked">
      <Header title="Blockierte Konten" />
      {err ? (
        <ErrorState text={err} onRetry={load} />
      ) : !list ? (
        <Loading />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(b) => b.id}
          ListEmptyComponent={<Empty icon="happy-outline" title="Niemand blockiert" text="Über das Menü in einem Profil oder Beitrag kannst du Konten blockieren." />}
          renderItem={({ item }) => (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
              <Avatar path={item.avatar_path} name={item.display_name} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.text, fontWeight: "700" }}>{item.display_name}</Text>
                <Text style={{ color: C.dim, fontSize: 13 }}>@{item.username}</Text>
              </View>
              <Btn
                label="Aufheben"
                small
                variant="secondary"
                testID="unblock"
                onPress={async () => {
                  try {
                    await unblock(item.id);
                    setList((l) => (l ? l.filter((x) => x.id !== item.id) : l));
                    toast("Blockierung aufgehoben");
                  } catch (e) {
                    toast(errText(e));
                  }
                }}
              />
            </View>
          )}
        />
      )}
    </Screen>
  );
}
