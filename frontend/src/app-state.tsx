import { DeviceMotion } from "expo-sensors";
import { AppState, Platform } from "react-native";
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";

import { api, ApiError, cachedValue, HomeData, PantryItem, Recipe, ShoppingItem } from "@/src/api";
import { useAuth } from "@/src/auth";
import { isTempId, makeTempId, NewOp } from "@/src/offline-queue";
import { offlineQueue } from "@/src/offline-sync";
import { registerForPushNotificationsAsync } from "@/src/push-token";
import { storage } from "@/src/utils/storage";
import { clearAllReminders, DEFAULT_PREFS, getNotifications, loadPrefs, NotificationPrefs, savePrefs, syncReminders } from "@/src/notifications";

type Store = {
  home: HomeData | null;
  recipes: Recipe[];
  favorites: Recipe[];
  pantry: PantryItem[];
  shopping: ShoppingItem[];
  offline: boolean;
  loading: boolean;
  refresh: () => Promise<void>;
  toggleFavorite: (recipe: Recipe) => Promise<void>;
  addPantry: (item: Omit<PantryItem, "id">) => Promise<void>;
  deletePantry: (id: string) => Promise<void>;
  addShopping: (name: string, amount: string) => Promise<void>;
  toggleShopping: (id: string) => Promise<void>;
  deleteShopping: (id: string) => Promise<void>;
  randomRecipe: Recipe | null;
  clearRandomRecipe: () => void;
  notifPrefs: NotificationPrefs;
  updateNotifPrefs: (patch: Partial<NotificationPrefs>) => void;
};

const StoreContext = createContext<Store | null>(null);

