import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";

import { storage } from "@/src/utils/storage";

export type Ingredient = { name: string; amount: string; category: string };
export type Recipe = {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  collection: string[];
  time_minutes: number;
  price: number;
  rating: number;
  difficulty: "Mudah" | "Sedang";
  accent: string;
  ingredients: Ingredient[];
  steps: string[];
  tip: string;
};
export type PantryItem = { id: string; name: string; quantity: string; expires_at: string; category: string };
export type ShoppingItem = { id: string; name: string; amount: string; checked: boolean };
export type HomeData = { pantry_count: number; favorite_count: number; quick_recipes: Recipe[]; picked_recipes: Recipe[]; best_match: Recipe; tip: string };

export type AuthUser = { user_id: string; name: string; email: string };
type Session = AuthUser & { access_token: string; refresh_token: string };

const BACKEND_URL = String(Constants.expoConfig?.extra?.backendUrl || process.env.EXPO_PUBLIC_BACKEND_URL || "").replace(/\/$/, "");
const ACCESS_KEY = "auth_token";
const REFRESH_KEY = "refresh_token";
const PROFILE_KEY = "mealicious_profile";
const REQUEST_TIMEOUT_MS = 60000;

export class ApiError extends Error {
  offline: boolean;
  status?: number;

  constructor(message: string, offline = false, status?: number) {
    super(message);
    this.name = "ApiError";
    this.offline = offline;
    this.status = status;
  }
}

// Dipanggil ketika sesi benar-benar habis (refresh token ditolak server).
let onSessionExpired: (() => void) | null = null;
export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler;
}

function requireBackend() {
  if (!BACKEND_URL) {
    throw new ApiError("Alamat backend belum diatur. Isi EXPO_PUBLIC_BACKEND_URL pada file frontend/.env.", true);
  }
}

// fetch tanpa batas waktu bisa menggantung lama kalau alamat backend salah/tidak terjangkau.
async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

type ValidationDetail = { loc?: unknown[]; msg?: string };

function friendlyValidation(detail: ValidationDetail[]): string {
  const first = detail[0] || {};
  const field = Array.isArray(first.loc) ? String(first.loc[first.loc.length - 1]) : "";
  const message = String(first.msg || "").replace(/^Value error, /, "");
  if (field === "password" && /at least|too_short/i.test(message)) return "Kata sandi minimal 8 karakter.";
  if (field === "name" && /at least|too_short/i.test(message)) return "Nama minimal 2 karakter.";
  return message || "Data belum valid.";
}

function describeError(status: number, body: string): string {
  try {
    const detail = JSON.parse(body)?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) return friendlyValidation(detail as ValidationDetail[]);
  } catch {
    /* bukan JSON */
  }
  return status >= 500 ? "Server sedang bermasalah. Coba lagi sebentar." : "Permintaan gagal.";
}

async function saveSession(session: Session) {
  await Promise.all([
    storage.secureSet(ACCESS_KEY, session.access_token),
    storage.secureSet(REFRESH_KEY, session.refresh_token),
    storage.setItem(PROFILE_KEY, { user_id: session.user_id, name: session.name, email: session.email }),
  ]);
}

// Cache data milik akun sebelumnya tidak boleh terlihat oleh akun lain.
async function clearCache() {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const mine = keys.filter((key) => key.startsWith("cache_"));
    if (mine.length) await AsyncStorage.multiRemove(mine);
  } catch {
    /* abaikan */
  }
}

async function clearSession() {
  await Promise.all([storage.secureRemove(ACCESS_KEY), storage.secureRemove(REFRESH_KEY), storage.removeItem(PROFILE_KEY)]);
  await clearCache();
}

