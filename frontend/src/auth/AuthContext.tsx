import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { apiFetch, clearToken, getToken, setToken } from "@/src/api/client";

WebBrowser.maybeCompleteAuthSession();

export type AppUser = {
  user_id: string;
  email: string;
  name: string;
  picture?: string | null;
  is_admin: boolean;
};

type AuthCtx = {
  user: AppUser | null;
  loading: boolean;
  signInGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthCtx>({
  user: null, loading: true,
  signInGoogle: async () => {}, logout: async () => {}, refresh: async () => {},
});

const processedSessionIds = new Set<string>();

function extractSessionId(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = url.match(/[?#&]session_id=([^&#]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

  const exchange = useCallback(async (sessionId: string) => {
    if (processedSessionIds.has(sessionId)) return;
    processedSessionIds.add(sessionId);
    try {
      const data = await apiFetch("/api/auth/session", {
        method: "POST",
        body: JSON.stringify({ session_id: sessionId }),
        auth: false,
      });
      await setToken(data.session_token);
      setUser(data.user);
    } catch (e) {
      console.error("session exchange failed", e);
    }
  }, []);

  const checkExisting = useCallback(async () => {
    const tk = await getToken();
    if (!tk) { setUser(null); return; }
    try {
      const data = await apiFetch("/api/auth/me");
      setUser(data.user);
    } catch (e: any) {
      if (e?.status === 401) await clearToken();
      setUser(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        if (Platform.OS === "web") {
          const raw = typeof window !== "undefined"
            ? (window.location.hash + " " + window.location.search)
            : "";
          const sid = extractSessionId(raw);
          if (sid) {
            await exchange(sid);
            try {
              const url = new URL(window.location.href);
              url.hash = "";
              url.searchParams.delete("session_id");
              window.history.replaceState(window.history.state, "", url.toString());
            } catch {}
          } else {
            await checkExisting();
          }
        } else {
          const sub = Linking.addEventListener("url", (ev) => {
            const sid = extractSessionId(ev.url);
            if (sid) exchange(sid);
          });
          const initial = await Linking.getInitialURL();
          const sid = extractSessionId(initial);
          if (sid) {
            await exchange(sid);
          } else {
            await checkExisting();
          }
          return () => sub.remove();
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [checkExisting, exchange]);

  const signInGoogle = useCallback(async () => {
    const redirectUrl = Platform.OS === "web"
      ? (typeof window !== "undefined" ? window.location.origin + "/" : "")
      : Linking.createURL("");
    const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
    if (Platform.OS === "web") {
      if (typeof window !== "undefined") window.location.href = authUrl;
      return;
    }
    let capturedUrl: string | null = null;
    const sub = Linking.addEventListener("url", (ev) => { capturedUrl = ev.url; });
    try {
      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);
      let url: string | null = null;
      if (result.type === "success" && (result as any).url) url = (result as any).url;
      if (!url) url = capturedUrl;
      if (!url) url = await Linking.getInitialURL();
      const sid = extractSessionId(url);
      if (sid) {
        await exchange(sid);
        await checkExisting();
      }
    } finally {
      sub.remove();
    }
  }, [checkExisting, exchange]);

  const logout = useCallback(async () => {
    try { await apiFetch("/api/auth/logout", { method: "POST" }); } catch {}
    await clearToken();
    setUser(null);
  }, []);

  const refresh = useCallback(async () => { await checkExisting(); }, [checkExisting]);

  return (
    <AuthContext.Provider value={{ user, loading, signInGoogle, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() { return useContext(AuthContext); }
