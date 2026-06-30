import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { apiUrl } from "./api";

export interface AuthUser {
  id: number;
  name: string;
  username: string;
  phone: string | null;
  phoneVerified: boolean;
  email: string;
  plan: "free" | "pro" | "premium";
  isAdmin: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, username: string, phone: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updatePlan: (plan: AuthUser["plan"]) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function apiFetch(path: string, options?: RequestInit) {
  const res = await fetch(apiUrl(path), {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(options?.headers ?? {}) },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) throw new Error((data as { error?: string }).error ?? "Request failed");
  return data as AuthUser;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch("/auth/me")
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const login = async (email: string, password: string) => {
    const u = await apiFetch("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
    setUser(u);
  };

  const register = async (name: string, username: string, phone: string, email: string, password: string) => {
    const u = await apiFetch("/auth/register", { method: "POST", body: JSON.stringify({ name, username, phone, email, password }) });
    setUser(u);
  };

  const logout = async () => {
    await fetch(apiUrl("/auth/logout"), { method: "POST", credentials: "include" });
    setUser(null);
  };

  const updatePlan = (plan: AuthUser["plan"]) => {
    setUser((prev) => (prev ? { ...prev, plan } : null));
  };

  const refreshUser = async () => {
    const u = await apiFetch("/auth/me").catch(() => null);
    setUser(u);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updatePlan, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
