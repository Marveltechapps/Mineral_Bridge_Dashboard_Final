/**
 * Central flag for demo/mock/static UI blocks.
 *
 * - When OFF (default), the app hides demo-only mock lists and hardcoded preview images.
 * - When ON, the UI can show fallback/mock content to help with demos.
 *
 * Set via Vite env var:
 *   VITE_SHOW_DEMO_DATA=true
 */
export function showDemoData(): boolean {
  const raw =
    (typeof import.meta !== "undefined" &&
      (import.meta as { env?: Record<string, unknown> }).env?.VITE_SHOW_DEMO_DATA) ??
    undefined;
  if (raw == null) return false;
  const s = String(raw).trim().toLowerCase();
  return s === "1" || s === "true" || s === "yes" || s === "on";
}
