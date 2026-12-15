// Anmeldestatus der ganzen App: Server-Einstellung, Sitzung, eigenes Profil, Besitzer-Status.
import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { amIOwner, myBanReason, myProfile, type Profile } from "./api";
import { clearConfig, loadConfig, type ServerConfig } from "./config";
import { initSupabase, sb } from "./supabase";

type AuthState = {
  ready: boolean;
  config: ServerConfig | null;
  session: Session | null;
  // undefined = wird geladen, null = noch kein Profil angelegt
  profile: Profile | null | undefined;
  profileError: string | null;
  isOwner: boolean;
  // Grund der Sperre, wenn das eigene Konto gesperrt wurde (sonst null)
  banned: string | null;
  // Während des Passwort-Zurücksetzens bleibt der Anmeldebereich offen
  recovering: boolean;
  setRecovering: (v: boolean) => void;
  refreshProfile: () => Promise<void>;
  applyConfig: (cfg: ServerConfig) => void;
  resetConfig: () => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [config, setConfig] = useState<ServerConfig | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [banned, setBanned] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);
  const unsub = useRef<(() => void) | null>(null);

  const connect = useCallback(async (cfg: ServerConfig) => {
    unsub.current?.();
    const client = initSupabase(cfg);
    setConfig(cfg);
    const { data } = await client.auth.getSession();
    setSession(data.session);
    const { data: sub } = client.auth.onAuthStateChange((_event, s) => setSession(s));
    unsub.current = () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const cfg = await loadConfig();
        if (cfg) await connect(cfg);
      } finally {
        setReady(true);
      }
    })();
    return () => unsub.current?.();
  }, [connect]);

  const userId = session?.user.id ?? null;

  const refreshProfile = useCallback(async () => {
    if (!userId) {
      setProfile(undefined);
      setIsOwner(false);
      setBanned(null);
      return;
    }
    try {
      const [p, owner, ban] = await Promise.all([myProfile(), amIOwner(), myBanReason()]);
      setProfile(p);
      setIsOwner(owner);
      setBanned(ban);
      setProfileError(null);
    } catch (e) {
      setProfileError(e instanceof Error ? e.message : String(e));
    }
  }, [userId]);

  useEffect(() => {
    setProfile(undefined);
    setProfileError(null);
    refreshProfile();
  }, [refreshProfile]);

  const value = useMemo<AuthState>(
    () => ({
      ready,
      config,
      session,
      profile,
      profileError,
      isOwner,
      banned,
      recovering,
      setRecovering,
      refreshProfile,
      applyConfig: (cfg) => {
        connect(cfg);
      },
      resetConfig: async () => {
        try {
          await sb().auth.signOut({ scope: "local" });
        } catch {
          // egal – wir trennen sowieso
        }
        unsub.current?.();
        await clearConfig();
        setSession(null);
        setConfig(null);
      },
      signOut: async () => {
        await sb().auth.signOut({ scope: "local" });
        setSession(null);
      },
    }),
    [ready, config, session, profile, profileError, isOwner, banned, recovering, refreshProfile, connect],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth außerhalb von AuthProvider");
  return v;
}
