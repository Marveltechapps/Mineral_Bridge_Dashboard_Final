import { test, expect } from "@playwright/test";

test.describe("Orders Moderation (API)", () => {
  test("admin can update a Sell order status", async ({ request }) => {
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

    // Fetch sell orders (dashboard all=1)
    const listRes = await request.get(`${API_BASE_URL}/api/orders?type=sell&all=1`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "x-dashboard-key": DASHBOARD_SECRET,
      },
    });
    expect(listRes.status()).toBe(200);
    const orders = (await listRes.json()) as Array<any>;

    if (!Array.isArray(orders) || orders.length === 0) {
      test.skip(true, "No sell orders found (need seeded demo/testing orders).");
      return;
    }

    const target = orders[0];
    const orderId = (target.id ?? target._id) as string;
    expect(orderId).toBeTruthy();

    // Update status
    const patchRes = await request.patch(`${API_BASE_URL}/api/orders/${encodeURIComponent(orderId)}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "x-dashboard-key": DASHBOARD_SECRET,
        "Content-Type": "application/json",
      },
      data: { status: "Sample Test Required" },
    });

    expect(patchRes.status()).toBeGreaterThanOrEqual(200);

    // Verify
    const getRes = await request.get(`${API_BASE_URL}/api/orders/${encodeURIComponent(orderId)}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "x-dashboard-key": DASHBOARD_SECRET,
      },
    });
    expect(getRes.status()).toBe(200);
    const updated = await getRes.json();
    expect(updated.status).toBe("Sample Test Required");
  });
});

