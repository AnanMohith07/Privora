export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const TOKEN_KEY = "privora.accessToken.v1";

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function getToken(): string | null {
  try { return window.sessionStorage.getItem(TOKEN_KEY); } catch { return null; }
}

export function setToken(token: string): void {
  window.sessionStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  try { window.sessionStorage.removeItem(TOKEN_KEY); } catch { /* Storage may be unavailable. */ }
}

function errorMessage(payload: unknown, fallback: string): string {
  if (typeof payload !== "object" || payload === null || !("detail" in payload)) return fallback;
  const detail = payload.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((item) => typeof item === "object" && item !== null && "msg" in item ? String(item.msg) : "").filter(Boolean).join("; ") || fallback;
  return fallback;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}, authenticated = false): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (authenticated) {
    const token = getToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }
  let response: Response;
  try {
    const normalizedPath = API_BASE_URL.endsWith("/api") && path.startsWith("/api/") ? path.slice(4) : path;
    response = await fetch(`${API_BASE_URL}${normalizedPath}`, { ...init, headers });
  } catch (error) {
    const message = error instanceof Error ? ` ${error.message}` : "";
    throw new Error(`Could not reach the Privora backend at ${API_BASE_URL}.${message}`, { cause: error });
  }
  let payload: unknown;
  try { payload = await response.json(); } catch { payload = undefined; }
  if (!response.ok) {
    if (authenticated && response.status === 401) window.dispatchEvent(new Event("privora:unauthorized"));
    throw new ApiError(errorMessage(payload, `Request failed with HTTP ${response.status} ${response.statusText}.`), response.status);
  }
  if (response.status === 204) return undefined as T;
  if (payload === undefined) throw new Error("The Privora backend returned an invalid JSON response.");
  return payload as T;
}
