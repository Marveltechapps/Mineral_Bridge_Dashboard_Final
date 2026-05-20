import { api, getToken } from "./api";

// ── Response types from the backend ──

export interface ApiUser {
  id: string;
  phone: string;
  countryCode?: string;
  /** Country name from backend (derived from countryCode). */
  country?: string;
  name?: string;
  email?: string;
  kycStatus?: string;
  accountStatus?: string;
  restrictedAt?: string | null;
  restrictedBy?: string | null;
  avatarUrl?: string;
  twoFactorEnabled?: boolean;
  lastLocation?: unknown;
  createdAt?: string;
  operationalType?: string | null;
  riskLevel?: string | null;
  verificationSource?: string | null;
  lastReviewedBy?: string | null;
  lastReviewedAt?: string | null;
  kycRejectionReason?: string | null;
}

export interface ApiStats {
  users: number;
  orders: number;
  transactions: number;
  pendingCallbacks: number;
  kycDocuments: number;
  artisanalProfiles: number;
  activeAlerts: number;
}

export interface ApiOrder {
  id: string;
  [key: string]: unknown;
}

export interface ApiTransaction {
  id: string;
  [key: string]: unknown;
}

export interface ApiKycDoc {
  id: string;
  userId: string;
  idType: string;
  status: string;
  createdAt?: string;
  frontUrl?: string | null;
  backUrl?: string | null;
  selfieUrl?: string | null;
}

export interface ApiCallback {
  id: string;
  status: string;
  userId?: string;
  userPhone?: string;
  orderId?: string;
  orderLabel?: string;
  callHistoryId?: string;
  subject?: string;
  preview?: string;
  type?: string;
  replies?: { admin: string; text: string; at: string }[];
  [key: string]: unknown;
}

export interface ApiSupportRequest {
  id: string;
  status: string;
  userId?: string;
  orderId?: string;
  subject?: string;
  preview?: string;
  type?: string;
  replies?: { admin: string; text: string; at: string }[];
  [key: string]: unknown;
}

export interface ApiChatConversation {
  orderId: string;
  messageCount: number;
  lastSender: string;
  lastText: string;
  lastAt: string;
}

export interface ApiChatMessage {
  id: string;
  orderId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  text: string;
  createdAt: string;
}

export interface ApiSecurityAlert {
  id: string;
  [key: string]: unknown;
}

export interface ApiScheduledCallContactEntry {
  at: string;
  contactMethod: "Mobile" | "Email";
  note: string;
  conversationScenario: string;
  admin: string;
}

export interface ApiScheduledCall {
  id: string;
  orderId?: string;
  userId?: string;
  status?: string;
  contactHistory?: ApiScheduledCallContactEntry[];
  verified?: boolean;
  verifiedAt?: string | null;
  [key: string]: unknown;
}

export interface ApiAccountDeletion {
  id: string;
  userId?: string;
  userName?: string;
  userEmail?: string;
  userPhone?: string;
  status?: string;
  reason?: string;
  type?: string;
  requestedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  deletedAt?: string;
  deletedBy?: string;
  deletedByName?: string;
}

export interface ApiAccountDeletionMetrics {
  all: number;
  pending: number;
  approved: number;
  rejected: number;
  completed: number;
}

export interface ApiLoginHistoryEntry {
  id: string;
  userId?: string;
  [key: string]: unknown;
}

export interface ApiAddress {
  id: string;
  [key: string]: unknown;
}

export interface ApiPaymentMethod {
  id: string;
  type?: string;
  holderName?: string;
  bankName?: string;
  accountNumber?: string;
  swift?: string;
  label?: string;
  network?: string;
  address?: string;
  verified?: boolean;
  createdAt?: string;
}

/** Maps dashboard GET /users/:id/payment-methods to store shape (app More → Payment Methods). */
export function mapApiPaymentMethodToLinked(
  p: ApiPaymentMethod,
  userId: string,
): import("../store/dashboardStore").LinkedPaymentMethod {
  const isCrypto = String(p.type || "").toLowerCase() === "crypto";
  const label = isCrypto
    ? (p.label?.trim() || "Crypto wallet")
    : (p.bankName?.trim() || p.type || "Bank account");
  const maskedNumber = isCrypto
    ? [p.network, p.address].filter(Boolean).join(" • ") || "—"
    : p.accountNumber
      ? `•••• ${String(p.accountNumber).slice(-4)}`
      : "—";
  const created = p.createdAt ? new Date(p.createdAt) : null;
  const lastUsed =
    created && !Number.isNaN(created.getTime())
      ? created.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })
      : "—";
  return {
    id: p.id,
    label,
    maskedNumber,
    isPrimary: false,
    verified: p.verified ?? false,
    lastUsed,
    userId,
    type: p.type,
    accountName: p.holderName,
    bankName: p.bankName,
    swiftBic: p.swift,
    accountNumber: p.accountNumber,
    cryptoLabel: p.label,
    network: p.network,
    cryptoAddress: p.address,
  };
}

export interface ApiArtisanalProfile {
  id: string;
  userId?: string;
  [key: string]: unknown;
}

// ── API functions ──

export function isLoggedIn(): boolean {
  return !!getToken();
}

// Stats
export const fetchStats = () => api.get<ApiStats>("/api/dashboard/stats");

// Users
export const fetchUsers = (limit = 200, skip = 0) =>
  api.get<{ total: number; users: ApiUser[] }>(`/api/dashboard/users?limit=${limit}&skip=${skip}`);

export const fetchUser = (id: string) => api.get<ApiUser>(`/api/dashboard/users/${id}`);

export const updateUser = (id: string, body: Record<string, unknown>) =>
  api.patch<{ success: boolean; accountStatus?: string }>(`/api/dashboard/users/${id}`, body);

export const deleteUser = (id: string) =>
  api.delete<{ success: boolean; deleted: boolean }>(`/api/dashboard/users/${id}`);

export type UserNotificationChannel = "app" | "email" | "both" | "sms" | "whatsapp";

export interface SendNotificationResult {
  success: boolean;
  sent: boolean;
  emailSent?: boolean;
  pushSent?: boolean;
  smsSent?: boolean;
  whatsappSent?: boolean;
  channel?: string;
}

export const sendNotificationToUser = (
  userId: string,
  body: {
    title: string;
    body?: string;
    data?: Record<string, unknown>;
    channel?: UserNotificationChannel;
    link?: string;
  },
) => api.post<SendNotificationResult>(`/api/dashboard/users/${userId}/send-notification`, body);

