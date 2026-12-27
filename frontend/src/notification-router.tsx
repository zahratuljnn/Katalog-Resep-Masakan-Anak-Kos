import { useRootNavigationState, useRouter } from "expo-router";
import { useEffect, useRef } from "react";

import { useAuth } from "@/src/auth";
import { getNotifications, routeFromResponse } from "@/src/notifications";
import { usePushRegistration } from "@/src/push";

// Mengarahkan pengguna ke layar yang tepat saat notifikasi diketuk, termasuk ketika
// aplikasi sedang tertutup total (cold start). Ditunggu sampai navigasi siap dan sudah masuk akun.
export function NotificationRouter() {
  const router = useRouter();
  const { status } = useAuth();
  const navigationState = useRootNavigationState();
  usePushRegistration(status === "signedIn");
  const ready = Boolean(navigationState?.key) && status === "signedIn";
  const pending = useRef<string | null>(null);
  const handled = useRef(new Set<string>());

  const open = (response: Parameters<typeof routeFromResponse>[0]) => {
    const route = routeFromResponse(response);
    const id = (response as { notification?: { request?: { identifier?: string } } } | null)?.notification?.request?.identifier;
    const stamp = `${id ?? ""}:${(response as { actionIdentifier?: string } | null)?.actionIdentifier ?? ""}:${(response as { notification?: { date?: number } } | null)?.notification?.date ?? ""}`;
    if (!route || handled.current.has(stamp)) return;
    handled.current.add(stamp);
    pending.current = route;
    flush();
  };

  const readyRef = useRef(ready);
  readyRef.current = ready;
  const flush = () => {
    if (!readyRef.current || !pending.current) return;
    const route = pending.current;
    pending.current = null;
    router.push(route as never);
  };

  useEffect(() => {
    const N = getNotifications();
    if (!N) return;
    let active = true;
    void N.getLastNotificationResponseAsync().then((response) => { if (active && response) open(response); }).catch(() => undefined);
    const subscription = N.addNotificationResponseReceivedListener((response) => open(response));
    return () => { active = false; subscription.remove(); };
  }, []);

  useEffect(() => { flush(); }, [ready]);

  return null;
}
