/**
 * Authentication context: holds the current user and JWT in memory and in
 * localStorage, and exposes login/register/logout. The server remains the
 * only source of truth for roles and permissions; this context never
 * grants access itself, it only reflects what the server already told us.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { apiFetch, setToken } from "./api";
import type { User } from "../types";

interface AuthResponse {
  user: User;
  token: string;
}

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const USER_KEY = "seatlock.user";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  });
  const [isLoading, setIsLoading] = useState(false);

  const persist = useCallback((response: AuthResponse) => {
    setToken(response.token);
    localStorage.setItem(USER_KEY, JSON.stringify(response.user));
    setUser(response.user);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      setIsLoading(true);
      try {
        const response = await apiFetch<AuthResponse>("/auth/login", {
          method: "POST",
          body: { email, password },
        });
        persist(response);
      } finally {
        setIsLoading(false);
      }
    },
    [persist],
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      setIsLoading(true);
      try {
        const response = await apiFetch<AuthResponse>("/auth/register", {
          method: "POST",
          body: { name, email, password },
        });
        persist(response);
      } finally {
        setIsLoading(false);
      }
    },
    [persist],
  );

  const logout = useCallback(() => {
    setToken(null);
    localStorage.removeItem(USER_KEY);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, isLoading, login, register, logout }),
    [user, isLoading, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