export interface ApiKycDocumentRequest {
  id: string;
  userId: string;
  message: string;
  documentType?: string | null;
  status: string;
  requestedBy?: string;
  requestedAt?: string;
}
export const createKycDocumentRequest = (
  userId: string,
  body: { message: string; documentType?: string; channel?: "app" | "email" | "both" },
) => api.post<ApiKycDocumentRequest & { pushSent?: boolean; emailSent?: boolean }>(
    `/api/dashboard/users/${userId}/kyc-document-requests`,
    body,
  );

// User addresses
export const fetchUserAddresses = (userId: string) =>
  api.get<ApiAddress[]>(`/api/dashboard/users/${userId}/addresses`);

// User payment methods
export const fetchUserPaymentMethods = (userId: string) =>
  api.get<ApiPaymentMethod[]>(`/api/dashboard/users/${userId}/payment-methods`);

export const updatePaymentMethod = (id: string, body: { verified: boolean }) =>
  api.patch<{ success: boolean }>(`/api/dashboard/payment-methods/${id}`, body);

export const deletePaymentMethod = (id: string) =>
  api.delete<{ success: boolean; deleted: boolean }>(`/api/dashboard/payment-methods/${id}`);

// Artisanal profiles
export const fetchArtisanalProfiles = () =>
  api.get<ApiArtisanalProfile[]>("/api/dashboard/artisanal-profiles");

export const fetchUserArtisanalProfile = (userId: string) =>
  api.get<ApiArtisanalProfile>(`/api/dashboard/users/${userId}/artisanal-profile`);

export const updateArtisanalProfile = (id: string, body: Record<string, unknown>) =>
  api.patch<{ success: boolean }>(`/api/dashboard/artisanal-profiles/${id}`, body);

export const fetchUserArtisanalEquipmentRequests = (userId: string) =>
  api.get<{ id: string; itemName: string; status: string; requestedAt: string; tier?: string; creditRatio?: number }[]>(`/api/dashboard/users/${userId}/artisanal-equipment-requests`);

export const fetchUserArtisanalIncidentReports = (userId: string) =>
  api.get<{ id: string; category: string; categoryDisplay?: string; description?: string; photoUrl?: string; status: string; dispatchedAt: string; createdAt: string }[]>(`/api/dashboard/users/${userId}/artisanal-incident-reports`);

export const fetchUserArtisanalCertifications = (userId: string) =>
  api.get<{ tier?: string; blockchainHash?: string; gpsAnchored?: boolean; l1Accredited?: boolean; pdfUrl?: string; updatedAt?: string } | null>(`/api/dashboard/users/${userId}/artisanal-certifications`);

export const fetchUserArtisanalSafetyTraining = (userId: string) =>
  api.get<{ modules: { id: string; name: string; status: string }[]; updatedAt: string | null }>(`/api/dashboard/users/${userId}/artisanal-safety-training`);

// Orders
export const fetchOrders = (params?: { type?: string; status?: string; userId?: string; limit?: number; skip?: number }) => {
  const qs = new URLSearchParams();
  if (params?.type) qs.set("type", params.type);
  if (params?.status) qs.set("status", params.status);
  if (params?.userId) qs.set("userId", params.userId);
  qs.set("limit", String(params?.limit ?? 500));
  if (params?.skip) qs.set("skip", String(params.skip));
  return api.get<{ total: number; orders: ApiOrder[] }>(`/api/dashboard/orders?${qs}`);
};

/** Load all orders (paginated) for Orders & Settlements hydrate. */
export async function fetchAllOrders(params?: { type?: string; status?: string; userId?: string }) {
  const pageSize = 500;
  let skip = 0;
  let total = 0;
  const orders: ApiOrder[] = [];
  do {
    const res = await fetchOrders({ ...params, limit: pageSize, skip });
    total = res.total;
    orders.push(...res.orders);
    skip += res.orders.length;
    if (res.orders.length === 0) break;
  } while (skip < total);
  return orders;
}

/** GET /api/dashboard/orders/:id — use for testing page lookup; validate Sell + Dashboard Contacted in UI. */
export const fetchOrder = (id: string) =>
  api.get<ApiOrder>(`/api/dashboard/orders/${encodeURIComponent(id)}`);

/** Timeline entry appended when saving 3rd party testing steps (PATCH order). */
export type SellOrderTestingTimelineEntry = {
  step: string;
  status: string;
  note: string;
  timestamp: string;
  updatedBy: string;
};

/** Sell order lookup for 3rd party testing (must be Sell + Dashboard Contacted). */
export interface ApiOrderThirdPartyTesting extends ApiOrder {
  seller?: { name: string; email: string; phone: string };
  mineral?: string;
  quantity?: string | number;
  siteLocation?: string;
}
/** @deprecated Prefer fetchOrder + UI validation (Sell + Dashboard Contacted). Kept for strict server-side checks if needed. */
export const fetchOrderForThirdPartyTesting = (id: string) =>
  api.get<ApiOrderThirdPartyTesting>(`/api/dashboard/orders/${encodeURIComponent(id)}?forThirdPartyTesting=1`);

export const updateOrder = (id: string, body: Record<string, unknown>) =>
  api.patch<ApiOrder>(`/api/dashboard/orders/${id}`, body);

export const deleteOrder = (id: string) =>
  api.delete<{ success: boolean }>(`/api/dashboard/orders/${id}`);

// Transactions
export const fetchTransactions = (params?: {
  userId?: string;
  type?: string;
  status?: string;
  limit?: number;
  skip?: number;
}) => {
  const qs = new URLSearchParams();
  if (params?.userId) qs.set("userId", params.userId);
  if (params?.type) qs.set("type", params.type);
  if (params?.status) qs.set("status", params.status);
  qs.set("limit", String(params?.limit ?? 500));
  if (params?.skip != null) qs.set("skip", String(params.skip));
  return api.get<{ total: number; transactions: ApiTransaction[] }>(`/api/dashboard/transactions?${qs}`);
};

/** Load all transactions (paginated) for Settlements hydrate. */
export async function fetchAllTransactions(params?: { userId?: string; type?: string; status?: string }) {
  const pageSize = 500;
  let skip = 0;
  let total = 0;
  const transactions: ApiTransaction[] = [];
  do {
    const res = await fetchTransactions({ ...params, limit: pageSize, skip });
    total = res.total;
    transactions.push(...res.transactions);
    skip += res.transactions.length;
    if (res.transactions.length === 0) break;
  } while (skip < total);
  return transactions;
}

export const normalizeLegacyTransactions = (opts?: { limit?: number; all?: boolean }) =>
  api.post<{ success: boolean; scanned: number; modified: number }>("/api/dashboard/transactions/normalize-legacy", {
    limit: opts?.limit ?? 500,
    all: opts?.all ?? true,
  });

