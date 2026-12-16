// Zähler für ungelesene Benachrichtigungen (live über Supabase Realtime)
import { useEffect, useSyncExternalStore } from "react";
import { unreadCount } from "./api";
import { sb } from "./supabase";

let count = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function setUnread(n: number) {
  count = Math.max(0, n);
  emit();
}

export async function refreshUnread() {
  try {
    setUnread(await unreadCount());
  } catch {
    // offline: Zähler bleibt
  }
}

export function useUnread(): number {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => count,
  );
}

// Einmal im Tab-Bereich verwenden: hört auf neue Benachrichtigungen
export function useUnreadLive(userId: string | null, onNew?: () => void) {
  useEffect(() => {
    if (!userId) return;
    refreshUnread();
    // Eigener Kanal-Name je Einbindung: Wird der Tab-Bereich kurz doppelt aufgebaut,
    // stören sich die beiden Abos nicht (sonst Programmfehler in supabase-js).
    const ch = sb()
      .channel(`benachrichtigungen-${userId}-${Math.random().toString(36).slice(2, 10)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `recipient_id=eq.${userId}` }, () => {
        setUnread(count + 1);
        onNew?.();
      })
      .subscribe();
    return () => {
      sb().removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);
}
