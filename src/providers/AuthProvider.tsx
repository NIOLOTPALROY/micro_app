import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ApiError, authApi } from "../api/client";
import type { EmployeeUser } from "../api/types";

type AuthContextValue = {
  user: EmployeeUser | null;
  loading: boolean;
  initialError: string | null;
  login: (identifier: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  expireSession: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<EmployeeUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [initialError, setInitialError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void authApi.currentUser()
      .then(({ user: current }) => {
        if (mounted && (current.role === "employee" || current.role === "member")) {
          setUser(current);
        }
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) return;
        if (mounted) {
          setInitialError(
            error instanceof Error ? error.message : "Could not restore the session.",
          );
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const login = useCallback(async (identifier: string, password: string) => {
    const result = await authApi.login(identifier, password);
    if (result.user.role !== "employee" && result.user.role !== "member") {
      await authApi.logout();
      throw new Error("This app supports employee and member accounts.");
    }
    if (
      result.user.role === "employee" &&
      !result.user.permissions.includes("personal_loans.read")
    ) {
      await authApi.logout();
      throw new Error(
        "Your employee account needs the personal_loans.read permission to view loan applications.",
      );
    }
    setInitialError(null);
    setUser(result.user);
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout();
    setUser(null);
  }, []);
  const expireSession = useCallback(() => setUser(null), []);

  const value = useMemo(
    () => ({ user, loading, initialError, login, logout, expireSession }),
    [user, loading, initialError, login, logout, expireSession],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