export const updateTransaction = (id: string, body: Record<string, unknown>) =>
  api.patch<ApiTransaction>(`/api/dashboard/transactions/${id}`, body);

/** Create a transaction linked to an order (e.g. when user pays via QR sent from Sent to user). */
export const createTransaction = (body: { orderId: string; [key: string]: unknown }) =>
  api.post<ApiTransaction>("/api/dashboard/transactions", body);

// Payouts (settlement batches for reconciliation)
export interface ApiPayout {
  id: string;
  label: string;
  date: string;
  totalAmount: string | number;
  currency?: string;
  transactionCount?: number;
  status: string;
}

export const fetchPayouts = () =>
  api.get<ApiPayout[]>("/api/dashboard/payouts");

// KYC
export const fetchKyc = (params?: { userId?: string; status?: string }) => {
  const qs = new URLSearchParams();
  if (params?.userId) qs.set("userId", params.userId);
  if (params?.status) qs.set("status", params.status);
  return api.get<ApiKycDoc[]>(`/api/dashboard/kyc?${qs}`);
};

export const updateKyc = (id: string, body: { status: string }) =>
  api.patch<{ success: boolean }>(`/api/dashboard/kyc/${id}`, body);

// Security alerts
export const fetchSecurityAlerts = (userId?: string) => {
  const qs = userId ? `?userId=${userId}` : "";
  return api.get<ApiSecurityAlert[]>(`/api/dashboard/security-alerts${qs}`);
};

// App settings
export const fetchAppSettings = (userId?: string) => {
  const qs = userId ? `?userId=${userId}` : "";
  return api.get<Record<string, unknown>[]>(`/api/dashboard/app-settings${qs}`);
};

// Callbacks
export const fetchCallbacks = (params?: { status?: string; limit?: number }) => {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  qs.set("limit", String(params?.limit ?? 500));
  return api.get<ApiCallback[]>(`/api/dashboard/callbacks?${qs}`);
};

export const updateCallback = (
  id: string,
  body: { status?: string; replies?: { admin: string; text: string; at: string }[]; notes?: string },
) => api.patch<ApiCallback>(`/api/dashboard/callbacks/${id}`, body);

export const fetchSupportRequests = (limit = 500) =>
  api.get<ApiSupportRequest[]>(`/api/dashboard/support-requests?limit=${limit}`);

export const updateSupportRequest = (
  id: string,
  body: { status?: string; replies?: { admin: string; text: string; at: string }[] },
) => api.patch<ApiSupportRequest>(`/api/dashboard/support-requests/${id}`, body);

// Chat
export const fetchChatConversations = () =>
  api.get<ApiChatConversation[]>("/api/dashboard/chats");

export const fetchChatMessages = (orderId: string) =>
  api.get<ApiChatMessage[]>(`/api/dashboard/chats/${orderId}`);

export const sendChatMessage = (orderId: string, text: string) =>
  api.post<ApiChatMessage>(`/api/dashboard/chats/${orderId}`, { text });

// Scheduled calls
export const fetchScheduledCalls = (params?: { orderId?: string }) => {
  const qs = params?.orderId ? `?orderId=${encodeURIComponent(params.orderId)}` : "";
  return api.get<ApiScheduledCall[]>(`/api/dashboard/scheduled-calls${qs}`);
};

export const updateScheduledCall = (
  id: string,
  body: {
    status?: string;
    verified?: boolean;
    contact?: {
      contactMethod?: "Mobile" | "Email";
      note?: string;
      conversationScenario?: string;
      admin?: string;
    };
  }
) => api.patch<{ success: boolean; contactHistory?: ApiScheduledCallContactEntry[] }>(`/api/dashboard/scheduled-calls/${id}`, body);

export const createScheduledCallContact = (body: {
  orderId: string;
  userId?: string;
  contactMethod?: "Mobile" | "Email";
  note?: string;
  conversationScenario?: string;
  admin?: string;
}) => api.post<ApiScheduledCall>("/api/dashboard/scheduled-calls", body);

// Account deletions
export const fetchAccountDeletions = (status?: string) => {
  const qs = status && status !== "all" ? `?status=${encodeURIComponent(status)}` : "";
  return api.get<ApiAccountDeletion[]>(`/api/dashboard/account-deletions${qs}`);
};

export const fetchAccountDeletionMetrics = () =>
  api.get<ApiAccountDeletionMetrics>("/api/dashboard/account-deletions/metrics");

export const updateAccountDeletion = (id: string, body: { status: string; note?: string }) =>
  api.patch<{ success: boolean; deletion?: ApiAccountDeletion }>(`/api/dashboard/account-deletions/${id}`, body);

// Login history
export const fetchLoginHistory = (userId?: string) => {
  const qs = userId ? `?userId=${userId}` : "";
  return api.get<ApiLoginHistoryEntry[]>(`/api/dashboard/login-history${qs}`);
};

// ══════════════════════════════════════════════
// PHASE 3 — NEW MODULE API FUNCTIONS
// ══════════════════════════════════════════════

// --- Notifications ---
export interface ApiNotification {
  id: string;
  title: string;
  message?: string;
  body?: string;
  type: string;
  read: boolean;
  readAt?: string;
  targetUserId?: string;
  userId?: string;
  orderId?: string;
  data?: {
    orderId?: string;
    userId?: string;
    linkType?: string;
    [key: string]: unknown;
  };
  createdAt: string;
}

export const fetchNotifications = (readFilter?: boolean) => {
  const qs = readFilter === false ? "?read=false" : "";
  return api.get<ApiNotification[]>(`/api/dashboard/notifications${qs}`);
};
export const createNotification = (body: { title: string; message?: string; type?: string }) => api.post<ApiNotification>("/api/dashboard/notifications", body);
export const markNotificationRead = (id: string) => api.patch<{ success: boolean }>(`/api/dashboard/notifications/${id}/read`, {});
export const deleteNotification = (id: string) => api.delete<{ success: boolean }>(`/api/dashboard/notifications/${id}`);

// --- Audit Log ---
export interface ApiAuditEntry {
  id: string;
  action: string;
  type: string;
  details: string;
  actor: string;
  actorId?: string;
  targetId?: string;
  targetType?: string;
  createdAt: string;
}

