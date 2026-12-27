import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { ApiError, auth, AuthUser, setSessionExpiredHandler } from "@/src/api";

type Status = "loading" | "signedIn" | "signedOut";

type AuthStore = {
  status: Status;
  user: AuthUser | null;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthStore | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    let active = true;
    // Refresh token ditolak server (kedaluwarsa / akun dihapus): kembali ke layar masuk.
    setSessionExpiredHandler(() => {
      setUser(null);
      setStatus("signedOut");
    });

    (async () => {
      if (!(await auth.hasSession())) {
        if (active) setStatus("signedOut");
        return;
      }
      try {
        const me = await auth.me();
        if (active) {
          setUser(me);
          setStatus("signedIn");
        }
      } catch (error) {
        if (!active) return;
        // Tanpa koneksi: tetap masuk memakai profil tersimpan supaya data cache bisa dibuka.
        if (error instanceof ApiError && error.offline) {
          const saved = await auth.storedUser();
          if (saved && active) {
            setUser(saved);
            setStatus("signedIn");
            return;
          }
        }
        setStatus("signedOut");
      }
    })();

    return () => {
      active = false;
      setSessionExpiredHandler(null);
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const me = await auth.login(email, password);
    setUser(me);
    setStatus("signedIn");
  }, []);

  const register = useCallback(async (name: string, email: string, password: string) => {
    const me = await auth.register(name, email, password);
    setUser(me);
    setStatus("signedIn");
  }, []);

  const logout = useCallback(async () => {
    await auth.logout();
    setUser(null);
    setStatus("signedOut");
  }, []);

  const value = useMemo(() => ({ status, user, login, register, logout }), [status, user, login, register, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth harus dipakai di dalam AuthProvider");
  return value;
}
