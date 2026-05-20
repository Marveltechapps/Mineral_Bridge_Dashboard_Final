/** Shared admin password rules (My Account, forgot password, Settings). */
export const ADMIN_PASSWORD_MIN_LENGTH = 8;

export function validateAdminPassword(password: string): { ok: true } | { ok: false; error: string } {
  const p = String(password);
  if (p.length < ADMIN_PASSWORD_MIN_LENGTH) {
    return { ok: false, error: `Password must be at least ${ADMIN_PASSWORD_MIN_LENGTH} characters` };
  }
  if (!/[a-zA-Z]/.test(p)) {
    return { ok: false, error: "Password must include at least one letter" };
  }
  if (!/[0-9]/.test(p)) {
    return { ok: false, error: "Password must include at least one number" };
  }
  return { ok: true };
}

export type PasswordStrengthLevel = "empty" | "weak" | "fair" | "strong";

export interface PasswordStrengthResult {
  level: PasswordStrengthLevel;
  label: string;
  /** 0–100 for progress bar */
  percent: number;
}

export function getPasswordStrength(password: string): PasswordStrengthResult {
  if (!password) return { level: "empty", label: "", percent: 0 };

  let score = 0;
  if (password.length >= ADMIN_PASSWORD_MIN_LENGTH) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^a-zA-Z0-9]/.test(password)) score += 1;

  const policy = validateAdminPassword(password);
  if (!policy.ok && password.length > 0) {
    return { level: "weak", label: "Weak", percent: Math.min(35, 15 + password.length * 2) };
  }
  if (score <= 2) return { level: "fair", label: "Fair", percent: 55 };
  if (score <= 3) return { level: "fair", label: "Fair", percent: 72 };
  return { level: "strong", label: "Strong", percent: 100 };
}

export function mapAccountApiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  if (/current password is incorrect/i.test(msg)) return "Current password is wrong.";
  if (/already in use|409/i.test(msg)) return "That email is already used by another admin.";
  if (/could not reach server|failed to fetch|networkerror|load failed/i.test(msg)) {
    return "Could not reach server. Check API URL and try again.";
  }
  if (/current password is required/i.test(msg)) return "Enter your current password to change email.";
  return msg || "Something went wrong. Try again.";
}
