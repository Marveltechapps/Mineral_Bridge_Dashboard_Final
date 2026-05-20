import { test, expect } from "@playwright/test";

test.describe("KYC Review (API)", () => {
  test("fetch compliance verifications and approve one (when available)", async ({ request }) => {
    // Use 127.0.0.1 to avoid IPv6 localhost resolution issues (ECONNREFUSED ::1).
    const API_BASE_URL = process.env.API_BASE_URL || "http://127.0.0.1:5000";
    const DASHBOARD_SECRET = process.env.DASHBOARD_SECRET || "mb-dashboard-secret-2026";

    // Login
    const loginRes = await request.post(`${API_BASE_URL}/api/dashboard/login`, {
      headers: { "x-dashboard-key": DASHBOARD_SECRET },
      data: { email: "admin@mineralbridge.com", password: "demo123" },
    });
    expect(loginRes.status()).toBe(200);
    const loginBody = await loginRes.json();
    const token = loginBody.token as string;

    // Fetch verifications
    const vRes = await request.get(`${API_BASE_URL}/api/dashboard/compliance/verifications`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(vRes.status()).toBe(200);
    const verifications = (await vRes.json()) as Array<any>;
    expect(Array.isArray(verifications)).toBe(true);

    if (verifications.length === 0) {
      test.skip(true, "No compliance verifications found in this environment.");
      return;
    }

    const first = verifications[0];
    const id = first.id as string;

    // Approve KYC document
    const patchRes = await request.patch(`${API_BASE_URL}/api/dashboard/kyc/${encodeURIComponent(id)}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      data: { status: "approved" },
    });

    expect(patchRes.status()).toBeGreaterThanOrEqual(200);

    // Re-fetch and confirm status
    const vRes2 = await request.get(`${API_BASE_URL}/api/dashboard/compliance/verifications`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(vRes2.status()).toBe(200);
    const verifications2 = (await vRes2.json()) as Array<any>;
    const updated = verifications2.find((v) => v.id === id);

    // Backend maps approved -> "Approved"
    expect(updated?.status).toBe("Approved");
  });
});

