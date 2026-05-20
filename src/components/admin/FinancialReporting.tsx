import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Calendar, AlertCircle } from "lucide-react";
import { Button } from "../ui/button";
import { Card, CardContent } from "../ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { getRegistryUserName, useDashboardStore } from "../../store/dashboardStore";
import { fetchFinancialSummary, type ApiFinancialSummary } from "../../lib/dashboardApi";
import { toast } from "sonner";
import { TransactionsDashboard } from "./Transactions/TransactionsDashboard";
import { hidePriceAmounts } from "../../lib/pricingFlags";
import {
  buildFinancialDateRangeOptions,
  collectFinancialDatesFromStore,
  isDateInFinancialRange,
  orderRecordDate,
  transactionRecordDate,
} from "../../lib/financialDateRange";

export function FinancialReporting({
  onOpenOrderDetail,
  onNavigateToSellFinancialDetail,
  initialFinanceFlowTab,
}: {
  onOpenOrderDetail?: (orderId: string, type: "buy" | "sell") => void;
  onNavigateToSellFinancialDetail?: (orderId: string) => void;
  /** Open Enquiry & Support (for transactions/orders needing help). */
  onNavigateToEnquiries?: () => void;
  /** Open Logistics & details page for an order (from Incoterms table). */
  onOpenLogisticsDetail?: (orderId: string) => void;
  /** Open the full Transactions page (master hub with 6-step flow links). */
  onNavigateToTransactionsPage?: () => void;
  /** Navigate to another Financial tab (e.g. from InterconnectLinks). */
  onNavigateToTab?: () => void;
  initialFinanceFlowTab?: "buy" | "sell";
}) {
  const { state } = useDashboardStore();
  const [financeFlowTab, setFinanceFlowTab] = useState<"buy" | "sell">(initialFinanceFlowTab ?? "buy");
  const [dateRange, setDateRange] = useState<string>("all");
  const [apiSummary, setApiSummary] = useState<ApiFinancialSummary | null>(null);
  const testingDetailFor = useCallback((orderId: string) => {
    const order = state.sellOrders?.find((entry) => entry.id === orderId || (entry as any).orderId === orderId) as any;
    return order?.testingDetails ??
      state.testingDetails?.[orderId] ??
      Object.values(state.testingDetails ?? {}).find((entry: any) => entry.orderId === orderId || entry.orderId === order?.orderId);
  }, [state.sellOrders, state.testingDetails]);

  useEffect(() => {
    if (initialFinanceFlowTab) setFinanceFlowTab(initialFinanceFlowTab);
  }, [initialFinanceFlowTab]);

  const dateRangeOptions = useMemo(
    () => buildFinancialDateRangeOptions(collectFinancialDatesFromStore(state)),
    [state.transactions, state.buyOrders, state.sellOrders],
  );

  useEffect(() => {
    if (!dateRangeOptions.some((o) => o.value === dateRange)) {
      setDateRange(dateRangeOptions[0]?.value ?? "all");
    }
  }, [dateRangeOptions, dateRange]);

  useEffect(() => {
    let cancelled = false;
    fetchFinancialSummary(dateRange)
      .then((summary) => {
        if (!cancelled) setApiSummary(summary);
      })
      .catch(() => {
        if (!cancelled) setApiSummary(null);
      });
    return () => {
      cancelled = true;
    };
  }, [dateRange, state.transactions.length, state.buyOrders.length, state.sellOrders.length]);

  const orderDateById = useMemo(() => {
    const map = new Map<string, Date>();
    for (const o of [...state.buyOrders, ...state.sellOrders]) {
      const d = orderRecordDate(o);
      if (d) map.set(o.id, d);
    }
    return map;
  }, [state.buyOrders, state.sellOrders]);

  const txInRange = useCallback(
    (tx: { date?: string; createdAt?: string; orderId?: string }) => {
      const d = transactionRecordDate(tx) ?? (tx.orderId ? orderDateById.get(tx.orderId) : null);
      return isDateInFinancialRange(d, dateRange);
    },
    [dateRange, orderDateById],
  );

  const orderInRange = useCallback(
    (order: { id: string; createdAt?: string; updatedAt?: string }) =>
      isDateInFinancialRange(orderRecordDate(order), dateRange),
    [dateRange],
  );

  const filteredTransactions = useMemo(
    () => state.transactions.filter(txInRange),
    [state.transactions, txInRange],
  );

  const buyOrders = useMemo(
    () => state.buyOrders.filter(orderInRange),
    [state.buyOrders, orderInRange],
  );
  const sellOrders = useMemo(
    () => state.sellOrders.filter(orderInRange),
    [state.sellOrders, orderInRange],
  );
  const completedBuyOrders = useMemo(() => buyOrders.filter((o) => o.status === "Completed" || o.status === "Order Completed"), [buyOrders]);
  const pendingPaymentBuyOrders = useMemo(
    () =>
      buyOrders.filter((o) => {
        const active = o.status !== "Cancelled" && o.status !== "Completed" && o.status !== "Order Completed";
        const paymentReceivedDone = (o.flowSteps ?? []).find((s) => s.label === "Payment Received")?.completed === true;
        return active && !paymentReceivedDone;
      }),
    [buyOrders]
  );
  const formatRevenueAmount = useCallback((amount: number) => {
    if (hidePriceAmounts()) return "—";
    if (amount >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)}M`;
    return `$${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }, []);

  const totalBuyRevenue = useMemo(() => {
    if (apiSummary) return formatRevenueAmount(apiSummary.buy.totalRevenue);
    const parseMoneyString = (rawValue: unknown) => {
      if (rawValue == null) return 0;
      const cleaned = String(rawValue).replace(/\$/g, "").replace(/,/g, "").trim();
      const parsed = parseFloat(cleaned);
      return Number.isNaN(parsed) ? 0 : parsed;
    };
    const sum = completedBuyOrders.reduce((acc, o) => acc + parseMoneyString(o.orderSummary?.total), 0);
    return formatRevenueAmount(sum);
  }, [apiSummary, completedBuyOrders, formatRevenueAmount]);

  const sellMetrics = useMemo(() => {
    if (apiSummary) {
      return {
        totalSellOrders: apiSummary.sell.totalOrders,
        paymentReleased: apiSummary.sell.paymentReleased,
        completed: apiSummary.sell.completed,
      };
    }
    return {
      totalSellOrders: sellOrders.length,
      paymentReleased: sellOrders.filter((order) => order.mineralCollected === true || Boolean((order as { paymentReleasedAt?: string }).paymentReleasedAt)).length,
      completed: sellOrders.filter((order) => order.status === "Order Completed" || order.currentStep === 6).length,
    };
  }, [apiSummary, sellOrders]);

  const pendingPaymentCount = apiSummary?.buy.pendingPayment ?? pendingPaymentBuyOrders.length;
  const completedBuyCount = apiSummary?.buy.completed ?? completedBuyOrders.length;
  const failedCount = useMemo(
    () =>
      filteredTransactions.filter(
        (t) => t.status === "Failed" && t.orderType === (financeFlowTab === "buy" ? "Buy" : "Sell")
      ).length,
    [filteredTransactions, financeFlowTab]
  );

  return (
    <div className={`dashboard-screen p-6 ${financeFlowTab === "buy" ? "space-y-5" : "space-y-8"}`}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Financial & Reporting</h1>
          <p className="text-muted-foreground mt-1">
            {financeFlowTab === "buy"
              ? "Track payments, revenue and transactions for buy orders"
              : "Track sell-order payments, testing, logistics, and releases"}
          </p>
        </div>
        <div className="flex gap-3 flex-wrap">
          <Select value={dateRange} onValueChange={setDateRange}>
            <SelectTrigger className="w-[160px]">
              <Calendar className="h-4 w-4 mr-2" />
              <SelectValue placeholder="Date range" />
            </SelectTrigger>
            <SelectContent>
              {dateRangeOptions.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            className="bg-primary hover:bg-primary/90 text-primary-foreground gap-2"
            onClick={() => {
              const toPositiveNumber = (value: unknown) => {
                const numeric = Number(value ?? 0);
                return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
              };
              const csvEscape = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
              const csv = financeFlowTab === "sell"
                ? (() => {
                    const sellCsvHeaders = [
                      "Order ID", "Mineral", "Qty", "Seller", "Status",
                      "Payment Type", "Payment Amount", "Testing Fee",
                      "Transport Cost", "Insurance", "Platform Fee", "Total",
                      "Settlement Status", "LC#", "Testing Company", "Carrier",
                      "Collection Date", "Completed Date",
                    ];

                    const sellCsvRows = sellOrders.map((order) => {
                      const o = order as any;
                      const testingDetail = testingDetailFor(order.id) as any;
                      const payment = toPositiveNumber(o.lcAmount ?? o.paymentAmount ?? o.transferAmount);
                      const testFee = toPositiveNumber(testingDetail?.testingAmount ?? o.testingFee);
                      const transport = toPositiveNumber(o.transportCost);
                      const insurance = toPositiveNumber(o.insuranceAmount);
                      const platform = toPositiveNumber(o.platformFee);
                      const total = [payment, testFee, transport, insurance, platform]
                        .map((value) => Number(value ?? 0))
                        .reduce((sum, value) => sum + value, 0);

                      return [
                        order.orderId ?? order.id,
                        o.mineral ?? "",
                        o.qty ?? "",
                        o.sellerName ?? getRegistryUserName(state.registryUsers, order.userId) ?? "",
                        order.status,
                        o.paymentType ?? o.lcType ?? "",
                        payment ?? "",
                        testFee ?? "",
                        transport ?? "",
                        insurance ?? "",
                        platform ?? "",
                        total > 0 ? total : "",
                        o.mineralCollected ? "Released" : payment ? "Initiated" : "Pending",
                        o.lcNumber ?? "",
                        testingDetail?.testingCompany ?? testingDetail?.labName ?? "",
                        o.logisticsCarrier ?? o.carrierName ?? o.logisticsCarrierName ?? "",
                        o.mineralCollectedAt ?? "",
                        o.completedAt ?? "",
                      ];
                    });

                    return [sellCsvHeaders, ...sellCsvRows]
                      .map((row) => row.map(csvEscape).join(","))
                      .join("\n");
                  })()
                : (() => {
                    const headers = hidePriceAmounts() ? ["Type", "Order ID", "Status", "Date"] : ["Type", "Order ID", "Amount", "Status", "Date"];
                    const rows = filteredTransactions.map((t) =>
                      hidePriceAmounts()
                        ? [t.orderType, t.orderId, t.status, t.date]
                        : [t.orderType, t.orderId, t.finalAmount, t.status, t.date]
                    );
                    return [headers, ...rows]
                      .map((row) => row.map(csvEscape).join(","))
                      .join("\n");
                  })();
              const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `financial-export-${new Date().toISOString().slice(0, 10)}.csv`;
              a.click();
              URL.revokeObjectURL(url);
              toast.success("Export downloaded", { description: "Financial data exported as CSV." });
            }}
          >
            <Download className="w-4 h-4" />
            Export CSV
          </Button>
        </div>
      </div>

      <div className="flex gap-2 mb-6 mt-4">
        <button
          onClick={() => setFinanceFlowTab("buy")}
          style={{
            color: financeFlowTab === "buy" ? "#ffffff" : "#4B5563",
            backgroundColor: financeFlowTab === "buy" ? "#16a34a" : "#F3F4F6",
          }}
          className="px-6 py-2 rounded-lg font-medium text-sm transition"
        >
          Buy Orders
        </button>
        <button
          onClick={() => setFinanceFlowTab("sell")}
          style={{
            color: financeFlowTab === "sell" ? "#ffffff" : "#4B5563",
            backgroundColor: financeFlowTab === "sell" ? "#9333ea" : "#F3F4F6",
          }}
          className="px-6 py-2 rounded-lg font-medium text-sm transition"
        >
          Sell Orders
        </button>
      </div>

      {/* Global metrics (including Failed – click to view failed transactions) */}
      {financeFlowTab === "buy" ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
          <Card className="border-slate-200 dark:border-slate-700 h-full">
            <CardContent className="p-4 h-full flex flex-col justify-between">
              <p className="text-xs font-medium text-muted-foreground">Total Buy Revenue</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white">{totalBuyRevenue}</p>
            </CardContent>
          </Card>
          <Card className="border-slate-200 dark:border-slate-700 h-full">
            <CardContent className="p-4 h-full flex flex-col justify-between">
              <p className="text-xs font-medium text-muted-foreground">Pending Payment</p>
              <p className="text-2xl font-bold text-amber-600">{pendingPaymentCount}</p>
            </CardContent>
          </Card>
          <Card className="border-slate-200 dark:border-slate-700 h-full">
            <CardContent className="p-4 h-full flex flex-col justify-between">
              <p className="text-xs font-medium text-muted-foreground">Completed</p>
              <p className="text-2xl font-bold text-emerald-600">{completedBuyCount}</p>
            </CardContent>
          </Card>
        </div>
      ) : (
      <div className="grid grid-cols-3 gap-4 mb-6">
        <Card className="border-slate-200 dark:border-slate-700">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Total Sell Orders</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">{sellMetrics.totalSellOrders}</p>
          </CardContent>
        </Card>
        <Card className="border-slate-200 dark:border-slate-700">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Payment Released</p>
            <p className="text-2xl font-bold text-emerald-600">{sellMetrics.paymentReleased}</p>
          </CardContent>
        </Card>
        <Card className="border-slate-200 dark:border-slate-700">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Completed</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white">{sellMetrics.completed}</p>
          </CardContent>
        </Card>
      </div>
      )}

      {failedCount > 0 && (
        <div className="rounded-lg border-2 border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-red-800 dark:text-red-200">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span className="font-medium">{failedCount} transaction(s) failed.</span>
            <span className="text-sm text-muted-foreground">Review from Transactions.</span>
          </div>
        </div>
      )}

      {financeFlowTab === "buy" && <div className="border-t border-slate-200 dark:border-slate-700" />}
      <div className="mt-4">
        <TransactionsDashboard
          onOpenOrderDetail={onOpenOrderDetail}
          onOpenFinancialDetail={(orderId) => onNavigateToSellFinancialDetail?.(orderId)}
          flowFilter={financeFlowTab}
          dateRange={dateRange}
        />
      </div>
    </div>
  );
}
