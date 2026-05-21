/**
 * Dashboard API base URL — configure only in project root `.env` as VITE_API_URL.
 *
 * Auth key for `x-dashboard-key` is defined on the backend (`DASHBOARD_SECRET` in server .env).
 * Local default below must match that value when unset.
 */
const DEFAULT_DASHBOARD_SECRET = "mb-dashboard-secret-2026";

function resolveApiUrl(): string {
  const trimmed = String(import.meta.env.VITE_API_URL ?? "").trim();
  if (trimmed) return trimmed.replace(/\/+$/, "");
  if (import.meta.env.DEV) {
    console.warn(
      "[apiConfig] VITE_API_URL is not set in .env — using same-origin (Vite /api proxy). Add VITE_API_URL to .env.",
    );
    return "";
  }
  return "http://localhost:5000";
}

/** Backend origin (no trailing slash). Empty string in dev means same-origin + Vite proxy. */
export const API_URL = resolveApiUrl();

/** Must match backend `DASHBOARD_SECRET`. Not stored in dashboard `.env`. */
export const DASHBOARD_SECRET = DEFAULT_DASHBOARD_SECRET;

export function apiUrl(path: string): string {
  const base =
    API_URL ||
    (typeof window !== "undefined" ? window.location.origin : "http://localhost:5000");
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${base.replace(/\/+$/, "")}${p}`;
}
