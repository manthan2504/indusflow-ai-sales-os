"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";
import { apiJson } from "@/lib/api";
import { clearStoredToken, getStoredToken, setStoredToken } from "@/lib/auth-storage";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (activeToken) => {
    const data = await apiJson("/api/auth/me", {
      method: "GET",
      token: activeToken
    });
    setUser(data.user);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      const stored = getStoredToken();
      if (!stored) {
        setLoading(false);
        return;
      }
      const bootstrapToken = stored;
      setToken(stored);
      try {
        await loadProfile(stored);
      } catch {
        const latestStoredToken = getStoredToken();
        if (latestStoredToken === bootstrapToken) {
          clearStoredToken();
          setToken(null);
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [loadProfile]);

  const login = useCallback(async (email, password) => {
    setLoading(true);
    try {
      const data = await apiJson("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password })
      });
      setStoredToken(data.token);
      setToken(data.token);
      setUser(data.user ?? null);
      await loadProfile(data.token).catch(() => {});
    } catch (err) {
      clearStoredToken();
      setToken(null);
      setUser(null);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [loadProfile]);

  const register = useCallback(
    async (fullName, email, password) => {
      setLoading(true);
      try {
        const data = await apiJson("/api/auth/register", {
          method: "POST",
          body: JSON.stringify({ fullName, email, password })
        });
        setStoredToken(data.token);
        setToken(data.token);
        setUser(data.user ?? null);
        await loadProfile(data.token).catch(() => {});
      } catch (err) {
        clearStoredToken();
        setToken(null);
        setUser(null);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [loadProfile]
  );

  const logout = useCallback(() => {
    clearStoredToken();
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const active = token ?? getStoredToken();
    if (!active) {
      return;
    }
    await loadProfile(active);
  }, [token, loadProfile]);

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      login,
      register,
      logout,
      refreshUser
    }),
    [user, token, loading, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
