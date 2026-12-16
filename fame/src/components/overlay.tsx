// Fenster über der App (Kommentare, Melden, Menüs, Rückfragen, Hinweise) – OHNE eigenes
// Android-Fenster (<Modal>). Sie liegen im Hauptfenster ganz oben.
//
// Warum: In einem <Modal> schiebt die Android-Tastatur nichts nach oben (die App zeichnet
// bis an den Rand, „edge-to-edge“). Eingabefeld und Knöpfe verschwanden unter der Tastatur.
// Außerdem ging ein zweites <Modal> oft verloren, wenn es direkt nach dem Schließen eines
// anderen geöffnet wurde (z. B. Menü → „Beitrag löschen?“).
// Hier liegen die Fenster im Hauptfenster; ein KeyboardAvoidingView schiebt sie über die Tastatur.
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { BackHandler, Keyboard, KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";

type Entry = { id: string; node: ReactNode; onBack?: () => void };
type Api = { set: (e: Entry) => void; remove: (id: string) => void };
const Ctx = createContext<Api | null>(null);
const KbCtx = createContext(0);

// Höhe der Bildschirm-Tastatur (0 = keine), nur um unten keinen doppelten Rand zu lassen.
// Android meldet erst „did“, iPhone schon „will“.
function useKeyboardHeight() {
  const [h, setH] = useState(0);
  useEffect(() => {
    if (Platform.OS === "web") return;
    const show = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hide = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const a = Keyboard.addListener(show, (e) => setH(Math.max(0, Math.round(e.endCoordinates.height))));
    const b = Keyboard.addListener(hide, () => setH(0));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  return h;
}

// Tastaturhöhe in Fenstern (z. B. um unten keinen doppelten Rand zu lassen)
export const useOverlayKeyboard = () => useContext(KbCtx);

export function OverlayHost({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const kb = useKeyboardHeight();

  const set = useCallback((e: Entry) => {
    setEntries((list) => {
      const i = list.findIndex((x) => x.id === e.id);
      if (i < 0) return [...list, e];
      const next = list.slice();
      next[i] = e;
      return next;
    });
  }, []);
  const remove = useCallback((id: string) => setEntries((list) => list.filter((x) => x.id !== id)), []);
  const api = useRef<Api>({ set, remove }).current;

  // Android-Zurück schließt das oberste Fenster
  const top = [...entries].reverse().find((e) => e.onBack);
  useEffect(() => {
    if (!top?.onBack) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      top.onBack?.();
      return true;
    });
    return () => sub.remove();
  }, [top]);

  return (
    <Ctx.Provider value={api}>
      <View style={{ flex: 1 }}>
        {children}
        <KbCtx.Provider value={kb}>
          {entries.map((e) => (
            <KeyboardAvoidingView key={e.id} behavior={Platform.OS === "web" ? undefined : "padding"} style={StyleSheet.absoluteFill} pointerEvents="box-none">
              {e.node}
            </KeyboardAvoidingView>
          ))}
        </KbCtx.Provider>
      </View>
    </Ctx.Provider>
  );
}

// Zeigt den Inhalt als Fenster über der App, solange visible = true ist.
// onBack: Was die Android-Zurück-Taste tun soll (meist „schließen“).
export function Overlay({ visible, onBack, children }: { visible: boolean; onBack?: () => void; children: ReactNode }) {
  const api = useContext(Ctx);
  if (!api) throw new Error("Overlay außerhalb von OverlayHost");
  const id = useId();
  useEffect(() => {
    if (!visible) return;
    return () => api.remove(id);
  }, [visible, api, id]);
  // Nach jedem Zeichnen den aktuellen Inhalt übergeben (z. B. getippter Text)
  useEffect(() => {
    if (visible) api.set({ id, node: children, onBack });
  });
  return null;
}
