// Trennt Listen in Fenstern (Kommentare, Melden) von der Feed-Liste darunter.
// Ohne das behandelt React Native eine Liste im Fenster als Teil des Feeds:
// Sie bekommt dann keine eigene Scroll-Fläche und lässt sich nicht scrollen.
import type { ReactNode } from "react";

// Baustein aus React Native selbst (Android/iPhone)
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { VirtualizedListContextResetter: Reset } = require("@react-native/virtualized-lists") as {
  VirtualizedListContextResetter: (p: { children: ReactNode }) => ReactNode;
};

export function ListReset({ children }: { children: ReactNode }) {
  return <Reset>{children}</Reset>;
}
