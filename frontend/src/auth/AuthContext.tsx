import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch, clearToken, getToken, setToken } from "@/src/api/client";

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
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthCtx>({
  user: null, loading: true,
  signIn: async () => {}, signUp: async () => {},
  logout: async () => {}, refresh: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);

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
      try { await checkExisting(); } finally { setLoading(false); }
    })();
  }, [checkExisting]);

  const signIn = useCallback(async (email: string, password: string) => {
    const data = await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      auth: false,
    });
    await setToken(data.session_token);
    setUser(data.user);
  }, []);

  const signUp = useCallback(async (email: string, password: string, name: string) => {
    const data = await apiFetch("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
        name: name.trim(),
      }),
      auth: false,
    });
    await setToken(data.session_token);
    setUser(data.user);
  }, []);

  const logout = useCallback(async () => {
    try { await apiFetch("/api/auth/logout", { method: "POST" }); } catch {}
    await clearToken();
    setUser(null);
  }, []);

  const refresh = useCallback(async () => { await checkExisting(); }, [checkExisting]);

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signUp, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() { return useContext(AuthContext); }
