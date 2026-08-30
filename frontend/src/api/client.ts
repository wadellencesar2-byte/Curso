import Constants from "expo-constants";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

export const BACKEND_URL: string =
  (process.env.EXPO_PUBLIC_BACKEND_URL as string) ||
  (Constants.expoConfig?.extra as any)?.EXPO_PUBLIC_BACKEND_URL ||
  "";

const TOKEN_KEY = "lumina_session_token";

async function webGet(k: string) {
  if (typeof window === "undefined") return null;
  try { return window.localStorage.getItem(k); } catch { return null; }
}
async function webSet(k: string, v: string) {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(k, v); } catch {}
}
async function webDel(k: string) {
  if (typeof window === "undefined") return;
  try { window.localStorage.removeItem(k); } catch {}
}

export async function getToken(): Promise<string | null> {
  if (Platform.OS === "web") return await webGet(TOKEN_KEY);
  try { return await SecureStore.getItemAsync(TOKEN_KEY); } catch { return null; }
}
export async function setToken(t: string): Promise<void> {
  if (Platform.OS === "web") return await webSet(TOKEN_KEY, t);
  try { await SecureStore.setItemAsync(TOKEN_KEY, t); } catch {}
}
export async function clearToken(): Promise<void> {
  if (Platform.OS === "web") return await webDel(TOKEN_KEY);
  try { await SecureStore.deleteItemAsync(TOKEN_KEY); } catch {}
}

type FetchOpts = RequestInit & { auth?: boolean };

export async function apiFetch(path: string, opts: FetchOpts = {}): Promise<any> {
  const url = `${BACKEND_URL}${path.startsWith("/") ? path : `/${path}`}`;
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(opts.headers as Record<string, string> | undefined),
  };
  if (opts.body && !(opts.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  if (opts.auth !== false) {
    const tk = await getToken();
    if (tk) headers["Authorization"] = `Bearer ${tk}`;
  }
  const res = await fetch(url, { ...opts, headers });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const err: any = new Error((data && data.detail) || `HTTP ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}
