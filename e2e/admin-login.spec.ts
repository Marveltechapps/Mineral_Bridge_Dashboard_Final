import { test, expect } from "@playwright/test";

test.describe("Dashboard Admin Login (API)", () => {
  test("dashboard key + credentials auth works", async ({ request }) => {
    // Use 127.0.0.1 to avoid IPv6 localhost resolution issues (ECONNREFUSED ::1).
    const API_BASE_URL = process.env.API_BASE_URL || "http://127.0.0.1:5000";
    const DASHBOARD_SECRET = process.env.DASHBOARD_SECRET || "mb-dashboard-secret-2026";

    // Seed admins (idempotent)
    await request.post(`${API_BASE_URL}/api/dashboard/seed-admins`, {
      headers: { "x-dashboard-key": DASHBOARD_SECRET },
      data: {},
    });

    // Valid login
    const okRes = await request.post(`${API_BASE_URL}/api/dashboard/login`, {
      headers: { "x-dashboard-key": DASHBOARD_SECRET },
      data: { email: "admin@mineralbridge.com", password: "demo123" },
    });

    expect(okRes.status()).toBe(200);
    const okBody = await okRes.json();
    expect(okBody).toHaveProperty("token");
    expect(okBody).toHaveProperty("admin");
    expect(okBody.admin).toMatchObject({ email: "admin@mineralbridge.com" });

    // Invalid key
    const wrongKeyRes = await request.post(`${API_BASE_URL}/api/dashboard/login`, {
      headers: { "x-dashboard-key": "WRONG_KEY" },
      data: { email: "admin@mineralbridge.com", password: "demo123" },
    });

    expect(wrongKeyRes.status()).toBe(403);
  });
});