export const fetchAuditLog = (params?: { type?: string; search?: string; page?: number; limit?: number }) => {
  const qs = new URLSearchParams();
  if (params?.type) qs.set("type", params.type);
  if (params?.search) qs.set("search", params.search);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.limit) qs.set("limit", String(params.limit));
  const q = qs.toString();
  return api.get<{ entries: ApiAuditEntry[]; total: number; page: number; limit: number }>(`/api/dashboard/audit-log${q ? `?${q}` : ""}`);
};
export const createAuditEntry = (body: { action: string; type?: string; details?: string }) => api.post<ApiAuditEntry>("/api/dashboard/audit-log", body);

// --- Help & Documentation (dashboard admin help) ---
export interface ApiHelpFaq { id: string; q: string; a: string; }
export interface ApiHelpQuickLink { id: string; icon?: string; label: string; description: string; }

export const fetchHelpFaqs = () => api.get<ApiHelpFaq[]>("/api/dashboard/help/faqs");
export const fetchHelpQuickLinks = () => api.get<ApiHelpQuickLink[]>("/api/dashboard/help/quick-links");

// --- Analytics ---
export interface ApiAnalyticsOverview { totalUsers: number; totalOrders: number; totalTransactions: number; tradingVolume: number; }
export interface ApiTradingVolume { date: string; volume: number; count: number; }
export interface ApiMineralCategory { mineral: string; count: number; totalValue: number; }
export interface ApiTopUser { userId: string; name: string; email: string; totalVolume: number; txCount: number; }
export interface ApiRegionalData { region: string; userCount: number; }

export const fetchAnalyticsOverview = (days?: number) =>
  api.get<ApiAnalyticsOverview>(
    `/api/dashboard/analytics/overview${days && days > 0 ? `?days=${days}` : ""}`,
  );
export const fetchTradingVolume = (days = 30) =>
  api.get<ApiTradingVolume[]>(`/api/dashboard/analytics/trading-volume?days=${days}`);
export const fetchMineralCategories = (days?: number) =>
  api.get<ApiMineralCategory[]>(
    `/api/dashboard/analytics/mineral-categories${days && days > 0 ? `?days=${days}` : ""}`,
  );
export const fetchTopUsers = (limit = 10, days?: number) => {
  const qs = new URLSearchParams();
  qs.set("limit", String(limit));
  if (days && days > 0) qs.set("days", String(days));
  return api.get<ApiTopUser[]>(`/api/dashboard/analytics/top-users?${qs}`);
};
export const fetchRegionalData = (days?: number) =>
  api.get<ApiRegionalData[]>(
    `/api/dashboard/analytics/regional${days && days > 0 ? `?days=${days}` : ""}`,
  );

export interface ApiAnalyticsSummary {
  days: number;
  totalOrders: number;
  totalRevenue: number;
  activeOrders: number;
  pendingPayments: number;
  buyOrders: number;
  sellOrders: number;
  statusCounts: Record<string, number>;
}

export const fetchAnalyticsSummary = (days = 30) =>
  api.get<ApiAnalyticsSummary>(`/api/dashboard/analytics/summary?days=${days}`);

// --- FX / Multi-currency ---
export interface ApiFxRate {
  pair: string;
  rate: number;
  change: number;
}

export const fetchFxRates = () =>
  api.get<ApiFxRate[]>("/api/dashboard/fx-rates");

export interface ApiRevenueBreakdown {
  platformFees: number;
  testingFees: number;
  logisticsFees: number;
  bankCharges: number;
}

export const fetchRevenueBreakdown = () =>
  api.get<ApiRevenueBreakdown>("/api/dashboard/revenue-breakdown");

export interface ApiFinancialSummary {
  range: string;
  buy: { totalRevenue: number; pendingPayment: number; completed: number };
  sell: { totalOrders: number; paymentReleased: number; completed: number };
  transactions: { total: number; failed: number; completed: number };
}

export const fetchFinancialSummary = (range = "all") =>
  api.get<ApiFinancialSummary>(`/api/dashboard/financial/summary?range=${encodeURIComponent(range)}`);

// --- Content / CMS ---
/** targetPage: splash | onboarding_1 | onboarding_2 | onboarding_3 | home | buy | sell | artisanal. position: 0-based slot index. App fetches by targetPage and position. */
export interface ApiBanner {
  id: string;
  title: string;
  /** Optional tag e.g. "SPONSORED" shown as pill on banner. */
  sponsoredTag?: string;
  /** Subtitle/description text below title (e.g. "Join industry leaders in Dubai. Early bird tickets available."). */
  description?: string;
  imageUrl: string;
  /** S3 key for uploaded image; when set, backend returns fresh presigned imageUrl on GET. */
  imageKey?: string;
  targetPage: string;
  linkUrl: string;
  position: number;
  /** cover | contain */
  fitMode?: "cover" | "contain";
  /** Horizontal image shift in percent (-100..100). */
  offsetX?: number;
  /** Vertical image shift in percent (-100..100). */
  offsetY?: number;
  /** Visual zoom multiplier (0.5..3). */
  zoom?: number;
  active: boolean;
  clicks: number;
  createdAt: string;
}
/** chapters: clickable timestamps to start video from that second in app. */
export interface ApiVideoChapter { label: string; startSec: number; }
export interface ApiVideo { id: string; title: string; url: string; description: string; category: string; views: number; createdAt: string; chapters?: ApiVideoChapter[]; subtitle?: string; duration?: string; xpReward?: string; }
/** Items shown in app market insights; add/remove in dashboard syncs to app. Title = label; optional content shows below in app. */
export interface ApiMarketInsight { id: string; label: string; content?: string; trend?: string; type?: string; enabled?: boolean; }
/** Items shown in app recent activity; add/remove in dashboard syncs to app. */
export interface ApiRecentActivity { id: string; title: string; body?: string; type?: string; createdAt: string; }

export const fetchBanners = () => api.get<ApiBanner[]>("/api/dashboard/content/banners");
export const createBanner = (body: Record<string, unknown>) => api.post<ApiBanner>("/api/dashboard/content/banners", body);
export const updateBanner = (id: string, body: Record<string, unknown>) => api.patch<{ success: boolean }>(`/api/dashboard/content/banners/${id}`, body);
export const deleteBanner = (id: string) => api.delete<{ success: boolean }>(`/api/dashboard/content/banners/${id}`);
export const fetchVideos = () => api.get<ApiVideo[]>("/api/dashboard/content/videos");
export const createVideo = (body: Record<string, unknown>) => api.post<ApiVideo>("/api/dashboard/content/videos", body);
export const updateVideo = (id: string, body: Record<string, unknown>) => api.patch<{ success: boolean }>(`/api/dashboard/content/videos/${id}`, body);
export const deleteVideo = (id: string) => api.delete<{ success: boolean }>(`/api/dashboard/content/videos/${id}`);
export const fetchMarketInsights = () => api.get<ApiMarketInsight[]>("/api/dashboard/content/market-insights");
export const createMarketInsight = (body: { label: string; content?: string; trend?: string; type?: string }) => api.post<ApiMarketInsight>("/api/dashboard/content/market-insights", body);
export const updateMarketInsight = (id: string, body: { enabled?: boolean; label?: string; content?: string; trend?: string }) => api.patch<{ success: boolean }>(`/api/dashboard/content/market-insights/${id}`, body);
export const deleteMarketInsight = (id: string) => api.delete<{ success: boolean }>(`/api/dashboard/content/market-insights/${id}`);
export const sendBroadcastNotification = (body: { title: string; body?: string; targetAudience?: { buyers?: boolean; sellers?: boolean } }) => api.post<{ success: boolean; count: number }>("/api/dashboard/notifications/broadcast", body);

