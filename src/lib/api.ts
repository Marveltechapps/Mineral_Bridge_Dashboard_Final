// Use VITE_API_URL when set. In dev with empty/unset, use same-origin so Vite proxy forwards /api to backend.
const API_URL = (import.meta.env.VITE_API_URL && String(import.meta.env.VITE_API_URL).trim()) || (import.meta.env.DEV ? "" : "http://localhost:5000");
const DASHBOARD_SECRET = String(import.meta.env.VITE_DASHBOARD_SECRET ?? "").trim();

const TOKEN_KEY = "mineral_dashboard_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

function buildHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "x-dashboard-key": DASHBOARD_SECRET,
    ...extra,
  };
  const token = getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

async function request<T = unknown>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const url = `${API_URL.replace(/\/$/, "")}${path}`;
  /** If the request carried a session token, 401 means the session is dead. If not (e.g. login), 401 is invalid credentials — do not reload or show "Session expired". */
  const hadToken = !!getToken();
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: buildHeaders(),
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Could not reach server. Check API URL and try again.");
  }

  const text = await res.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = {};
    }
  }

  if (res.status === 401) {
    const d = data as { error?: string; message?: string };
    const isLogin =
      path.replace(/\/$/, "") === "/api/dashboard/login" || path.includes("/api/dashboard/login");
    if (isLogin) {
      clearToken();
      throw new Error(d.message || d.error || "Invalid credentials");
    }
    if (hadToken) {
      clearToken();
      window.location.reload();
      throw new Error("Session expired");
    }
    throw new Error(d.message || d.error || "Invalid credentials");
  }

  if (!res.ok) {
    const d = data as { error?: string; message?: string };
    throw new Error(d.message || d.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  get: <T = unknown>(path: string) => request<T>("GET", path),
  post: <T = unknown>(path: string, body?: unknown) => request<T>("POST", path, body),
  patch: <T = unknown>(path: string, body?: unknown) => request<T>("PATCH", path, body),
  delete: <T = unknown>(path: string) => request<T>("DELETE", path),
};

/** Upload response: url, key, and optional title/subtopic/category/module for S3 (plan: module/category/...). */
export interface UploadResponse {
  url: string;
  key: string;
  title?: string;
  subtopic?: string;
  category?: string;
  subfolder?: string;
  module?: string;
}

/** Upload a file to the backend. S3 key format: module/category/[subfolder/]userId/unique_filename.ext */
export async function uploadFile(
  file: File,
  options?: {
    folder?: string;
    scope?: "user" | "admin";
    /** Module: home|buy|sell|more|admin (dashboard use 'admin'). */
    module?: string;
    /** Category for S3 path (e.g. 'banners', 'address-proofs'). */
    category?: string;
    /** Subfolder under category (e.g. 'splash', 'home' for banners). */
    subfolder?: string;
    title?: string;
    subtopic?: string;
  }
): Promise<UploadResponse> {
  const url = `${API_URL.replace(/\/$/, "")}/api/upload`;
  const headers: Record<string, string> = {
    "x-dashboard-key": DASHBOARD_SECRET,
  };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const formData = new FormData();
  formData.append("file", file);
  if (options?.folder) formData.append("folder", options.folder);
  if (options?.scope) formData.append("scope", options.scope);
  if (options?.module) formData.append("module", options.module);
  if (options?.category) formData.append("category", options.category);
  if (options?.subfolder) formData.append("subfolder", options.subfolder);
  if (options?.title != null) formData.append("title", options.title);
  if (options?.subtopic != null) formData.append("subtopic", options.subtopic);

  const hadToken = !!getToken();
  const res = await fetch(url, {
    method: "POST",
    headers,
    body: formData,
  });

  const text = await res.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = {};
    }
  }

  if (res.status === 401) {
    const d = data as { error?: string; message?: string };
    if (hadToken) {
      clearToken();
      window.location.reload();
      throw new Error("Session expired");
    }
    throw new Error(d.message || d.error || "Authentication failed");
  }

  if (!res.ok) {
    const d = data as { error?: string; message?: string };
    throw new Error(d.message || d.error || `Upload failed (${res.status})`);
  }
  return data as UploadResponse;
}

/** Get a fresh presigned URL for an already-uploaded file (e.g. payment receipt PDF). */
export async function presignUpload(
  key: string,
  scope: "user" | "admin" = "admin"
): Promise<{ url: string; key: string }> {
  const data = await api.post<{ url: string; key: string }>("/api/upload/presign", { key, scope });
  return data;
}

/** Delete an uploaded object by S3 key. */
export async function deleteUploadedFile(
  key: string,
  scope: "user" | "admin" = "admin"
): Promise<{ success: boolean }> {
  const url = `${API_URL.replace(/\/$/, "")}/api/upload`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "x-dashboard-key": DASHBOARD_SECRET,
  };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const hadToken = !!getToken();
  const res = await fetch(url, {
    method: "DELETE",
    headers,
    body: JSON.stringify({ key, scope }),
  });

  const text = await res.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = {};
    }
  }

  if (res.status === 401) {
    const d = data as { error?: string; message?: string };
    if (hadToken) {
      clearToken();
      window.location.reload();
      throw new Error("Session expired");
    }
    throw new Error(d.message || d.error || "Authentication failed");
  }

  if (!res.ok) {
    const d = data as { error?: string; message?: string };
    throw new Error(d.message || d.error || `Delete failed (${res.status})`);
  }
  return data as { success: boolean };
}
