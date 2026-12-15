// Eigene Bestätigungs-Dialoge und kurze Hinweise („Toast“).
// Funktioniert gleich auf Android, iPhone und im Browser.
import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { C, R, S } from "../lib/theme";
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
  const [dlg, setDlg] = useState<ConfirmOpts | null>(null);
  const [text, setText] = useState("");
  const [checked, setChecked] = useState(false);
  const resolver = useRef<((r: ConfirmResult) => void) | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const confirm = useCallback((o: ConfirmOpts) => {
    setText(o.input?.initial ?? "");
    setChecked(o.checkbox?.initial ?? false);
    setDlg(o);
    return new Promise<ConfirmResult>((res) => (resolver.current = res));
  }, []);

  const close = (ok: boolean) => {
    resolver.current?.({ ok, text: text.trim(), checked });
    resolver.current = null;
    setDlg(null);
  };

  const toast = useCallback((t: string) => {
    setToastText(t);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastText(null), 2600);
  }, []);

  const needsText = !!dlg?.input?.required && !text.trim();

  return (
    <Ctx.Provider value={{ confirm, toast }}>
      {children}
      {/* Erst beim Öffnen einhängen: so liegt der Dialog immer über anderen offenen Fenstern
          (z. B. über dem Kommentar-Fenster). */}
      {dlg ? (
        <Modal
          visible
          transparent
          animationType="fade"
          onRequestClose={() => close(false)}
        >
          <View style={s.backdrop}>
            <View style={s.box} testID="dialog">
              <Text style={s.title}>{dlg?.title}</Text>
              {dlg?.text ? <Text style={s.text}>{dlg.text}</Text> : null}
              {dlg?.input ? (
                <TextInput
                  testID="dialog-input"
                  value={text}
                  onChangeText={setText}
                  placeholder={dlg.input.placeholder}
                  placeholderTextColor={C.faint}
                  style={s.input}
                  maxLength={300}
                  autoFocus
                />
              ) : null}
              {dlg?.checkbox ? (
                <Pressable
                  testID="dialog-check"
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  onPress={() => setChecked(!checked)}
                  style={s.check}
                >
                  <View
                    style={[
                      s.box2,
                      checked && {
                        backgroundColor: C.primary,
                        borderColor: C.primary,
                      },
                    ]}
                  >
                    {checked ? (
                      <Text style={{ color: C.onPrimary, fontWeight: "900" }}>
                        ✓
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[s.text, { flex: 1, marginTop: 0 }]}>
                    {dlg.checkbox.label}
                  </Text>
                </Pressable>
              ) : null}
              <View style={s.btns}>
                <Btn
                  label={dlg?.cancel ?? "Abbrechen"}
                  variant="secondary"
                  onPress={() => close(false)}
                  style={{ flex: 1 }}
                  small
                  testID="dialog-cancel"
                />
                <Btn
                  label={dlg?.confirm ?? "OK"}
                  variant={dlg?.danger ? "danger" : "primary"}
                  disabled={needsText}
                  onPress={() => close(true)}
                  style={{ flex: 1 }}
                  small
                  testID="dialog-ok"
                />
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
      {toastText ? (
        <View pointerEvents="none" style={s.toastWrap}>
          <View style={s.toast} testID="toast">
            <Text style={s.toastText}>{toastText}</Text>
          </View>
        </View>
      ) : null}
    </Ctx.Provider>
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