async function expireSession(): Promise<never> {
  await clearSession();
  onSessionExpired?.();
  throw new ApiError("Sesi habis. Silakan masuk lagi.", false, 401);
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  requireBackend();
  let response: Response;
  try {
    response = await fetchWithTimeout(`${BACKEND_URL}/api${path}`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (error) { throw new ApiError(`Gagal ke ${BACKEND_URL}/api${path} - ${String(error)}`, true);
  }
  if (!response.ok) throw new ApiError(describeError(response.status, await response.text()), false, response.status);
  return (await response.json()) as T;
}

// Beberapa request bisa kena 401 bersamaan; cukup satu refresh untuk semuanya.
let refreshInFlight: Promise<string | null> | null = null;

async function doRefresh(): Promise<string | null> {
  const refresh = await storage.secureGet<string | null>(REFRESH_KEY, null);
  if (!refresh) return null;
  let response: Response;
  try {
    response = await fetchWithTimeout(`${BACKEND_URL}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refresh }),
    });
  } catch {
    throw new ApiError("Tidak dapat terhubung ke Mealicious", true);
  }
  if (!response.ok) return null;
  const session = (await response.json()) as Session;
  await saveSession(session);
  return session.access_token;
}

function refreshSession() {
  if (!refreshInFlight) {
    refreshInFlight = doRefresh().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function request<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  requireBackend();
  const token = await storage.secureGet<string | null>(ACCESS_KEY, null);
  if (!token) throw new ApiError("Silakan masuk dulu.", false, 401);
  let response: Response;
  try {
    response = await fetchWithTimeout(`${BACKEND_URL}/api${path}`, {
      ...init,
      headers: { Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}), ...(init.headers || {}), Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new ApiError("Tidak dapat terhubung ke Mealicious", true);
  }
  if (response.status === 401) {
    if (!retry) return expireSession();
    const fresh = await refreshSession();
    if (!fresh) return expireSession();
    return request<T>(path, init, false);
  }
  if (!response.ok) throw new ApiError(describeError(response.status, await response.text()), false, response.status);
  return (await response.json()) as T;
}

export const auth = {
  async login(email: string, password: string): Promise<AuthUser> {
    const session = await postJson<Session>("/auth/login", { email, password });
    await saveSession(session);
    return { user_id: session.user_id, name: session.name, email: session.email };
  },
  async register(name: string, email: string, password: string): Promise<AuthUser> {
    const session = await postJson<Session>("/auth/register", { name, email, password });
    await saveSession(session);
    return { user_id: session.user_id, name: session.name, email: session.email };
  },
  me: () => request<AuthUser>("/auth/me"),
  logout: () => clearSession(),
  async hasSession() {
    return Boolean(await storage.secureGet<string | null>(ACCESS_KEY, null));
  },
  async storedUser(): Promise<AuthUser | null> {
    const value = await storage.getItem<AuthUser | null>(PROFILE_KEY, null);
    return value && typeof value === "object" && "email" in value ? value : null;
  },
};

async function cached<T extends import("@/src/utils/storage/storage-base").StorageItemValue>(cacheKey: string, loader: () => Promise<T>): Promise<T> {
  try {
    const value = await loader();
    await storage.setItem(cacheKey, value);
    return value;
  } catch (error) {
    const fallback = await storage.getItem<T | null>(cacheKey, null);
    if (fallback) throw new ApiError("Mode offline", true);
    throw error;
  }
}

export const api = {
  home: () => cached<HomeData>("cache_home", () => request<HomeData>("/home")),
  recipes: (params?: { q?: string; category?: string; max_price?: number; max_time?: number }) => {
    const search = new URLSearchParams();
    Object.entries(params || {}).forEach(([key, value]) => value !== undefined && search.set(key, String(value)));
    return cached<Recipe[]>(`cache_recipes_${search.toString() || "all"}`, () => request<Recipe[]>(`/recipes${search.toString() ? `?${search.toString()}` : ""}`));
  },
  recipe: (id: string) => cached<Recipe>(`cache_recipe_${id}`, () => request<Recipe>(`/recipes/${id}`)),
  randomRecipe: () => request<Recipe>("/recipes/random"),
  favorites: () => cached<Recipe[]>("cache_favorites", () => request<Recipe[]>("/favorites")),
  pantry: () => cached<PantryItem[]>("cache_pantry", () => request<PantryItem[]>("/pantry")),
  shopping: () => cached<ShoppingItem[]>("cache_shopping", () => request<ShoppingItem[]>("/shopping")),
  toggleFavorite: (recipe_id: string) => request<{ is_favorite: boolean }>("/favorites/toggle", { method: "POST", body: JSON.stringify({ recipe_id }) }),
  addPantry: (item: Omit<PantryItem, "id">) => request<PantryItem>("/pantry", { method: "POST", body: JSON.stringify(item) }),
  deletePantry: (id: string) => request<{ deleted: boolean }>(`/pantry/${id}`, { method: "DELETE" }),
  addShopping: (item: { name: string; amount: string }) => request<ShoppingItem>("/shopping", { method: "POST", body: JSON.stringify(item) }),
  toggleShopping: (id: string) => request<ShoppingItem>(`/shopping/${id}`, { method: "PATCH" }),
  deleteShopping: (id: string) => request<{ deleted: boolean }>(`/shopping/${id}`, { method: "DELETE" }),
  registerPushToken: (token: string, platform: "android" | "ios") => request<{ registered: boolean }>("/push/register", { method: "POST", body: JSON.stringify({ token, platform }) }),
  sendTestPush: (options: { title?: string; body?: string; route?: string; delay_seconds?: number } = {}) => request<{ devices: number; accepted: number; errors: string[] }>("/push/test", { method: "POST", body: JSON.stringify(options) }),
  nearbyStores: (lat: number, lng: number) => request<Array<{ id: string; name: string; distance: string; type: string }>>(`/stores/nearby?lat=${lat}&lng=${lng}`),
};

export async function cachedValue<T extends import("@/src/utils/storage/storage-base").StorageItemValue>(key: string, fallback: T) {
  return storage.getItem<T>(key, fallback);
}