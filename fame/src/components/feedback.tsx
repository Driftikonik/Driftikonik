// Eigene Bestätigungs-Dialoge und kurze Hinweise („Toast“).
// Funktioniert gleich auf Android, iPhone und im Browser.
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { C, R, S } from "../lib/theme";
import { Overlay, OverlayHost } from "./overlay";
import { Btn } from "./ui";

type ConfirmOpts = {
  title: string;
  text?: string;
  confirm?: string;
  cancel?: string;
  danger?: boolean;
  // Optionales Eingabefeld (z. B. Grund). Dann wird der Text zurückgegeben.
  input?: { placeholder: string; required?: boolean; initial?: string };
  // Optionales Häkchen (z. B. „Datei endgültig löschen“)
  checkbox?: { label: string; initial: boolean };
};
type ConfirmResult = { ok: boolean; text: string; checked: boolean };

type Fb = {
  confirm: (o: ConfirmOpts) => Promise<ConfirmResult>;
  toast: (text: string) => void;
};
const Ctx = createContext<Fb | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  // Offene Rückfrage. n zählt hoch, damit jede Rückfrage frisch startet (eigener Text, eigenes Häkchen).
  const [dlg, setDlg] = useState<{ o: ConfirmOpts; n: number } | null>(null);
  const resolver = useRef<((r: ConfirmResult) => void) | null>(null);
  const count = useRef(0);
  const [toastText, setToastText] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const confirm = useCallback((o: ConfirmOpts) => {
    // Eine noch offene Rückfrage gilt als abgebrochen
    resolver.current?.({ ok: false, text: "", checked: false });
    count.current += 1;
    setDlg({ o, n: count.current });
    return new Promise<ConfirmResult>((res) => (resolver.current = res));
  }, []);

  const finish = useCallback((r: ConfirmResult) => {
    resolver.current?.(r);
    resolver.current = null;
    setDlg(null);
  }, []);
  const cancel = useCallback(() => finish({ ok: false, text: "", checked: false }), [finish]);

  const toast = useCallback((t: string) => {
    setToastText(t);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastText(null), 2600);
  }, []);

  const value = useMemo(() => ({ confirm, toast }), [confirm, toast]);

  return (
    <Ctx.Provider value={value}>
      {/* Fenster liegen über der App im Hauptfenster (siehe overlay.tsx). Eine Rückfrage öffnet
          sich zuletzt und liegt damit immer oben – auch über dem Kommentar-Fenster. */}
      <OverlayHost>
        {children}
        <Overlay visible={!!dlg} onBack={cancel}>
          {dlg ? <DialogBox key={dlg.n} o={dlg.o} onDone={finish} /> : null}
        </Overlay>
        <Overlay visible={!!toastText}>
          <View pointerEvents="none" style={s.toastWrap}>
            <View style={s.toast} testID="toast">
              <Text style={s.toastText}>{toastText}</Text>
            </View>
          </View>
        </Overlay>
      </OverlayHost>
    </Ctx.Provider>
  );
}

// Die Rückfrage selbst. Text und Häkchen liegen hier, damit jeder Tastendruck sofort ankommt.
function DialogBox({ o, onDone }: { o: ConfirmOpts; onDone: (r: ConfirmResult) => void }) {
  const [text, setText] = useState(o.input?.initial ?? "");
  const [checked, setChecked] = useState(o.checkbox?.initial ?? false);
  const needsText = !!o.input?.required && !text.trim();
  const close = (ok: boolean) => onDone({ ok, text: text.trim(), checked });

  return (
    // Mit Eingabefeld oben statt in der Mitte: so bleiben Feld und Knöpfe über der Tastatur sichtbar
    <View style={[s.backdrop, o.input && s.backdropTop]}>
      <View style={s.box} testID="dialog">
        <Text style={s.title}>{o.title}</Text>
        {o.text ? <Text style={s.text}>{o.text}</Text> : null}
        {o.input ? (
          <TextInput
            testID="dialog-input"
            value={text}
            onChangeText={setText}
            placeholder={o.input.placeholder}
            placeholderTextColor={C.faint}
            style={s.input}
            maxLength={300}
            autoFocus
          />
        ) : null}
        {o.checkbox ? (
          <Pressable testID="dialog-check" accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => setChecked(!checked)} style={s.check}>
            <View style={[s.box2, checked && { backgroundColor: C.primary, borderColor: C.primary }]}>
              {checked ? <Text style={{ color: C.onPrimary, fontWeight: "900" }}>✓</Text> : null}
            </View>
            <Text style={[s.text, { flex: 1, marginTop: 0 }]}>{o.checkbox.label}</Text>
          </Pressable>
        ) : null}
        <View style={s.btns}>
          <Btn label={o.cancel ?? "Abbrechen"} variant="secondary" onPress={() => close(false)} style={{ flex: 1 }} small testID="dialog-cancel" />
          <Btn label={o.confirm ?? "OK"} variant={o.danger ? "danger" : "primary"} disabled={needsText} onPress={() => close(true)} style={{ flex: 1 }} small testID="dialog-ok" />
        </View>
      </View>
    </View>
  );
}

export function useFeedback(): Fb {
  const v = useContext(Ctx);
  if (!v) throw new Error("useFeedback außerhalb von FeedbackProvider");
  return v;
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: C.overlay,
    alignItems: "center",
    justifyContent: "center",
    padding: S.xl,
  },
  backdropTop: { justifyContent: "flex-start", paddingTop: 90 },
  box: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: C.card,
    borderRadius: R.l,
    padding: S.xl,
    borderWidth: 1,
    borderColor: C.line,
  },
  box2: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: C.dim,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { color: C.text, fontSize: 18, fontWeight: "800" },
  text: { color: C.dim, fontSize: 15, lineHeight: 21, marginTop: 8 },
  input: {
    marginTop: S.l,
    backgroundColor: C.bg,
    color: C.text,
    borderRadius: R.s,
    borderWidth: 1,
    borderColor: C.line,
    paddingHorizontal: 12,
    minHeight: 46,
    fontSize: 15,
  },
  check: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    marginTop: S.l,
  },
  btns: { flexDirection: "row", gap: S.m, marginTop: S.xl },
  toastWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 110,
    alignItems: "center",
  },
  toast: {
    backgroundColor: C.card2,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: R.pill,
    borderWidth: 1,
    borderColor: C.line,
    maxWidth: "90%",
  },
  toastText: {
    color: C.text,
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
  },
});
