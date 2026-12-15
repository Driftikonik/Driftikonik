import { useLocalSearchParams } from "expo-router";
import { Text } from "react-native";
import { Empty, Header, Screen } from "../../components/ui";
import { LEGAL } from "../../content/legal";
import { C } from "../../lib/theme";

export default function LegalScreen() {
  const { seite } = useLocalSearchParams<{ seite: string }>();
  const page = LEGAL[seite ?? ""];
  return (
    <Screen testID="legal">
      <Header title={page?.title ?? "Rechtliches"} />
      {page ? (
        <Screen scroll edges={[]}>
          <Text style={{ color: C.text, fontSize: 15, lineHeight: 23 }}>{page.body}</Text>
        </Screen>
      ) : (
        <Empty icon="document-outline" title="Seite nicht gefunden" />
      )}
    </Screen>
  );
}