const NotificationsOnLoad = getNotifications();
if (NotificationsOnLoad) {
  NotificationsOnLoad.setNotificationHandler({ handleNotification: async () => ({ shouldShowAlert: true, shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
}

export function MealiciousProvider({ children }: { children: React.ReactNode }) {
  const [home, setHome] = useState<HomeData | null>(null);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [favorites, setFavorites] = useState<Recipe[]>([]);
  const [pantry, setPantry] = useState<PantryItem[]>([]);
  const [shopping, setShopping] = useState<ShoppingItem[]>([]);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(true);
  const [randomRecipe, setRandomRecipe] = useState<Recipe | null>(null);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(DEFAULT_PREFS);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const shakeLock = useRef(false);
  const { status: authStatus } = useAuth();
  const signedIn = authStatus === "signedIn";
  const signedInRef = useRef(signedIn);
  signedInRef.current = signedIn;

  const refresh = async () => {
    if (!signedInRef.current) return;
    setLoading(true);
    try {
      // Kirim dulu perubahan yang dibuat saat offline, supaya data dari server sudah memuatnya.
      await offlineQueue.flush().catch(() => undefined);
      const [nextHome, nextRecipes, nextFavorites, nextPantry, nextShopping] = await Promise.all([api.home(), api.recipes(), api.favorites(), api.pantry(), api.shopping()]);
      setHome(nextHome); setRecipes(nextRecipes); setFavorites(nextFavorites); setPantry(nextPantry); setShopping(nextShopping); setOffline(false);
    } catch (error) {
      setOffline(error instanceof ApiError ? error.offline : true);
      const [cachedHome, cachedRecipes, cachedFavorites, cachedPantry, cachedShopping] = await Promise.all([cachedValue<HomeData | null>("cache_home", null), cachedValue<Recipe[]>("cache_recipes_all", []), cachedValue<Recipe[]>("cache_favorites", []), cachedValue<PantryItem[]>("cache_pantry", []), cachedValue<ShoppingItem[]>("cache_shopping", [])]);
      setHome(cachedHome); setRecipes(cachedRecipes ?? []); setFavorites(cachedFavorites ?? []); setPantry(cachedPantry ?? []); setShopping(cachedShopping ?? []);
    } finally {
      setLoading(false);
    }
  };

  // Data dimuat setelah berhasil masuk, dan dikosongkan saat keluar (agar tidak bocor ke akun lain).
  useEffect(() => {
    if (signedIn) {
      void refresh();
      return;
    }
    setHome(null); setRecipes([]); setFavorites([]); setPantry([]); setShopping([]); setRandomRecipe(null); setOffline(false); setLoading(false);
  }, [signedIn]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => { if (next === "active") void refresh(); });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (Platform.OS === "web") return;
    let mounted = true;
    let motion: { remove: () => void } | null = null;
    try {
      motion = DeviceMotion.addListener(({ acceleration }) => {
        if (!mounted || shakeLock.current || !acceleration) return;
        const force = Math.abs(acceleration.x || 0) + Math.abs(acceleration.y || 0) + Math.abs(acceleration.z || 0);
        if (force > 5) {
          shakeLock.current = true;
          void api.randomRecipe().then(setRandomRecipe).catch(() => undefined);
          setTimeout(() => { shakeLock.current = false; }, 900);
        }
      });
      DeviceMotion.setUpdateInterval(250);
    } catch {
      /* perangkat tanpa sensor gerak */
    }
    return () => { mounted = false; motion?.remove(); };
  }, []);

  useEffect(() => {
    void loadPrefs().then((loaded) => { setNotifPrefs(loaded); setPrefsLoaded(true); });
  }, []);

  const updateNotifPrefs = (patch: Partial<NotificationPrefs>) => {
    setNotifPrefs((current) => {
      const next = { ...current, ...patch };
      void savePrefs(next);
      return next;
    });
  };

  // Jadwal notifikasi selalu mengikuti data terbaru (pantry, belanja, rekomendasi, pengaturan).
  // Hanya jalan setelah masuk akun; saat keluar, semua jadwal dihapus.
  const suggestion = home?.best_match ? { id: home.best_match.id, title: home.best_match.title } : null;
  const pantryKey = pantry.map((item) => `${item.id}:${item.expires_at}`).join("|");
  const shoppingKey = shopping.map((item) => `${item.id}:${item.checked ? 1 : 0}`).join("|");
  useEffect(() => {
    if (Platform.OS === "web" || !prefsLoaded) return;
    if (authStatus === "signedOut") { void clearAllReminders(); return; }
    if (!signedIn || loading) return;
    void syncReminders({ prefs: notifPrefs, pantry, shopping, suggestion });
  }, [authStatus, signedIn, prefsLoaded, loading, notifPrefs, pantryKey, shoppingKey, suggestion?.id]);

  // MODE OFFLINE: simpan kondisi terbaru ke perangkat setiap kali berubah, jadi perubahan
  // yang dibuat tanpa internet tidak hilang saat aplikasi ditutup lalu dibuka lagi.
  useEffect(() => {
    if (!signedIn || loading) return;
    void storage.setItem("cache_pantry", pantry as unknown as unknown[]);
    void storage.setItem("cache_shopping", shopping as unknown as unknown[]);
    void storage.setItem("cache_favorites", favorites as unknown as unknown[]);
  }, [signedIn, loading, pantry, shopping, favorites]);

  // Setelah masuk akun, daftarkan token push perangkat ke backend (hanya kalau izin sudah diberikan; tidak memunculkan dialog).
  useEffect(() => {
    if (Platform.OS === "web" || !signedIn) return;
    void registerForPushNotificationsAsync(false);
  }, [signedIn]);

  // Selama offline, coba kirim ulang antrean tiap 20 detik; berhenti sendiri begitu koneksi kembali.
  useEffect(() => {
    if (!signedIn || !offline) return;
    const timer = setInterval(() => { void refresh(); }, 20000);
    return () => clearInterval(timer);
  }, [signedIn, offline]);

  // Gagal karena offline -> masuk antrean. Ditolak server -> ambil ulang data asli dari server.
  const queueOrRefresh = async (error: unknown, op: NewOp) => {
    if (error instanceof ApiError && !error.offline) { void refresh(); return; }
    await offlineQueue.enqueue(op);
    setOffline(true);
  };

  const toggleFavorite = async (recipe: Recipe) => {
    const exists = favorites.some((item) => item.id === recipe.id);
    setFavorites((current) => exists ? current.filter((item) => item.id !== recipe.id) : [...current, recipe]);
    try { await api.toggleFavorite(recipe.id); } catch (error) { await queueOrRefresh(error, { kind: "favorite", recipeId: recipe.id }); }
  };

  const addPantry = async (item: Omit<PantryItem, "id">) => {
    const withoutSameName = (current: PantryItem[]) => current.filter((existing) => existing.name.toLowerCase() !== item.name.toLowerCase());
    try {
      const saved = await api.addPantry(item);
      setPantry((current) => [...withoutSameName(current), saved]);
      setOffline(false);
    } catch (error) {
      if (error instanceof ApiError && !error.offline) return;
      const tempId = makeTempId();
      setPantry((current) => [...withoutSameName(current), { ...item, id: tempId }]);
      await offlineQueue.enqueue({ kind: "addPantry", tempId, item });
      setOffline(true);
    }
  };

  const deletePantry = async (id: string) => {
    setPantry((current) => current.filter((item) => item.id !== id));
    if (isTempId(id)) { await offlineQueue.dropWhere((op) => op.kind === "addPantry" && op.tempId === id); return; }
    try { await api.deletePantry(id); } catch (error) { await queueOrRefresh(error, { kind: "deletePantry", targetId: id }); }
  };

  const addShopping = async (name: string, amount: string) => {
    try {
      const item = await api.addShopping({ name, amount });
      setShopping((current) => [...current, item]);
      setOffline(false);
    } catch (error) {
      if (error instanceof ApiError && !error.offline) return;
      const tempId = makeTempId();
      setShopping((current) => [...current, { id: tempId, name, amount, checked: false }]);
      await offlineQueue.enqueue({ kind: "addShopping", tempId, item: { name, amount } });
      setOffline(true);
    }
  };

  const toggleShopping = async (id: string) => {
    setShopping((current) => current.map((item) => item.id === id ? { ...item, checked: !item.checked } : item));
    if (isTempId(id)) { await offlineQueue.enqueue({ kind: "toggleShopping", targetId: id }); return; }
    try { await api.toggleShopping(id); } catch (error) { await queueOrRefresh(error, { kind: "toggleShopping", targetId: id }); }
  };

  const deleteShopping = async (id: string) => {
    setShopping((current) => current.filter((item) => item.id !== id));
    if (isTempId(id)) { await offlineQueue.dropWhere((op) => (op.kind === "addShopping" && op.tempId === id) || (op.kind === "toggleShopping" && op.targetId === id)); return; }
    try { await api.deleteShopping(id); } catch (error) { await queueOrRefresh(error, { kind: "deleteShopping", targetId: id }); }
  };

  const value = useMemo(() => ({ home, recipes, favorites, pantry, shopping, offline, loading, refresh, toggleFavorite, addPantry, deletePantry, addShopping, toggleShopping, deleteShopping, randomRecipe, clearRandomRecipe: () => setRandomRecipe(null), notifPrefs, updateNotifPrefs }), [home, recipes, favorites, pantry, shopping, offline, loading, randomRecipe, notifPrefs]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useMealicious() {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useMealicious must be used inside MealiciousProvider");
  return context;
}