/** Legal content shown in app (login screen links). Admin sets here; app fetches via public GET /api/content/legal. */
export interface ApiLegalContent { termsOfService: string; privacyPolicy: string; }
export const fetchLegalContent = () => api.get<ApiLegalContent>("/api/dashboard/content/legal");
export const updateLegalContent = (body: { termsOfService?: string; privacyPolicy?: string }) => api.patch<ApiLegalContent>("/api/dashboard/content/legal", body);

export const fetchRecentActivity = () => api.get<ApiRecentActivity[]>("/api/dashboard/content/recent-activity");
export const createRecentActivity = (body: { title: string; body?: string; type?: string }) => api.post<ApiRecentActivity>("/api/dashboard/content/recent-activity", body);
export const deleteRecentActivity = (id: string) => api.delete<{ success: boolean }>(`/api/dashboard/content/recent-activity/${id}`);

/** Buy module content (step labels, mineral type options, etc.). App fetches via GET /api/content/buy. */
export interface BuyContent {
  quantityStep?: { mineralTypeOptions?: string[]; buyerCategoryOptions?: string[]; [key: string]: unknown };
  [key: string]: unknown;
}
export const fetchBuyContent = () => api.get<BuyContent>("/api/content/buy");
export const updateBuyContent = (body: Partial<BuyContent>) => api.patch<BuyContent>("/api/content/buy", body);

// --- Logistics ---
export interface ApiShipment {
  id: string; orderId: string; origin: string; destination: string; carrier: string;
  mineral: string; weight: string; value: number; status: string; progress: number;
  trackingNumber?: string; trackingUrl?: string; carrierName?: string; contactPhone?: string; contactEmail?: string; notes?: string; shippingAmount?: string; shippingCurrency?: string;
  estimatedDelivery?: string; actualDelivery?: string;
  timeline: { status: string; at: string; note: string }[];
  createdAt: string;
}
export interface ApiLogisticsMetrics { total: number; inTransit: number; delivered: number; damaged: number; inTransitValue: number; onTimeRate: number; damageRate: number; }

export const fetchShipments = (params?: { status?: string; orderId?: string }) => {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.orderId) qs.set("orderId", params.orderId);
  const q = qs.toString();
  return api.get<ApiShipment[]>(`/api/dashboard/logistics/shipments${q ? `?${q}` : ""}`);
};
export const fetchShipment = (id: string) => api.get<ApiShipment>(`/api/dashboard/logistics/shipments/${id}`);
export const createShipment = (body: Record<string, unknown>) => api.post<ApiShipment>("/api/dashboard/logistics/shipments", body);
export const updateShipment = (id: string, body: Record<string, unknown>) => api.patch<{ success: boolean }>(`/api/dashboard/logistics/shipments/${id}`, body);
export const fetchLogisticsMetrics = () => api.get<ApiLogisticsMetrics>("/api/dashboard/logistics/metrics");

export interface ApiLogisticsPartner {
  name: string;
  coverage: string;
  capacity?: string;
  sla?: string;
  img?: string;
  count?: number;
}

export interface ApiLogisticsCoverage {
  hubs: string[];
  ports: string[];
  networks: string[];
}

export const fetchLogisticsPartners = () =>
  api.get<ApiLogisticsPartner[]>("/api/dashboard/logistics/partners");

export const fetchLogisticsCoverage = () =>
  api.get<ApiLogisticsCoverage | null>("/api/dashboard/logistics/coverage");

// --- Insurance ---
export interface ApiInsurancePolicy { id: string; orderId: string; userId?: string; provider: string; coverageType: string; insuredValue: number; premium: number; status: string; expiresAt?: string; createdAt: string; }
export interface ApiInsuranceClaim {
  id: string; policyId: string; orderId: string; reason: string; claimAmount: number; status: string;
  payoutAmount?: number; approvedAt?: string;
  timeline: { action: string; at: string; actor: string; notes?: string }[];
  createdAt: string;
}
export interface ApiInsuranceProvider { id: string; name: string; type: string; contactEmail: string; regions: string[]; coverageTypes: string[]; active: boolean; }
export interface ApiInsuranceMetrics { totalPolicies: number; activePolicies: number; totalClaims: number; pendingClaims: number; totalInsuredValue: number; totalPremiums: number; totalClaimValue: number; lossRatio: number; }

export const fetchInsurancePolicies = (status?: string) => {
  const qs = status ? `?status=${status}` : "";
  return api.get<ApiInsurancePolicy[]>(`/api/dashboard/insurance/policies${qs}`);
};
export const createInsurancePolicy = (body: Record<string, unknown>) => api.post<ApiInsurancePolicy>("/api/dashboard/insurance/policies", body);
export const fetchInsuranceClaims = (status?: string) => {
  const qs = status ? `?status=${status}` : "";
  return api.get<ApiInsuranceClaim[]>(`/api/dashboard/insurance/claims${qs}`);
};
export const createInsuranceClaim = (body: Record<string, unknown>) => api.post<ApiInsuranceClaim>("/api/dashboard/insurance/claims", body);
export const updateInsuranceClaim = (id: string, body: Record<string, unknown>) => api.patch<{ success: boolean }>(`/api/dashboard/insurance/claims/${id}`, body);
export const fetchInsuranceProviders = () => api.get<ApiInsuranceProvider[]>("/api/dashboard/insurance/providers");
export const createInsuranceProvider = (body: Record<string, unknown>) => api.post<ApiInsuranceProvider>("/api/dashboard/insurance/providers", body);
export const fetchInsuranceMetrics = () => api.get<ApiInsuranceMetrics>("/api/dashboard/insurance/metrics");

