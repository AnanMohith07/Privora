import type { AuthResponse, AuthUser, LoginRequest, RegisterRequest } from "../types/auth";
import { apiRequest } from "./apiClient";

export const registerUser = (request: RegisterRequest) => apiRequest<AuthResponse>("/api/auth/register", { method: "POST", body: JSON.stringify(request) });
export const loginUser = (request: LoginRequest) => apiRequest<AuthResponse>("/api/auth/login", { method: "POST", body: JSON.stringify(request) });
export const getCurrentUser = () => apiRequest<AuthUser>("/api/auth/me", { method: "GET" }, true);
export const updateCurrentUser = (request: Pick<AuthUser, "full_name" | "email">) => apiRequest<AuthUser>("/api/auth/me", { method: "PATCH", body: JSON.stringify(request) }, true);
export const changePassword = (request: { current_password: string; new_password: string }) => apiRequest<{ message: string }>("/api/auth/password", { method: "POST", body: JSON.stringify(request) }, true);
export const logoutUser = () => apiRequest<unknown>("/api/auth/logout", { method: "POST" }, true);
