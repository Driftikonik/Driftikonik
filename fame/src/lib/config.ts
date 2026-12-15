// Server-Verbindung (Supabase). Es werden NUR öffentliche Werte gespeichert:
// die Projekt-Adresse und der öffentliche Client-Schlüssel (publishable/anon).
// Geheime Schlüssel (service_role / sb_secret_…) werden abgelehnt.
import AsyncStorage from "@react-native-async-storage/async-storage";

export type ServerConfig = { url: string; key: string; source: "build" | "app" };

const STORE = "fame.server.v1";

function clean(url: string) {
  return url.trim().replace(/\/+$/, "");
}

// Beim Bauen aus der Datei .env (EXPO_PUBLIC_…) übernommen – siehe .env.example
export function buildConfig(): ServerConfig | null {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (url && key && !validate(url, key)) return { url: clean(url), key: key.trim(), source: "build" };
  return null;
}

function decodeJwtRole(key: string): string | null {
  try {
    const part = key.split(".")[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const json = JSON.parse(globalThis.atob(b64 + "===".slice((b64.length + 3) % 4)));
    return typeof json.role === "string" ? json.role : null;
  } catch {
    return null;
  }
}

// Gibt eine deutsche Fehlermeldung zurück oder null, wenn alles passt.
export function validate(url: string, key: string): string | null {
  const u = clean(url || "");
  const k = (key || "").trim();
  if (!/^https?:\/\/[^\s/]+(:\d+)?(\/.*)?$/i.test(u)) return "Bitte gib die Projekt-Adresse ein (beginnt mit https://).";
  if (!k) return "Bitte gib den öffentlichen Schlüssel ein.";
  if (k.startsWith("sb_secret_")) return "Das ist ein GEHEIMER Schlüssel. Er darf niemals in die App. Nimm den öffentlichen Schlüssel (sb_publishable_…).";
  if (k.startsWith("eyJ")) {
    const role = decodeJwtRole(k);
    if (role === "service_role") return "Das ist der GEHEIME service_role-Schlüssel. Er darf niemals in die App. Nimm den anon-/publishable-Schlüssel.";
    if (role !== "anon") return "Dieser Schlüssel ist kein öffentlicher anon-Schlüssel.";
    return null;
  }
  if (k.startsWith("sb_publishable_")) return null;
  return "Das sieht nicht wie ein öffentlicher Supabase-Schlüssel aus (sb_publishable_… oder anon).";
}

export async function loadConfig(): Promise<ServerConfig | null> {
  const fromBuild = buildConfig();
  if (fromBuild) return fromBuild;
  try {
    const raw = await AsyncStorage.getItem(STORE);
    if (raw) {
      const j = JSON.parse(raw);
      if (typeof j.url === "string" && typeof j.key === "string" && !validate(j.url, j.key)) {
        return { url: clean(j.url), key: j.key.trim(), source: "app" };
      }
    }
  } catch {
    // kaputter Eintrag: ignorieren, Nutzer richtet neu ein
  }
  return null;
}

// Prüft, ob der Server erreichbar ist und den Schlüssel annimmt.
export async function testServer(url: string, key: string): Promise<string | null> {
  const err = validate(url, key);
  if (err) return err;
  try {
    const r = await fetch(`${clean(url)}/auth/v1/settings`, { headers: { apikey: key.trim() } });
    if (r.status === 401 || r.status === 403) return "Der Server lehnt diesen Schlüssel ab. Bitte prüfe ihn.";
    if (!r.ok) return `Der Server antwortet nicht richtig (Fehler ${r.status}). Ist die Adresse richtig?`;
    return null;
  } catch {
    return "Der Server ist nicht erreichbar. Prüfe die Adresse und dein Internet.";
  }
}

export async function saveConfig(url: string, key: string): Promise<ServerConfig> {
  const cfg: ServerConfig = { url: clean(url), key: key.trim(), source: "app" };
  await AsyncStorage.setItem(STORE, JSON.stringify({ url: cfg.url, key: cfg.key }));
  return cfg;
}

export async function clearConfig() {
  await AsyncStorage.removeItem(STORE);
}
