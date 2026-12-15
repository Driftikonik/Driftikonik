// Browser-Variante von list-reset.tsx: derselbe Baustein aus react-native-web.
import type { ReactNode } from "react";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { VirtualizedListContextResetter: Reset } = require("react-native-web/dist/vendor/react-native/VirtualizedList/VirtualizedListContext") as {
  VirtualizedListContextResetter: (p: { children: ReactNode }) => ReactNode;
};

export function ListReset({ children }: { children: ReactNode }) {
  return <Reset>{children}</Reset>;
}
