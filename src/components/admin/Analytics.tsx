import { useCallback, useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "../ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import { useDashboardStore } from "../../store/dashboardStore";
import type { Order } from "../../store/dashboardStore";
import {
  fetchAnalyticsOverview,
  fetchTradingVolume,
  fetchMineralCategories,
  fetchTopUsers,
  fetchRegionalData,
  fetchAnalyticsSummary,
  type ApiAnalyticsOverview,
  type ApiAnalyticsSummary,
  type ApiTradingVolume,
  type ApiMineralCategory,
  type ApiTopUser,
  type ApiRegionalData,
} from "../../lib/dashboardApi";
import { orderRecordDate } from "../../lib/financialDateRange";

const CATEGORY_SEGMENT_COLORS = ["#10b981", "#3b82f6", "#f59e0b", "#a855f7", "#f43f5e", "#06b6d4", "#f97316", "#6366f1"];

function formatVolume(v: number): string {
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

function parseOrderAmount(o: Order): number {
  const ext = o as Order & { lcAmount?: unknown; paymentAmount?: unknown };
  const lc = ext.lcAmount;
  if (typeof lc === "number" && !Number.isNaN(lc)) return lc;
  const pay = ext.paymentAmount;
  if (typeof pay === "number" && !Number.isNaN(pay)) return pay;
  if (typeof pay === "string") {
    const n = parseFloat(String(pay).replace(/[^0-9.-]/g, ""));
    if (!Number.isNaN(n)) return n;
  }
  const ai = parseFloat(String(o.aiEstimatedAmount ?? "").replace(/[^0-9.-]/g, ""));
  return Number.isNaN(ai) ? 0 : ai;
}

function normalizeVolumeRows(raw: ApiTradingVolume[] | { data?: ApiTradingVolume[] }): ApiTradingVolume[] {
  const arr = Array.isArray(raw) ? raw : raw?.data ?? [];
  return arr.map((d) => ({ date: d.date, volume: Number(d.volume) || 0, count: Number(d.count) || 0 }));
}

function filterOrdersByDays(orders: Order[], days: number): Order[] {
  const since = new Date(Date.now() - days * 86400000);
  return orders.filter((o) => {
    const d = orderRecordDate(o);
    return d ? d >= since : false;
  });
}

export function AnalyticsInsights() {
  const { state } = useDashboardStore();
  const [dayFilter, setDayFilter] = useState(30);
  const [loading, setLoading] = useState(true);
  const [volumeLoading, setVolumeLoading] = useState(true);
  const [volumeLoadError, setVolumeLoadError] = useState<string | null>(null);
  const [apiSummary, setApiSummary] = useState<ApiAnalyticsSummary | null>(null);
  const [overview, setOverview] = useState<ApiAnalyticsOverview | null>(null);
  const [volumeData, setVolumeData] = useState<ApiTradingVolume[]>([]);
  const [categories, setCategories] = useState<ApiMineralCategory[]>([]);
  const [topUsers, setTopUsers] = useState<ApiTopUser[]>([]);
  const [regionalData, setRegionalData] = useState<ApiRegionalData[]>([]);

  const registryUsers = state.registryUsers ?? [];
  const buyOrders = useMemo(
    () => filterOrdersByDays(state.buyOrders ?? [], dayFilter),
    [state.buyOrders, dayFilter],
  );
  const sellOrders = useMemo(
    () => filterOrdersByDays(state.sellOrders ?? [], dayFilter),
    [state.sellOrders, dayFilter],
  );
  const allOrders = useMemo(() => [...buyOrders, ...sellOrders], [buyOrders, sellOrders]);

  const totalOrders = allOrders.length;

  const totalRevenue = allOrders
    .filter((o) => o.status === "Order Completed" || o.status === "Completed")
    .reduce((sum, o) => sum + parseOrderAmount(o), 0);

  const activeOrders = allOrders.filter(
    (o) => !["Order Completed", "Completed", "Cancelled"].includes(o.status),
  ).length;

  const pendingPayments =
    sellOrders.filter((o) => {
      const ext = o as Order & { paymentType?: string; lcType?: unknown };
      return !!(ext.paymentType || ext.lcType) && o.mineralCollected !== true;
    }).length +
    buyOrders.filter((o) => o.status === "Payment Initiated" || o.status === "Price Confirmed").length;

  const pipelineSteps = [
    {
      label: "Submitted",
      count: allOrders.filter((o) => o.status === "Order Submitted" || o.status === "Awaiting Contact").length,
    },
    {
      label: "Contact",
      count: allOrders.filter((o) => o.status === "Contact Confirmed" || o.status === "Awaiting Team Contact").length,
    },
    {
      label: "Testing",
      count: allOrders.filter((o) =>
        ["Testing Assigned", "Testing Scheduled", "Testing Confirmed", "Sample Test Required"].includes(o.status),
      ).length,
    },
    {
      label: "Payment",
      count: allOrders.filter((o) =>
        ["Payment Initiated", "Price Confirmed", "LC/Payment Issued"].includes(o.status),
      ).length,
    },
    {
      label: "Completed",
      count: allOrders.filter((o) => o.status === "Order Completed" || o.status === "Completed").length,
    },
  ];

  const lcCount = allOrders.filter((o) => {
    const ext = o as Order & { paymentType?: string; lcType?: unknown; lcNumber?: string };
    return ext.paymentType === "LC" || !!ext.lcType || !!ext.lcNumber;
  }).length;

  const bankCount = allOrders.filter((o) => {
    const ext = o as unknown as { paymentType?: string; transferRef?: string };
    return ext.paymentType === "BankTransfer" || ext.paymentType === "Bank Transfer" || !!ext.transferRef;
  }).length;

  const totalPayments = lcCount + bankCount;

  const newUsersThisMonth = state.registryUsers.filter((u) => {
    if (!u.lastActive) return false;
    const d = new Date(u.lastActive);
    const now = new Date();
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).length;

  const testingStats = {
    assigned: allOrders.filter((o) => o.status === "Testing Assigned").length,
    scheduled: allOrders.filter((o) => o.status === "Testing Scheduled").length,
    confirmed: allOrders.filter((o) => {
      const ext = o as Order & { testingPipelineStatus?: string };
      return o.status === "Testing Confirmed" || ext.testingPipelineStatus === "Confirmed";
    }).length,
    pending: allOrders.filter((o) => o.status === "Sample Test Required").length,
  };

  const userPhoneMap = new Map<string, string>();
  registryUsers.forEach((u) => {
    if (u.id && u.phone) {
      userPhoneMap.set(u.id, u.phone);
    }
  });

  const isIndianPhone = (phone: string) => phone.startsWith("+91") || phone.startsWith("0091");

  const domesticCount = allOrders.filter((o) => {
    const phone = o.userId ? userPhoneMap.get(o.userId) ?? "" : "";
    if (!phone) return false;
    return isIndianPhone(phone);
  }).length;

  const internationalCount = allOrders.filter((o) => {
    const phone = o.userId ? userPhoneMap.get(o.userId) ?? "" : "";
    if (!phone) return false;
    return !isIndianPhone(phone);
  }).length;

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setVolumeLoading(true);
      setVolumeLoadError(null);
      const [summaryRes, ovRes, volRes, catRes, usrRes, regRes] = await Promise.allSettled([
        fetchAnalyticsSummary(dayFilter),
        fetchAnalyticsOverview(dayFilter),
        fetchTradingVolume(dayFilter),
        fetchMineralCategories(dayFilter),
        fetchTopUsers(10, dayFilter),
        fetchRegionalData(dayFilter),
      ]);
      if (cancelled) return;
      if (summaryRes.status === "fulfilled") setApiSummary(summaryRes.value);
      else setApiSummary(null);
      if (ovRes.status === "fulfilled") setOverview(ovRes.value);
      if (catRes.status === "fulfilled") setCategories(catRes.value);
      else setCategories([]);
      if (usrRes.status === "fulfilled") setTopUsers(usrRes.value);
      else setTopUsers([]);
      if (regRes.status === "fulfilled") setRegionalData(regRes.value);
      else setRegionalData([]);
      if (volRes.status === "fulfilled") {
        setVolumeData(normalizeVolumeRows(volRes.value as ApiTradingVolume[] | { data?: ApiTradingVolume[] }));
        setVolumeLoadError(null);
      } else {
        setVolumeLoadError(volRes.reason instanceof Error ? volRes.reason.message : "Failed to load trading volume");
        setVolumeData([]);
      }
      setLoading(false);
      setVolumeLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [dayFilter]);

  const volumeSum = useMemo(
    () => volumeData.reduce((s, d) => s + (Number(d.volume) || 0), 0),
    [volumeData],
  );

  const volumeBars = useMemo(() => {
    if (volumeData.length === 0) return [];
    const maxVol = Math.max(...volumeData.map((d) => d.volume), 1);
    return volumeData.map((d) => Math.round((d.volume / maxVol) * 100));
  }, [volumeData]);

  const categoryItems = useMemo(() => {
    if (categories.length === 0) {
      return [];
    }
    const totalVal = categories.reduce((s, c) => s + c.totalValue, 0) || 1;
    return categories.map((c, i) => ({
      name: c.mineral,
      color: CATEGORY_SEGMENT_COLORS[i % CATEGORY_SEGMENT_COLORS.length],
      percentage: Math.round((c.totalValue / totalVal) * 100),
    }));
  }, [categories]);

  const totalUsers = state.registryUsers.length;
  const usersUnderReview = state.registryUsers.filter((u) => u.status === "Under Review" || u.status === "Not Submitted").length;

  const regionalItems = useMemo(() => {
    if (regionalData.length === 0) return [];
    const maxCount = Math.max(...regionalData.map((r) => r.userCount), 1);
    return regionalData.map((r) => ({
      region: r.region,
      count: r.userCount,
      percent: Math.round((r.userCount / maxCount) * 100),
    }));
  }, [regionalData]);

  const displayTotalOrders = apiSummary?.totalOrders ?? totalOrders;
  const displayRevenue = apiSummary?.totalRevenue ?? totalRevenue;
  const displayActiveOrders = apiSummary?.activeOrders ?? activeOrders;
  const displayPendingPayments = apiSummary?.pendingPayments ?? pendingPayments;

  const exportCsv = useCallback(() => {
    const headers = ["Order ID", "Type", "Mineral", "Qty", "Status", "Amount", "Date"];
    const rows = allOrders.map((o) => {
      const ext = o as Order & {
        orderId?: string;
        mineral?: string;
        qty?: string;
        unit?: string;
        lcAmount?: unknown;
        paymentAmount?: unknown;
      };
      const amt = ext.lcAmount ?? ext.paymentAmount ?? o.aiEstimatedAmount ?? "—";
      const created = orderRecordDate(o);
      return [
        String(ext.orderId ?? o.id),
        o.type,
        String(ext.mineral ?? "—"),
        `${ext.qty ?? "—"} ${ext.unit ?? ""}`.trim(),
        o.status,
        typeof amt === "number" ? String(amt) : String(amt),
        created ? created.toLocaleDateString() : "—",
      ];
    });
    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `analytics-${dayFilter}d-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [allOrders, dayFilter]);

  const chartBusy = loading || volumeLoading;

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Analytics & Insights</h1>
          <p className="text-muted-foreground">Market trends, user behavior, and platform performance.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex gap-1">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDayFilter(d)}
                className={`rounded-md border px-3 py-1.5 text-[13px] cursor-pointer transition-colors ${
                  dayFilter === d
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-transparent text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                {d === 7 ? "Last 7 Days" : d === 30 ? "Last 30 Days" : "Last 90 Days"}
              </button>
            ))}
          </div>
          <Button type="button" size="sm" className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white" onClick={exportCsv}>
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-none shadow-sm dark:border dark:border-slate-800">
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Total Orders</p>
            <p className="text-2xl font-bold mt-1 text-slate-900 dark:text-white">{displayTotalOrders > 0 ? displayTotalOrders : "—"}</p>
            <p className="text-xs text-muted-foreground mt-1">Buy + Sell · last {dayFilter} days</p>
          </CardContent>
        </Card>
        <Card className="border-none shadow-sm dark:border dark:border-slate-800">
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Total Revenue</p>
            <p className="text-2xl font-bold mt-1 text-emerald-600">
              {displayRevenue > 0
                ? `$${displayRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                : "—"}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Completed orders</p>
          </CardContent>
        </Card>
        <Card className="border-none shadow-sm dark:border dark:border-slate-800">
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Active Orders</p>
            <p className="text-2xl font-bold mt-1 text-blue-600">{displayActiveOrders}</p>
            <p className="text-xs text-muted-foreground mt-1">In progress</p>
          </CardContent>
        </Card>
        <Card className="border-none shadow-sm dark:border dark:border-slate-800">
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Pending Payments</p>
            <p className="text-2xl font-bold mt-1 text-amber-600">{displayPendingPayments}</p>
            <p className="text-xs text-muted-foreground mt-1">Awaiting release</p>
          </CardContent>
        </Card>
      </div>

      <Card className="border-none shadow-sm dark:border dark:border-slate-800">
        <CardHeader>
          <CardTitle className="text-base">Order Pipeline</CardTitle>
          <CardDescription>Orders by stage · last {dayFilter} days</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 overflow-x-auto pb-2">
            {pipelineSteps.map((step, i) => (
              <div key={step.label} className="flex items-center gap-2 min-w-fit">
                <div className="flex flex-col items-center">
                  <div className="w-12 h-12 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-200 dark:border-emerald-800 flex items-center justify-center">
                    <span className="text-lg font-bold text-emerald-700 dark:text-emerald-400">{step.count}</span>
                  </div>
                  <span className="text-xs text-muted-foreground mt-1 whitespace-nowrap">{step.label}</span>
                </div>
                {i < pipelineSteps.length - 1 && <div className="w-8 h-px bg-slate-300 dark:bg-slate-600 mb-4" />}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Trading Volume Chart */}
        <Card className="col-span-1 lg:col-span-2 border-none shadow-sm dark:border dark:border-slate-800">
          <CardHeader>
            <CardTitle>Trading Volume Trends</CardTitle>
            <CardDescription>Daily transaction volume in USD (last {dayFilter} days).</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[300px] w-full bg-slate-50 dark:bg-slate-900 rounded-lg flex items-center justify-center relative overflow-hidden group">
              {chartBusy ? (
                <div className="flex flex-col items-center gap-2 text-muted-foreground">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
                  <span className="text-sm">Loading volume data…</span>
                </div>
              ) : volumeLoadError ? (
                <div className="text-center px-4 text-sm text-amber-600 dark:text-amber-400">{volumeLoadError}</div>
              ) : volumeData.length === 0 ||
                volumeData.every((d) => {
                  const row = d as ApiTradingVolume & { value?: number };
                  return (row.volume ?? row.value ?? 0) === 0;
                }) ? (
                <div className="flex items-center justify-center h-48 text-sm text-muted-foreground">
                  No trading volume data for this period
                </div>
              ) : (
                <>
                  <div className="absolute inset-0 flex flex-col">
                    <div className="flex-1 flex items-end justify-between px-4 pb-8 pt-10 gap-1">
                      {volumeBars.map((h, i) => (
                        <div key={volumeData[i]?.date ?? i} className="flex-1 min-w-0 flex flex-col items-center">
                          <div className="w-full flex-1 flex flex-col justify-end min-h-[120px]">
                            <div className="w-full bg-emerald-500/20 rounded-t-sm relative group-hover:bg-emerald-500/30 transition-all h-full flex flex-col justify-end">
                              <div
                                className="w-full bg-emerald-600 rounded-t-sm transition-all duration-500 ease-out"
                                style={{ height: `${Math.max(h, 2)}%`, minHeight: "4px" }}
                              />
                            </div>
                          </div>
                          <span
                            className="text-[10px] text-muted-foreground mt-1 truncate w-full text-center"
                            title={volumeData[i]?.date}
                          >
                            {volumeData[i]?.date
                              ? new Date(volumeData[i].date + "T12:00:00").toLocaleDateString("en-US", {
                                  month: "short",
                                  day: "numeric",
                                })
                              : ""}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="absolute top-4 right-4 bg-white/80 dark:bg-black/50 px-2 py-1 rounded text-xs font-mono font-medium backdrop-blur">
                    Volume: {formatVolume(volumeSum)}
                  </div>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* User Registry (from User Management) */}
        <Card className="border-none shadow-sm dark:border dark:border-slate-800">
          <CardHeader>
            <CardTitle>Registry Users</CardTitle>
            <CardDescription>Linked from User Management.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center justify-center pt-4">
            <div className="text-center">
              <span className="text-3xl font-bold text-slate-900 dark:text-white">{totalUsers}</span>
              <p className="text-xs text-muted-foreground mt-1">Total users</p>
              <p className="text-xs text-muted-foreground mt-2">
                {overview != null && overview.totalUsers > 0
                  ? `+${overview.totalUsers} registered in last ${dayFilter} days`
                  : newUsersThisMonth > 0
                    ? `+${newUsersThisMonth} joined this month`
                    : `No registrations in last ${dayFilter} days`}
              </p>
              {usersUnderReview > 0 && (
                <p className="text-xs text-amber-600 dark:text-amber-400 mt-2">{usersUnderReview} need verification</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-none shadow-sm dark:border dark:border-slate-800">
        <CardHeader>
          <CardTitle>Mineral Categories</CardTitle>
          <CardDescription>Order mix in the last {dayFilter} days.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center justify-center pt-4">
          <div className="flex justify-center mb-2">
            <div className="relative w-48 h-48 rounded-full border-[16px] border-emerald-500 border-r-blue-500 border-b-amber-500 border-l-purple-500 flex items-center justify-center">
              <div className="text-center">
                <span className="text-2xl font-bold text-slate-900 dark:text-white">{categories.length || "—"}</span>
                <p className="text-xs text-muted-foreground">Categories</p>
              </div>
            </div>
          </div>
          {categoryItems.length === 0 ? (
            <div className="flex items-center justify-center h-24 text-sm text-muted-foreground">
              No category data available
            </div>
          ) : (
            <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-8 gap-y-3 mt-6">
              {categoryItems.map((item, i) => (
                <div key={i} className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: item.color }} />
                  <span className="text-sm text-muted-foreground truncate flex-1">{item.name}</span>
                  <span className="text-sm font-medium flex-shrink-0 ml-1">{item.percentage}%</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        <Card className="border-none shadow-sm dark:border dark:border-slate-800">
          <CardHeader>
            <CardTitle>High Value Users</CardTitle>
            <CardDescription>Top trading partners in the last {dayFilter} days.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead className="text-right">Volume</TableHead>
                  <TableHead className="text-right">Trades</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {topUsers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-muted-foreground py-6">
                      No user volume in this period
                    </TableCell>
                  </TableRow>
                ) : (
                  topUsers.map((u) => (
                    <TableRow key={u.userId || u.name}>
                      <TableCell className="font-medium">{u.name}</TableCell>
                      <TableCell className="text-right text-emerald-600 font-medium">
                        {formatVolume(u.totalVolume)}
                      </TableCell>
                      <TableCell className="text-right">{u.txCount}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="border-none shadow-sm dark:border dark:border-slate-800">
          <CardHeader>
            <CardTitle>Regional Activity</CardTitle>
            <CardDescription>Users with orders in the last {dayFilter} days.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex gap-6 mb-4 pb-4 border-b border-slate-100 dark:border-slate-700">
              {domesticCount === 0 && internationalCount === 0 ? (
                <p className="text-xs text-muted-foreground">No country data available</p>
              ) : (
                <>
                  <div>
                    <p className="text-lg font-bold text-slate-900 dark:text-white">{domesticCount}</p>
                    <p className="text-xs text-muted-foreground">Domestic</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold text-slate-900 dark:text-white">{internationalCount}</p>
                    <p className="text-xs text-muted-foreground">International</p>
                  </div>
                </>
              )}
            </div>
            <div className="space-y-4">
              {regionalItems.length === 0 ? (
                <p className="text-sm text-muted-foreground">No regional activity in this period</p>
              ) : null}
              {regionalItems.map((r, i) => (
                <div key={i} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium">{r.region}</span>
                    <span className="text-muted-foreground">{r.count} users</span>
                  </div>
                  <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-600 rounded-full" style={{ width: `${r.percent}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="border-none shadow-sm dark:border dark:border-slate-800">
          <CardHeader>
            <CardTitle className="text-base">Payment Methods</CardTitle>
            <CardDescription>LC vs Bank Transfer usage</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span>Letter of Credit (LC)</span>
                <span className="font-medium">
                  {lcCount} {lcCount === 1 ? "order" : "orders"}
                </span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2">
                <div
                  className="bg-emerald-500 h-2 rounded-full"
                  style={{ width: totalPayments > 0 ? `${(lcCount / totalPayments) * 100}%` : "0%" }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span>Bank Transfer</span>
                <span className="font-medium">
                  {bankCount} {bankCount === 1 ? "order" : "orders"}
                </span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2">
                <div
                  className="bg-blue-500 h-2 rounded-full"
                  style={{ width: totalPayments > 0 ? `${(bankCount / totalPayments) * 100}%` : "0%" }}
                />
              </div>
            </div>
            {totalPayments === 0 && <p className="text-sm text-muted-foreground">No payment data yet</p>}
          </CardContent>
        </Card>

        <Card className="border-none shadow-sm dark:border dark:border-slate-800">
          <CardHeader>
            <CardTitle className="text-base">Buy vs Sell Orders</CardTitle>
            <CardDescription>Order type distribution</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span>Buy Orders</span>
                <span className="font-medium">{buyOrders.length}</span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2">
                <div
                  className="bg-purple-500 h-2 rounded-full"
                  style={{ width: totalOrders > 0 ? `${(buyOrders.length / totalOrders) * 100}%` : "0%" }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span>Sell Orders</span>
                <span className="font-medium">{sellOrders.length}</span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2">
                <div
                  className="bg-emerald-500 h-2 rounded-full"
                  style={{ width: totalOrders > 0 ? `${(sellOrders.length / totalOrders) * 100}%` : "0%" }}
                />
              </div>
            </div>
            {totalOrders === 0 && <p className="text-sm text-muted-foreground">No orders yet</p>}
          </CardContent>
        </Card>

        <Card className="border-none shadow-sm dark:border dark:border-slate-800">
          <CardHeader>
            <CardTitle className="text-base">Testing Overview</CardTitle>
            <CardDescription>Current testing pipeline status</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Assigned", value: testingStats.assigned, color: "text-blue-600 dark:text-blue-400" },
                { label: "Scheduled", value: testingStats.scheduled, color: "text-amber-600 dark:text-amber-400" },
                { label: "Confirmed", value: testingStats.confirmed, color: "text-emerald-600 dark:text-emerald-400" },
                { label: "Pending", value: testingStats.pending, color: "text-red-600 dark:text-red-400" },
              ].map((s) => (
                <div key={s.label} className="rounded-lg bg-slate-50 dark:bg-slate-800 p-3">
                  <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
