// Verbindung zu Supabase. In der App liegt nur der öffentliche Schlüssel.
import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { AppState, Platform } from "react-native";
import type { ServerConfig } from "./config";

let client: SupabaseClient | null = null;
let cfg: ServerConfig | null = null;

export function initSupabase(c: ServerConfig): SupabaseClient {
  cfg = c;
  client = createClient(c.url, c.key, {
    auth: {
      storage: AsyncStorage,
      storageKey: "fame.auth",
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
    realtime: { params: { eventsPerSecond: 5 } },
  });
  return client;
}

export function sb(): SupabaseClient {
  if (!client) throw new Error("Der Server ist noch nicht eingerichtet.");
  return client;
}

export function serverConfig(): ServerConfig {
  if (!cfg) throw new Error("Der Server ist noch nicht eingerichtet.");
  return cfg;
}

export function hasClient() {
  return !!client;
}

// Öffentliche Adresse einer Datei (über das CDN von Supabase Storage)
export function publicUrl(bucket: "medien" | "avatare", path: string | null | undefined): string | null {
  if (!path || !cfg) return null;
  return `${cfg.url}/storage/v1/object/public/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

// Auf dem Handy: Anmeldung nur aktualisieren, solange die App im Vordergrund ist.
if (Platform.OS !== "web") {
  AppState.addEventListener("change", (state) => {
    if (!client) return;
    if (state === "active") client.auth.startAutoRefresh();
    else client.auth.stopAutoRefresh();
  });
}