// --- Partners / Testing ---
export interface ApiTestingLab { id: string; name: string; location: string; certifications: string[]; turnaroundDays: number; contactEmail: string; minerals: string[]; active: boolean; }
export interface ApiTestingOrder {
  id: string; orderId: string; labId?: string; labName: string; mineral: string; testType: string;
  sampleWeight?: string; status: string; progress: number; results?: Record<string, unknown>;
  completedAt?: string; submittedAt: string; createdAt: string;
  workflow?: string;
  company?: string; customLabName?: string; agent?: string; teamMember?: string; visitDate?: string;
  testCost?: number | null; invoice?: string; payStatus?: string; amtPaid?: number | null; payDate?: string;
  internalNotes?: string; reportFileName?: string;
  additionalTestReports?: { fileName: string; uploadedAt?: string }[];
  userId?: string;
  customerCompany?: string; customerAgent?: string; customerVisitDate?: string; customerTestType?: string;
  customerLocation?: string; customerMessage?: string;
  isVerified?: boolean; verifiedAt?: string; verifiedBy?: string;
  sentVia?: string[]; sentAt?: string | null; internalSavedAt?: string;
}
export interface ApiPartnerMetrics { totalLabs: number; activeTests: number; completedTests: number; pendingTests: number; }

export interface ApiPartnerProfile {
  name: string;
  displayName?: string;
  logoUrl?: string;
  regions?: string[];
}

export interface ApiPartnerRegion {
  value: string;
  label: string;
}

export const fetchTestingLabs = () => api.get<ApiTestingLab[]>("/api/dashboard/partners/testing-labs");
export const createTestingLab = (body: Record<string, unknown>) => api.post<ApiTestingLab>("/api/dashboard/partners/testing-labs", body);
export const fetchTestingTestTypes = () => api.get<string[]>("/api/dashboard/partners/testing-test-types");
export const createTestingTestType = (name: string) =>
  api.post<{ success: boolean; name: string }>("/api/dashboard/partners/testing-test-types", { name });
export const fetchActiveTests = (status?: string) => {
  const qs = status ? `?status=${status}` : "";
  return api.get<ApiTestingOrder[]>(`/api/dashboard/partners/active-tests${qs}`);
};
export const createTestingOrder = (body: Record<string, unknown>) => api.post<ApiTestingOrder>("/api/dashboard/partners/active-tests", body);
export const updateTestingOrder = (id: string, body: Record<string, unknown>) => api.patch<{ success: boolean }>(`/api/dashboard/partners/active-tests/${id}`, body);

