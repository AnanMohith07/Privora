import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { clearToken, getToken, setToken } from "../services/apiClient";
import { getCurrentUser, loginUser, logoutUser, registerUser, updateCurrentUser } from "../services/authApi";
import type { AuthUser, LoginRequest, RegisterRequest } from "../types/auth";
import { AuthContext } from "./authState";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(() => Boolean(getToken()));
  const expire = useCallback(() => { clearToken(); setUser(null); }, []);

  useEffect(() => {
    const onUnauthorized = () => expire();
    window.addEventListener("privora:unauthorized", onUnauthorized);
    const token = getToken();
    if (!token) return () => window.removeEventListener("privora:unauthorized", onUnauthorized);
    void getCurrentUser().then(setUser).catch(expire).finally(() => setLoading(false));
    return () => window.removeEventListener("privora:unauthorized", onUnauthorized);
  }, [expire]);

  const login = useCallback(async (request: LoginRequest) => {
    const response = await loginUser(request);
    setToken(response.access_token);
    setUser(response.user);
  }, []);
  const register = useCallback(async (request: RegisterRequest) => {
    const response = await registerUser(request);
    setToken(response.access_token);
    setUser(response.user);
  }, []);
  const updateProfile = useCallback(async (request: { full_name: string; email: string }) => {
    const updatedUser = await updateCurrentUser(request);
    setUser(updatedUser);
  }, []);
  const logout = useCallback(async () => {
    try { if (getToken()) await logoutUser(); } catch { /* Local session must clear even if logout cannot reach the backend. */ } finally { expire(); }
  }, [expire]);
  const value = useMemo(() => ({ user, loading, login, register, updateProfile, logout }), [user, loading, login, register, updateProfile, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
