// Umfrage in einem Beitrag. Vor der Stimme: Knöpfe. Danach (oder beim eigenen Beitrag):
// Balken mit echten Prozenten. Eine Stimme pro Konto, ändern geht nicht.
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { votePoll, type Poll } from "../lib/api";
import { errText } from "../lib/errors";
import { num } from "../lib/format";
import { C } from "../lib/theme";
import { useFeedback } from "./feedback";

export function PollCard({ postId, poll, mine, onChange }: { postId: string; poll: Poll; mine: boolean; onChange: (p: Poll) => void }) {
  const { toast } = useFeedback();
  const [busy, setBusy] = useState(false);
  const total = poll.counts.reduce((a, b) => a + b, 0);
  const showResult = mine || poll.mine != null;

  const vote = async (i: number) => {
    if (busy || showResult) return;
    setBusy(true);
    const before = poll;
    const counts = poll.counts.slice();
    counts[i] = (counts[i] ?? 0) + 1;
    onChange({ ...poll, counts, mine: i + 1 });
    try {
      onChange(await votePoll(postId, i + 1));
    } catch (e) {
      onChange(before);
      toast(errText(e));
    } finally {
      setBusy(false);
    }
  };

  // Prozente so runden, dass sie zusammen 100 ergeben
  const pct = percents(poll.counts);

  return (
    <View style={s.card} testID="poll">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
        <Ionicons name="stats-chart" size={14} color={C.gold} />
        <Text style={s.question} numberOfLines={3}>
          {poll.question}
        </Text>
      </View>
      {poll.options.map((o, i) => {
        const chosen = poll.mine === i + 1;
        if (!showResult)
          return (
            <Pressable key={i} onPress={() => vote(i)} disabled={busy} style={({ pressed }) => [s.option, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel={`Abstimmen: ${o}`} testID={`poll-option-${i}`}>
              <Text style={s.optionText} numberOfLines={2}>
                {o}
              </Text>
            </Pressable>
          );
        return (
          <View key={i} style={s.result} testID={`poll-result-${i}`} accessibilityLabel={`${o}: ${pct[i]} Prozent`}>
            <View style={[s.bar, { width: `${pct[i]}%` }, chosen && { backgroundColor: "rgba(255,190,46,0.55)" }]} />
            <Text style={s.optionText} numberOfLines={2}>
              {chosen ? "✓ " : ""}
              {o}
            </Text>
            <Text style={s.pct}>{pct[i]} %</Text>
          </View>
        );
      })}
      <Text style={s.foot} testID="poll-total">
        {total === 1 ? "1 Stimme" : `${num(total)} Stimmen`}
        {mine && !total ? " · noch niemand hat abgestimmt" : ""}
        {!showResult ? " · tippe auf deine Antwort" : ""}
      </Text>
    </View>
  );
}

export function percents(counts: number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return counts.map(() => 0);
  const raw = counts.map((c) => (c * 100) / total);
  const out = raw.map(Math.floor);
  let rest = 100 - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (rest <= 0) break;
    out[i] += 1;
    rest -= 1;
  }
  return out;
}

const s = StyleSheet.create({
  card: { backgroundColor: "rgba(23,20,46,0.62)", borderRadius: 16, padding: 12, marginTop: 8, borderWidth: 1, borderColor: "rgba(255,255,255,0.14)" },
  question: { color: "#fff", fontSize: 15, fontWeight: "800", flex: 1 },
  option: { minHeight: 40, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.94)", paddingHorizontal: 12, paddingVertical: 9, marginTop: 6, justifyContent: "center" },
  optionText: { color: C.text, fontSize: 14, fontWeight: "700", flex: 1 },
  result: { minHeight: 40, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.94)", paddingHorizontal: 12, paddingVertical: 9, marginTop: 6, flexDirection: "row", alignItems: "center", overflow: "hidden" },
  bar: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: "rgba(79,70,229,0.22)" },
  pct: { color: C.text, fontSize: 14, fontWeight: "800", marginLeft: 8 },
  foot: { color: "rgba(255,255,255,0.85)", fontSize: 12, marginTop: 8 },
});