export async function uploadTestingReportFile(testId: string, file: File): Promise<{ success: boolean; reportFileName?: string }> {
  const API_URL = (import.meta.env.VITE_API_URL && String(import.meta.env.VITE_API_URL).trim()) || (import.meta.env.DEV ? "" : "http://localhost:5000");
  const DASHBOARD_SECRET = String(import.meta.env.VITE_DASHBOARD_SECRET ?? "").trim();
  const { getToken } = await import("./api");
  const form = new FormData();
  form.append("file", file);
  const headers: Record<string, string> = { "x-dashboard-key": DASHBOARD_SECRET };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_URL.replace(/\/$/, "")}/api/dashboard/partners/active-tests/${encodeURIComponent(testId)}/report`, {
    method: "POST",
    headers,
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Upload failed");
  return data as { success: boolean; reportFileName?: string };
}

export async function uploadTestingAdditionalReportFile(
  testId: string,
  file: File,
): Promise<{ success: boolean; fileName?: string }> {
  const API_URL = (import.meta.env.VITE_API_URL && String(import.meta.env.VITE_API_URL).trim()) || (import.meta.env.DEV ? "" : "http://localhost:5000");
  const DASHBOARD_SECRET = String(import.meta.env.VITE_DASHBOARD_SECRET ?? "").trim();
  const { getToken } = await import("./api");
  const form = new FormData();
  form.append("file", file);
  const headers: Record<string, string> = { "x-dashboard-key": DASHBOARD_SECRET };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(
    `${API_URL.replace(/\/$/, "")}/api/dashboard/partners/active-tests/${encodeURIComponent(testId)}/additional-report`,
    { method: "POST", headers, body: form },
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Upload failed");
  return data as { success: boolean; fileName?: string };
}

export const fetchPartnerMetrics = () => api.get<ApiPartnerMetrics>("/api/dashboard/partners/metrics");

export const fetchPartnerProfiles = () =>
  api.get<ApiPartnerProfile[]>("/api/dashboard/partners/profiles");

export const fetchPartnerRegions = () =>
  api.get<ApiPartnerRegion[]>("/api/dashboard/partners/regions");

/** Third-party logistics rows (MongoDB `shipments` by orderId). */
export interface ApiPartnerThirdPartyLogistics {
  id: string;
  orderId: string;
  companyName?: string;
  trackingNumber: string;
  trackingUrl: string;
  submittedAt?: string;
  contactPhone?: string;
  contactEmail?: string;
  companyDetails?: string;
  uploadedDocuments?: string[];
  status?: string;
  expectedDeliveryDate?: string;
  deliveredAt?: string;
  testingPartner?: string;
  shippingAmount?: string;
  shippingCurrency?: string;
  shipmentId?: string;
}

export const fetchPartnerThirdPartyLogistics = () =>
  api.get<ApiPartnerThirdPartyLogistics[]>("/api/dashboard/partners/third-party-logistics");

export const upsertPartnerThirdPartyLogistics = (body: Record<string, unknown>) =>
  api.post<ApiPartnerThirdPartyLogistics>("/api/dashboard/partners/third-party-logistics", body);

export interface ApiCertificationReport {
  id: string;
  issueDate: string;
  expiryDate: string;
  mineral: string;
  status: string;
}
export const fetchCertificationReports = () => api.get<ApiCertificationReport[]>("/api/dashboard/partners/certification-reports");

// --- Admin Settings ---
export interface ApiAdminRole { id: string; name: string; permissions: Record<string, boolean>; description: string; createdAt: string; }
export interface ApiIntegration { id: string; name: string; type: string; apiKey: string; webhookUrl: string; enabled: boolean; config?: Record<string, unknown>; createdAt: string; }
export interface ApiAdminUser { id: string; name: string; email: string; role: string; status: string; createdAt: string; }

export const fetchAdminRoles = () => api.get<ApiAdminRole[]>("/api/dashboard/admin/roles");
export const createAdminRole = (body: Record<string, unknown>) => api.post<ApiAdminRole>("/api/dashboard/admin/roles", body);
export const updateAdminRole = (id: string, body: Record<string, unknown>) => api.patch<{ success: boolean }>(`/api/dashboard/admin/roles/${id}`, body);
export const fetchIntegrations = () => api.get<ApiIntegration[]>("/api/dashboard/admin/integrations");
export const createIntegration = (body: Record<string, unknown>) => api.post<ApiIntegration>("/api/dashboard/admin/integrations", body);
export const updateIntegration = (id: string, body: Record<string, unknown>) => api.patch<{ success: boolean }>(`/api/dashboard/admin/integrations/${id}`, body);
export const fetchAdminUsers = () => api.get<ApiAdminUser[]>("/api/dashboard/admin/admins");
export const createAdminUser = (body: {
  name: string;
  email: string;
  password: string;
  role: string;
}) => api.post<ApiAdminUser>("/api/dashboard/admin/admins", body);
export const updateAdminUser = (id: string, body: Record<string, unknown>) => api.patch<{ success: boolean }>(`/api/dashboard/admin/admins/${id}`, body);
export const deleteAdminUser = (id: string) => api.delete<{ success: boolean }>(`/api/dashboard/admin/admins/${id}`);

export interface ApiAccessRequest {
  id: string;
  email: string;
  name: string;
  company: string;
  requestedRole: string;
  submittedAt: string;
  status: "pending" | "approved" | "rejected";
  jobTitle?: string;
  department?: string;
  phone?: string;
  businessJustification?: string;
}

export const fetchAccessRequests = (params?: { status?: string }) => {
  const q = params?.status ? `?status=${encodeURIComponent(params.status)}` : "";
  return api.get<ApiAccessRequest[]>(`/api/dashboard/access-requests${q}`);
};

export const createAccessRequest = (body: Record<string, unknown>) =>
  api.post<ApiAccessRequest>("/api/dashboard/access-requests", body);

export const updateAccessRequest = (id: string, body: { status: "pending" | "approved" | "rejected" }) =>
  api.patch<ApiAccessRequest>(`/api/dashboard/access-requests/${id}`, body);

export interface DashboardSearchResult {
  users: { id: string; name: string; email: string; phone: string }[];
  orders: { id: string; orderId: string; mineral: string; type: string; status: string }[];
  minerals: { id: string; name: string; symbol: string; category: string }[];
}

export const fetchDashboardSearch = (q: string) =>
  api.get<DashboardSearchResult>(`/api/dashboard/search?q=${encodeURIComponent(q)}`);

// --- Logged-in admin (My account) ---
export interface DashboardMe {
  id: string;
  name: string;
  email: string;
  role: string;
  status?: string;
  updatedAt?: string | null;
  createdAt?: string | null;
}

export const fetchDashboardMe = () => api.get<DashboardMe>("/api/dashboard/me");

export const updateDashboardProfile = (body: {
  name?: string;
  email?: string;
  currentPassword?: string;
}) => api.patch<DashboardMe>("/api/dashboard/me", body);

export const changeDashboardPassword = (body: { currentPassword: string; newPassword: string }) =>
  api.patch<{ ok: boolean }>("/api/dashboard/me/password", body);

// --- Platform Settings (general config, security, notification prefs) ---
export interface ApiPlatformSettings {
  platformName: string;
  supportEmail: string;
  defaultCurrency: string;
  timezone: string;
  enforce2FA: boolean;
  sessionTimeoutMins: number;
  strictKYCMode: boolean;
  emailAlerts?: boolean;
  newOrders?: boolean;
  newUsers?: boolean;
  systemUpdates?: boolean;
  marketing?: boolean;
}

export const fetchPlatformSettings = () => api.get<ApiPlatformSettings>("/api/dashboard/platform-settings");
export const updatePlatformSettings = (body: Partial<ApiPlatformSettings>) => api.patch<{ success: boolean }>("/api/dashboard/platform-settings", body);

// ══════════════════════════════════════════════
// REMAINING MODULES — Minerals, Listings, Facilities, Call History, Compliance
// ══════════════════════════════════════════════

// --- Minerals (Buy Minerals catalog; GET is public) ---
/** Limited availability: string (e.g. "50 kg only available") or object for UI toggle + qty + unit. */
export type ApiAvailability = string | { enabled: boolean; quantity?: number; unit?: string };

export interface ApiMineral {
  id: string;
  name: string;
  category?: string;
  subCategory?: string;
  image?: string;
  price?: string;
  description?: string;
  subProductDescription?: string;
  origin?: string;
  purity?: string;
  unit?: string;
  /** Units allowed for this mineral (e.g. ["g", "ct", "kg"]). Empty = all four. */
  allowedUnits?: string[];
  mineralTypes?: string[];
  institutionalBuyerCategories?: string[];
  verificationStatus?: string;
  /** Limited availability: "X g/kg only available". */
  availability?: ApiAvailability;
  availableQuantity?: number;
  availableQuantityUnit?: string;
  minAllocation?: number;
  minAllocationUnit?: string;
  /** When true, mineral appears in app Buy flow (dashboard → app). Default true if omitted. */
  availableForBuy?: boolean;
  /** When true, mineral appears in app Sell flow (dashboard → app). Default true if omitted. */
  availableForSell?: boolean;
}

export const fetchMinerals = (category?: string) => {
  const qs = category ? `?category=${encodeURIComponent(category)}` : "";
  return api.get<ApiMineral[]>(`/api/minerals${qs}`);
};
export const createMineral = (body: {
  name: string;
  id?: string;
  category?: string;
  subCategory?: string;
  imageUrl?: string;
  priceDisplay?: string;
  /** Price per unit (e.g. MT, kg, g, ct). */
  unit?: string;
  description?: string;
  subProductDescription?: string;
  origin?: string;
  purity?: string;
  sortOrder?: number;
  mineralTypes?: string[];
  institutionalBuyerCategories?: string[];
  verificationStatus?: string;
  availability?: ApiAvailability;
  availableQuantity?: number;
  availableQuantityUnit?: string;
  minAllocation?: number;
  minAllocationUnit?: string;
  allowedUnits?: string[];
  availableForBuy?: boolean;
  availableForSell?: boolean;
}) =>
  api.post<ApiMineral>("/api/minerals", body);
export const updateMineral = (
  id: string,
  body: Partial<{
    id: string;
    name: string;
    category: string;
    subCategory: string;
    imageUrl: string;
    priceDisplay: string;
    unit: string;
    description: string;
    subProductDescription: string;
    origin: string;
    purity: string;
    sortOrder: number;
    mineralTypes: string[];
    institutionalBuyerCategories: string[];
    verificationStatus: string;
    availability: ApiAvailability;
    availableQuantity: number;
    availableQuantityUnit: string;
    minAllocation: number;
    minAllocationUnit: string;
    allowedUnits: string[];
    availableForBuy: boolean;
    availableForSell: boolean;
  }>
) =>
  api.patch<ApiMineral>(`/api/minerals/${id}`, body);
export const deleteMineral = (id: string) => api.delete<{ success?: boolean }>(`/api/minerals/${id}`);
/** Remove all minerals from the catalog (e.g. before re-importing from Master Sheet). */
export const clearAllMinerals = () =>
  api.delete<{ success: boolean; deletedCount: number }>("/api/minerals/clear");
/** Set verification status for all minerals (e.g. set all to Verified). */
export const bulkSetMineralVerificationStatus = (
  verificationStatus: "Verified" | "Pending" | "Rejected",
  options?: { onlyPending?: boolean }
) =>
  api.patch<{ success: boolean; modifiedCount: number; matchedCount: number }>("/api/minerals/bulk-verification", {
    verificationStatus,
    ...(options?.onlyPending ? { onlyPending: true } : {}),
  });

/** For Buy list (from app): clear subProductDescription and set verificationStatus=Verified for minerals available for Buy. */
export const bulkCleanFromAppMinerals = () =>
  api.patch<{ success: boolean; modifiedCount: number; matchedCount: number }>("/api/dashboard/minerals/bulk-clean-from-app", {});

/** Copy resolved stock onto every mineral so the mobile app shows quantity + unit (run after import or once per deploy). */
export const bulkNormalizeMineralStock = () =>
  api.patch<{ success: boolean; matchedCount: number; modifiedCount: number; message?: string }>(
    "/api/minerals/bulk-normalize-stock",
    {}
  );

/** Reference to last uploaded master sheet (.xlsx) in admin S3 — call after POST /api/upload in import flow. */
export const saveMasterSheetCatalogMeta = (payload: { s3Key: string; fileName: string }) =>
  api.post<{ success: boolean }>("/api/dashboard/catalog/master-sheet-meta", payload);

/** Presigned GET URL for the archived workbook (no local project copy needed). */
export const getMasterSheetCatalogDownload = () =>
  api.get<{ url: string; fileName: string; updatedAt?: string }>("/api/dashboard/catalog/master-sheet-download");

// --- Listings (Sell Submissions; dashboard auth + ?all=1) ---
export interface ApiListing {
  id: string;
  userId: string;
  mineralId: string;
  category?: string;
  quantity: number;
  unit: string;
  type: string;
  status: string;
  photos?: { url?: string }[];
  extractionDate?: string;
  originYear?: number;
  verificationStatus?: string;
  createdAt: string;
  updatedAt: string;
}

/** Dashboard: fetch all listings (sell submissions from app). Backend supports ?limit= up to 2000; default 500. */
export const fetchListings = (limit = 500) => api.get<ApiListing[]>(`/api/listings?all=1&limit=${Math.min(limit, 2000)}`);
export const updateListing = (id: string, body: Record<string, unknown>) => api.patch<ApiListing>(`/api/listings/${id}`, body);
export const deleteListing = (id: string) => api.delete<{ success: boolean }>(`/api/listings/${id}`);

// --- Facilities ---
export interface ApiFacility {
  id: string;
  name: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone: string;
  email: string;
  status: string;
  isPrimary: boolean;
  isSaved: boolean;
  permitNumber: string;
  addedVia: string;
  addedAt: string;
  usageCount: { buy: number; sell: number };
  usageHistory: unknown[];
}

export const fetchFacilities = () => api.get<ApiFacility[]>("/api/dashboard/facilities");
export const createFacility = (body: Record<string, unknown>) => api.post<ApiFacility>("/api/dashboard/facilities", body);
export const deleteFacility = (id: string) => api.delete<{ success: boolean }>(`/api/dashboard/facilities/${id}`);

// --- Call history ---
export interface ApiCallHistoryEntry {
  id: string;
  phoneNumber: string;
  normalizedPhone: string;
  orderId?: string;
  userId?: string;
  userName?: string;
  contextLabel?: string;
  at: string;
  note?: string;
  admin?: string;
  teamMembers?: string[];
  conversationScenario?: string;
  callRecordingUrl?: string;
  contactMethod: "Mobile" | "Email";
  type: "call" | "email";
  status?: "pending" | "verified";
  /** Previous versions when admin updates conversation (old data). */
  conversationHistory?: { at: string; note: string; conversationScenario: string }[];
}

export const fetchCallHistory = () => api.get<ApiCallHistoryEntry[]>("/api/dashboard/call-history");
export const createCallHistory = (body: {
  phoneNumber: string;
  orderId?: string;
  userId?: string;
  userName?: string;
  contextLabel?: string;
  note?: string;
  admin?: string;
  teamMembers?: string[];
  conversationScenario?: string;
  callRecordingUrl?: string;
  contactMethod?: "Mobile" | "Email";
  type?: "call" | "email";
  status?: "pending" | "verified";
}) => api.post<ApiCallHistoryEntry>("/api/dashboard/call-history", body);

export const updateCallHistory = (id: string, body: {
  note?: string;
  admin?: string;
  teamMembers?: string[];
  conversationScenario?: string;
  callRecordingUrl?: string;
  status?: "pending" | "verified";
}) => api.patch<ApiCallHistoryEntry>(`/api/dashboard/call-history/${id}`, body);

export const deleteCallHistory = (id: string) =>
  api.delete<{ success?: boolean }>(`/api/dashboard/call-history/${id}`);

// --- Compliance verifications & alerts ---
export interface ApiComplianceVerification {
  id: string;
  name: string;
  type: string;
  status: string;
  score: number;
  country: string;
  countryName: string;
  docs: number;
  totalDocs: number;
  issues: string[];
  updated: string;
  avatar: string;
}

export interface ApiComplianceAlert {
  id: string;
  entity: string;
  issue: string;
  status: string;
  admin: string;
}

export const fetchComplianceVerifications = () => api.get<ApiComplianceVerification[]>("/api/dashboard/compliance/verifications");
export const fetchComplianceAlerts = () => api.get<ApiComplianceAlert[]>("/api/dashboard/compliance/alerts");

export interface ApiComplianceMetrics {
  pieData: { name: string; value: number; color: string }[];
  trendData: { day: string; time: number }[];
  pendingKyc?: number;
  complianceIssues?: number;
  avgVerificationTime?: number;
}

export const fetchComplianceMetrics = () =>
  api.get<ApiComplianceMetrics>("/api/dashboard/compliance/metrics");

export const updateKycStatus = (id: string, status: string) =>
  api.patch<{ success: boolean }>(`/api/dashboard/kyc/${id}`, { status });
