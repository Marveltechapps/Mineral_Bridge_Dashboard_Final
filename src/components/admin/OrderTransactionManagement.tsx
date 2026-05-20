import { useState, useMemo, useEffect } from "react";
import { 
  Search, 
  Filter, 
  MoreVertical, 
  Eye,
  RefreshCw,
  Ban,
  Download,
  CreditCard,
  MapPin,
  Gem,
  ExternalLink,
} from "lucide-react";
import { GreenButton as Button } from "../ui/GreenButton";
import { Input } from "../ui/input";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "../ui/table";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from "../ui/dropdown-menu";
import { Badge } from "../ui/badge";
import { StatusBadge } from "../ui/status-badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { useAllOrders, useDashboardStore, getRegistryUserName, getOrderIsInternational, getTransactionIsInternational, getLogisticsDetailsForOrder } from "../../store/dashboardStore";
import type { Order, Transaction, LogisticsDetails } from "../../store/dashboardStore";
import { createCallHistory, updateOrder as apiUpdateOrder, updateTransaction as apiUpdateTransaction, fetchShipments } from "../../lib/dashboardApi";
import type { ApiShipment } from "../../lib/dashboardApi";
import { resolveBuyLogisticsFromShipments } from "../../lib/buyShipmentLogistics";
import { toast } from "sonner";
import { getBuyOrderPriceDisplay, resolveOrderTotalDueDisplay } from "../../lib/buyOrderCatalogPrice";
import { hidePriceAmounts } from "../../lib/pricingFlags";
import { OrderTable } from "./orders/OrderTable";
import { SettlementsTab } from "./orders/SettlementsTab";

const ORDER_STATUSES = ["Order Submitted", "Awaiting Team Contact", "Sample Test Required", "Price Confirmed", "Payment Initiated", "Completed", "Cancelled"] as const;
/** Buy orders: no "Sample Test Required" — not a required status in buyer flow */
const BUY_ORDER_STATUSES = ["Order Submitted", "Awaiting Team Contact", "Price Confirmed", "Payment Initiated", "Completed", "Cancelled"] as const;

const BUY_FLOW_LABELS = ["Order Submitted", "Awaiting Team Contact", "Price Confirmed", "Payment Initiated", "Order Completed"] as const;
const SELL_FLOW_LABELS = ["Order Submitted", "Awaiting Team Contact", "Sample Test Required", "Price Confirmed", "Payment Initiated", "Order Completed"] as const;
const BUY_FLOW_PROGRESS_LABELS = [
  "Order Submitted",
  "Awaiting Team Contact",
  "Price Confirmed",
  "Payment Initiated",
  "Payment Received",
  "Logistics Confirmed",
  "Tracking Sent",
  "Order Completed",
] as const;

function computeFlowStepsForOrder(order: Order, newStatus: string): { label: string; completed: boolean; active: boolean }[] {
  const labels = order.type === "Buy" ? [...BUY_FLOW_LABELS] : [...SELL_FLOW_LABELS];
  const statusToStep = newStatus === "Completed" ? "Order Completed" : newStatus;
  const activeIndex = labels.indexOf(statusToStep as (typeof labels)[number]);
  return labels.map((label, i) => ({
    label,
    completed: activeIndex >= 0 && i < activeIndex,
    active: activeIndex >= 0 && i === activeIndex,
  }));
}

export interface OrderTransactionManagementProps {
  initialTransactionId?: string;
  /** When opening the order sheet, open this tab (e.g. "testing" for Testing & Docs). */
  initialSheetTab?: string;
  /** Open full order detail page (Buyer/Seller management). */
  onOpenFullOrderDetail?: (orderId: string, type: "buy" | "sell", defaultTab?: "detail" | "progress" | "transaction" | "activity" | "logistics") => void;
  /** Navigate to Enquiry & Support (e.g. after Call Buyer). */
  onNavigateToEnquiries?: (userId?: string) => void;
  /** Navigate to Financial & Reporting (e.g. Reserve Escrow). */
  onNavigateToFinance?: () => void;
  /** Open Financial & Reporting sell tab from sell order sheet. */
  onNavigateToFinancial?: (orderId: string) => void;
  /** Navigate to Logistics (e.g. Track). */
  onNavigateToLogistics?: (orderId?: string) => void;
  /** Navigate to Financial Transactions (full 6-step flow: Send QR → … → Release). */
  onNavigateToFinanceTransactions?: () => void;
  /** Open Buy order details as a full page (Orders & Settlements context). */
  onOpenBuyOrderDetails?: (orderId: string) => void;
  /** When provided, render dedicated Buy order details full page for this order. */
  initialBuyOrderId?: string;
  /** Back action from dedicated Buy order details page. */
  onBackToOrders?: () => void;
}

function mapInitialSellOrderDetailTab(tab?: string): "detail" | "progress" | "transaction" | "activity" | "logistics" | undefined {
  if (!tab) return undefined;
  switch (tab) {
    case "overview":
      return "detail";
    case "flow":
    case "testing":
      return "progress";
    case "communication":
      return "activity";
    case "sent":
      return "logistics";
    case "transaction":
      return "transaction";
    default:
      return undefined;
  }
}

export function OrderTransactionManagement({
  initialTransactionId,
  initialSheetTab,
  onOpenFullOrderDetail,
  onNavigateToEnquiries,
  onNavigateToFinance,
  onNavigateToFinancial,
  onNavigateToLogistics,
  onNavigateToFinanceTransactions,
  onOpenBuyOrderDetails,
  initialBuyOrderId,
  onBackToOrders,
}: OrderTransactionManagementProps = {}) {
  const { state, dispatch } = useDashboardStore();
  const [searchTerm, setSearchTerm] = useState("");
  const [orderForStatus, setOrderForStatus] = useState<Order | null>(null);
  const [orderForCancel, setOrderForCancel] = useState<Order | null>(null);
  const [orderForReserve, setOrderForReserve] = useState<Order | null>(null);
  const [releaseConfirmTx, setReleaseConfirmTx] = useState<Transaction | null>(null);
  const [newStatus, setNewStatus] = useState<string>("");
  const [statusUpdateNote, setStatusUpdateNote] = useState("");
  const [statusUpdateConversation, setStatusUpdateConversation] = useState("");
  const [mainTab, setMainTab] = useState<"orders" | "settlements">("orders");
  const [orderFlowTab, setOrderFlowTab] = useState<"buy" | "sell">("buy");
  const [internationalFilter, setInternationalFilter] = useState<"all" | "domestic" | "international">("all");
  const [statusFilterSettlement, setStatusFilterSettlement] = useState<"all" | "Pending" | "Completed" | "Failed">("all");
  const [methodFilter, setMethodFilter] = useState<"all" | "Bank Transfer" | "Wise" | "Blockchain Settlement">("all");
  const allOrders = useAllOrders();
  const transactions = state.transactions;

  useEffect(() => {
    if (orderFlowTab === "sell" && mainTab === "settlements") {
      setMainTab("orders");
    }
  }, [orderFlowTab, mainTab]);

  // Only react to initialTransactionId / initialSheetTab — do NOT depend on state.transactions/allOrders
  // (they are new refs every render and would cause the effect to run in a loop).
  useEffect(() => {
    if (!initialTransactionId) return;
    const tx = state.transactions.find((t) => t.id === initialTransactionId);
    if (tx) {
      const order = allOrders.find((o) => o.id === tx.orderId);
      if (order) {
        if (order.type === "Buy") {
          setMainTab("settlements");
          onOpenBuyOrderDetails?.(order.id);
        } else {
          setMainTab("orders");
          onOpenFullOrderDetail?.(order.id, "sell", mapInitialSellOrderDetailTab(initialSheetTab));
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally only react to initialTransactionId
  }, [initialTransactionId, initialSheetTab]);
  const orders = useMemo(() => {
    let list = allOrders;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      list = list.filter(
        (o) =>
          o.id.toLowerCase().includes(q) ||
          o.mineral.toLowerCase().includes(q) ||
          o.facility?.name?.toLowerCase().includes(q)
      );
    }
    if (internationalFilter === "domestic") {
      list = list.filter((o) => !getOrderIsInternational(o, state.registryUsers));
    } else if (internationalFilter === "international") {
      list = list.filter((o) => getOrderIsInternational(o, state.registryUsers));
    }
    return list;
  }, [allOrders, searchTerm, internationalFilter, state.registryUsers]);
  const buyOrders = useMemo(() => orders.filter((o) => o.type === "Buy"), [orders]);
  const sellOrders = useMemo(() => orders.filter((o) => o.type === "Sell"), [orders]);

  const filteredTransactions = useMemo(() => {
    let list = transactions;
    if (internationalFilter === "domestic") {
      list = list.filter((tx) => !getTransactionIsInternational(tx, allOrders, state.registryUsers));
    } else if (internationalFilter === "international") {
      list = list.filter((tx) => getTransactionIsInternational(tx, allOrders, state.registryUsers));
    }
    if (statusFilterSettlement !== "all") {
      list = list.filter((tx) => tx.status === statusFilterSettlement);
    }
    if (methodFilter !== "all") {
      list = list.filter((tx) => tx.method === methodFilter);
    }
    return list;
  }, [transactions, internationalFilter, statusFilterSettlement, methodFilter, allOrders, state.registryUsers]);
  const flowPendingCount = useMemo(() => {
    const targetType = orderFlowTab === "buy" ? "Buy" : "Sell";
    return transactions.filter((t) => t.status === "Pending" && t.orderType === targetType).length;
  }, [transactions, orderFlowTab]);

  const activeBuyOrdersCount = useMemo(
    () => buyOrders.filter((o) => o.status !== "Completed" && o.status !== "Order Completed" && o.status !== "Cancelled").length,
    [buyOrders]
  );
  const buyPaymentPendingCount = useMemo(
    () =>
      buyOrders.filter((o) => {
        const active = o.status !== "Cancelled" && o.status !== "Completed" && o.status !== "Order Completed";
        const paymentReceived = (o.flowSteps ?? []).find((s) => s.label === "Payment Received")?.completed === true;
        return active && !paymentReceived;
      }).length,
    [buyOrders]
  );
  const completedBuyOrdersCount = useMemo(() => buyOrders.filter((o) => o.status === "Completed" || o.status === "Order Completed").length, [buyOrders]);

  const sellOrdersKpi = state.sellOrders ?? [];
  const filteredSellOrders = useMemo(() => {
    return sellOrdersKpi.filter((o) => {
      if (!searchTerm.trim()) return true;
      const term = searchTerm.toLowerCase();
      return (
        o.id?.toLowerCase().includes(term) ||
        (o as any).orderId?.toLowerCase().includes(term) ||
        (o as any).mineral?.toLowerCase().includes(term) ||
        getRegistryUserName(state.registryUsers, o.userId)?.toLowerCase().includes(term)
      );
    });
  }, [sellOrdersKpi, searchTerm, state.registryUsers]);
  const sellKpiMetrics = useMemo(() => {
    if (filteredSellOrders.length === 0) {
      return { empty: true as const, volume: "—" as string, active: "—" as string | number, pendingRelease: "—" as string | number, completed: "—" as string | number };
    }
    const sellActiveCount = filteredSellOrders.filter((o) => !["Order Completed", "Cancelled"].includes(o.status)).length;
    const sellPendingRelease = filteredSellOrders.filter(
      (o) =>
        o.mineralCollected !== true &&
        Boolean((o as { paymentType?: unknown }).paymentType || (o as { lcType?: unknown }).lcType || (o as { lcNumber?: unknown }).lcNumber)
    ).length;
    const sellCompletedVolume = filteredSellOrders
      .filter((o) => o.status === "Order Completed")
      .reduce((sum, o) => {
        const anyO = o as { lcAmount?: unknown; paymentAmount?: unknown; aiEstimatedAmount?: unknown };
        const n = Number(anyO.lcAmount ?? anyO.paymentAmount ?? anyO.aiEstimatedAmount ?? 0);
        return sum + (Number.isFinite(n) ? n : 0);
      }, 0);
    const sellCompletedCount = filteredSellOrders.filter((o) => o.status === "Order Completed").length;
    const volumeDisplay = sellCompletedVolume > 0 ? "$" + sellCompletedVolume.toLocaleString("en-US", { maximumFractionDigits: 0 }) : "—";
    return {
      empty: false as const,
      volume: volumeDisplay,
      active: sellActiveCount,
      pendingRelease: sellPendingRelease,
      completed: sellCompletedCount,
    };
  }, [filteredSellOrders]);

  const buyDetailOrder = useMemo(
    () => (initialBuyOrderId ? state.buyOrders.find((o) => o.id === initialBuyOrderId) ?? null : null),
    [initialBuyOrderId, state.buyOrders]
  );

  const [buyShipmentsFromApi, setBuyShipmentsFromApi] = useState<ApiShipment[]>([]);

  useEffect(() => {
    if (!buyDetailOrder) {
      setBuyShipmentsFromApi([]);
      return;
    }
    let cancelled = false;
    fetchShipments()
      .then((list) => {
        if (!cancelled) setBuyShipmentsFromApi(list);
      })
      .catch(() => {
        if (!cancelled) setBuyShipmentsFromApi([]);
      });
    return () => {
      cancelled = true;
    };
  }, [buyDetailOrder?.id]);

  const storeShipments = (state as unknown as { shipments?: ApiShipment[] }).shipments;
  const shipmentsListForBuyDetail = storeShipments ?? buyShipmentsFromApi;

  const buyDetailLogisticsBundle = useMemo(() => {
    if (!buyDetailOrder) {
      return { shipment: null as ApiShipment | null, logistics: null as LogisticsDetails | null };
    }
    return resolveBuyLogisticsFromShipments(
      shipmentsListForBuyDetail,
      buyDetailOrder,
      getLogisticsDetailsForOrder(state, buyDetailOrder.id),
      (buyDetailOrder as any).logisticsDetails as LogisticsDetails | undefined
    );
  }, [buyDetailOrder, shipmentsListForBuyDetail, state.logisticsDetails]);

  const downloadCsv = (filename: string, headers: string[], rows: string[][]) => {
    const lines = [headers.map((h) => `"${String(h).replace(/"/g, '""')}"`).join(",")];
    for (const row of rows) {
      lines.push(
        row
          .map((cell) => {
            const s = String(cell ?? "");
            return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(","),
      );
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExport = () => {
    const date = new Date().toISOString().slice(0, 10);
    const showPrices = !hidePriceAmounts();

    if (mainTab === "settlements") {
      const headers = [
        "Transaction ID",
        "Order ID",
        "Counterparty",
        "Order Type",
        "Scope",
        "Mineral",
        ...(showPrices ? ["Total due", "Fee", "Net", "Currency"] : []),
        "Method",
        "Status",
        "Date",
        "Time",
      ];
      const rows = filteredTransactions.map((tx) => {
        const order = allOrders.find((o) => o.id === tx.orderId);
        const dueDisplay = order
          ? resolveOrderTotalDueDisplay(order) || getBuyOrderPriceDisplay(order, state.minerals)
          : tx.finalAmount;
        const txIntl = getTransactionIsInternational(tx, allOrders, state.registryUsers);
        return [
          tx.id,
          tx.orderId,
          order ? getRegistryUserName(state.registryUsers, order.userId) : "—",
          tx.orderType,
          txIntl ? "International" : "Domestic",
          tx.mineral,
          ...(showPrices ? [dueDisplay, tx.serviceFee ?? "", tx.netAmount ?? "", tx.currency ?? ""] : []),
          tx.method ?? "",
          tx.status,
          tx.date ?? "",
          tx.time ?? "",
        ];
      });
      downloadCsv(`orders-settlements-${date}.csv`, headers, rows);
      toast.success("Export complete", { description: `${rows.length} settlement row(s) downloaded.` });
      return;
    }

    const list = orderFlowTab === "buy" ? buyOrders : sellOrders;
    const headers = [
      "Order ID",
      "Type",
      "Status",
      "Mineral",
      "Quantity",
      "Unit",
      "User",
      "Facility",
      "Scope",
      ...(showPrices ? ["Amount"] : []),
      "Created",
    ];
    const rows = list.map((o) => {
      const intl = getOrderIsInternational(o, state.registryUsers);
      const amount =
        String((o as { finalAmount?: string }).finalAmount ?? o.orderSummary?.total ?? "—");
      return [
        o.id,
        o.type,
        o.status,
        o.mineral,
        o.qty,
        o.unit,
        getRegistryUserName(state.registryUsers, o.userId),
        o.facility?.name ?? "—",
        intl ? "International" : "Domestic",
        ...(showPrices ? [amount] : []),
        o.createdAt ?? "—",
      ];
    });
    downloadCsv(`orders-${orderFlowTab}-${date}.csv`, headers, rows);
    toast.success("Export complete", { description: `${rows.length} ${orderFlowTab} order(s) downloaded.` });
  };

  const handleReleasePayment = (tx: Transaction) => {
    dispatch({ type: "UPDATE_TRANSACTION", payload: { ...tx, status: "Completed" } });
    apiUpdateTransaction(tx.id, { status: "Completed" }).catch(() => toast.error("Failed to save transaction"));
    const order = allOrders.find((o) => o.id === tx.orderId);
    if (order) {
      const labels = order.type === "Buy" ? [...BUY_FLOW_LABELS] : [...SELL_FLOW_LABELS];
      const flowSteps = labels.map((label) => ({ label, completed: true, active: false }));
      dispatch({
        type: "UPDATE_ORDER",
        payload: { ...order, status: "Completed", flowSteps, currentStep: 6 },
      });
      apiUpdateOrder(order.id, { status: "Completed", flowSteps, currentStep: 6 }).catch(() => toast.error("Failed to save order"));
    }
    setReleaseConfirmTx(null);
    toast.success("Payment released", { description: `${hidePriceAmounts() ? "—" : tx.finalAmount} sent. Order ${tx.orderId} completed.` });
  };

  const handleCallBuyer = (order: Order) => {
    const phone = order.contactInfo?.phone ?? state.registryUsers.find((u) => u.id === order.userId)?.phone;
    const name = order.contactInfo?.name ?? state.registryUsers.find((u) => u.id === order.userId)?.name ?? "Buyer";
    if (phone?.trim()) {
      window.open(`tel:${phone.trim().replace(/\s/g, "")}`, "_self");
      dispatch({ type: "SET_ORDER_CURRENT_STEP", payload: { orderId: order.id, type: "Buy", step: 2 } });
      apiUpdateOrder(order.id, { currentStep: 2 }).catch(() => toast.error("Failed to save"));
      toast.success(`Opening call to ${name}`, { description: "Step 2 in progress" });
    } else {
      toast.error("No phone number", { description: "Add buyer phone in order or registry to call." });
    }
  };

  const handleReserveConfirm = () => {
    if (!orderForReserve) return;
    const value = getBuyOrderPriceDisplay(orderForReserve, state.minerals);
    dispatch({
      type: "UPDATE_ORDER",
      payload: { ...orderForReserve, escrowStatus: "Reserved", currentStep: 4 },
    });
    dispatch({ type: "SET_ORDER_CURRENT_STEP", payload: { orderId: orderForReserve.id, type: "Buy", step: 4 } });
    apiUpdateOrder(orderForReserve.id, { escrowStatus: "Reserved", currentStep: 4 }).catch(() => toast.error("Failed to save"));
    toast.success(`${hidePriceAmounts() ? "—" : value} reserved`, { description: "Escrow reserved. Moving to Step 4." });
    setOrderForReserve(null);
  };

  if (buyDetailOrder) {
    const relatedTx = state.transactions.find((t) => t.orderId === buyDetailOrder.id) ?? null;
    const { shipment: buyShipmentRow, logistics } = buyDetailLogisticsBundle;
    const registryUser = state.registryUsers.find((u) => u.id === buyDetailOrder.userId);
    const paymentReceived = (buyDetailOrder.flowSteps ?? []).find((s) => s.label === "Payment Received")?.completed === true;
    const settlementStatus = buyDetailOrder.status === "Completed" || buyDetailOrder.status === "Order Completed" ? "Settled" : "Pending";
    const trackingStatus =
      buyDetailOrder.status === "Completed" || buyDetailOrder.status === "Order Completed"
        ? "Delivered"
        : logistics?.trackingNumber || logistics?.trackingUrl
          ? "Active"
          : "Not Started";
    const deliveryAddress = buyDetailOrder.facility?.address ?? "—";

    return (
      <div className="p-6">
        <button
          onClick={() => onBackToOrders?.()}
          style={{background:"transparent", border:"none", color:"#6b7280", padding:"6px 12px", cursor:"pointer", fontSize:"13px"}}
        >
          ← Back to Orders & Settlements
        </button>

        <div style={{maxWidth: "912px", margin: "0 auto", padding: "24px"}}>
          <div className="bg-card rounded-lg border border-border p-6 mb-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold">Buy Order Details</h2>
                <p className="text-sm text-muted-foreground">{buyDetailOrder.id} · {buyDetailOrder.createdAt}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => onOpenFullOrderDetail?.(buyDetailOrder.id, "buy", "progress")}
                  style={{background:"transparent", border:"1px solid #d1d5db", color:"#374151", padding:"8px 16px", borderRadius:"6px", cursor:"pointer", fontSize:"14px"}}
                >
                  Full order detail →
                </button>
                <button
                  onClick={() => setOrderForStatus(buyDetailOrder)}
                  style={{background:"transparent", border:"1px solid #d1d5db", color:"#374151", padding:"8px 16px", borderRadius:"6px", cursor:"pointer", fontSize:"14px"}}
                >
                  Update Status
                </button>
                {buyDetailOrder.status !== "Cancelled" && (
                  <button
                    onClick={() => setOrderForCancel(buyDetailOrder)}
                    style={{background:"transparent", border:"1px solid #ef4444", color:"#ef4444", padding:"8px 16px", borderRadius:"6px", cursor:"pointer", fontSize:"14px"}}
                  >
                    Cancel Order
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="bg-card rounded-lg border border-border p-6 mb-4">
          <h3 className="text-base font-semibold mb-4">Order Info</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div><Label className="text-xs text-muted-foreground">Order ID</Label><p className="font-mono">{buyDetailOrder.id}</p></div>
            <div><Label className="text-xs text-muted-foreground">Created</Label><p>{buyDetailOrder.createdAt}</p></div>
            <div><Label className="text-xs text-muted-foreground">Status</Label><StatusBadge status={buyDetailOrder.status} /></div>
            <div><Label className="text-xs text-muted-foreground">Type</Label><Badge variant="outline" className="bg-blue-50 text-blue-700">Buy</Badge></div>
            <div><Label className="text-xs text-muted-foreground">Buyer</Label><p>{getRegistryUserName(state.registryUsers, buyDetailOrder.userId)}</p></div>
            <div><Label className="text-xs text-muted-foreground">Email</Label><p>{registryUser?.email ?? buyDetailOrder.facility?.contact ?? "—"}</p></div>
            <div><Label className="text-xs text-muted-foreground">Phone</Label><p>{buyDetailOrder.facility?.contact ?? registryUser?.phone ?? "—"}</p></div>
            <div><Label className="text-xs text-muted-foreground">Mineral</Label><p>{buyDetailOrder.mineral}</p></div>
            <div><Label className="text-xs text-muted-foreground">Quantity</Label><p>{buyDetailOrder.qty} {buyDetailOrder.unit}</p></div>
            <div><Label className="text-xs text-muted-foreground">Description</Label><p>{buyDetailOrder.description || "—"}</p></div>
            <div><Label className="text-xs text-muted-foreground">Facility</Label><p>{buyDetailOrder.facility?.name ?? "—"}</p></div>
            <div className="md:col-span-2"><Label className="text-xs text-muted-foreground">Delivery address</Label><p>{deliveryAddress}</p></div>
          </div>
          </div>

          <div className="bg-card rounded-lg border border-border p-6 mb-4">
          <h3 className="text-base font-semibold mb-4">Financial Summary</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div><Label className="text-xs text-muted-foreground">Total Due</Label><p className="font-semibold">{String(buyDetailOrder.orderSummary?.total ?? (buyDetailOrder as any).finalAmount ?? "—")}</p></div>
            <div><Label className="text-xs text-muted-foreground">Payment Status</Label><Badge className={paymentReceived ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}>{paymentReceived ? "Received" : "Pending"}</Badge></div>
            <div><Label className="text-xs text-muted-foreground">Settlement Status</Label><Badge className={settlementStatus === "Settled" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}>{settlementStatus}</Badge></div>
            <div><Label className="text-xs text-muted-foreground">Payment method</Label><p>{relatedTx?.method ?? (buyDetailOrder as any).paymentMethod ?? "—"}</p></div>
            <div>
              <Label className="text-xs text-muted-foreground">Payment received at</Label>
              <p>
                {(() => {
                  const value = (buyDetailOrder as any).paymentReceivedAt ?? (buyDetailOrder as any)?.timeline?.find((t: any) => t?.label === "Payment Received")?.at ?? (buyDetailOrder as any).confirmedAt;
                  if (!value) return "—";
                  const dt = new Date(String(value));
                  return Number.isNaN(dt.getTime())
                    ? String(value)
                    : dt.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
                })()}
              </p>
            </div>
          </div>
          </div>

          <div className="bg-card rounded-lg border border-border p-6 mb-4">
          <h3 className="text-base font-semibold mb-4">Order Progress</h3>
            <div className="flex flex-col md:flex-row md:flex-wrap gap-2">
            {BUY_FLOW_PROGRESS_LABELS.map((label) => {
              const done =
                label === "Order Completed"
                  ? ((buyDetailOrder.flowSteps ?? []).find((s) => s.label === label)?.completed === true ||
                    buyDetailOrder.status === "Completed" ||
                    buyDetailOrder.status === "Order Completed")
                  : (buyDetailOrder.flowSteps ?? []).find((s) => s.label === label)?.completed === true;
              return (
                <div key={label} className={`rounded-lg border px-3 py-2 text-sm md:flex-1 md:min-w-[160px] ${done ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-900/20" : "border-slate-200 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-900/30"}`}>
                  <div className="flex items-center gap-2">
                    <span className={`font-medium ${done ? "text-emerald-700 dark:text-emerald-300" : "text-slate-600 dark:text-slate-300"}`}>
                      {done ? "Completed" : "Pending"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{label}</p>
                </div>
              );
            })}
            </div>
          </div>

          <div className="bg-card rounded-lg border border-border p-6 mb-4">
          <h3 className="text-base font-semibold mb-4">Logistics Summary</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div><Label className="text-xs text-muted-foreground">Shipment status</Label><p>{buyShipmentRow?.status?.trim() ? buyShipmentRow.status : "—"}</p></div>
            <div><Label className="text-xs text-muted-foreground">Carrier name</Label><p>{logistics?.carrierName || "—"}</p></div>
            <div><Label className="text-xs text-muted-foreground">Tracking number</Label><p>{logistics?.trackingNumber || "—"}</p></div>
            <div><Label className="text-xs text-muted-foreground">Tracking URL</Label>{logistics?.trackingUrl ? <a href={logistics.trackingUrl} target="_blank" rel="noreferrer" className="text-emerald-600 hover:underline">{logistics.trackingUrl}</a> : <p>—</p>}</div>
            <div><Label className="text-xs text-muted-foreground">Tracking status</Label><p>{trackingStatus}</p></div>
            <div><Label className="text-xs text-muted-foreground">Estimated amount</Label><p>{(() => {
              if (!logistics) return "—";
              const parts = [logistics.shippingAmount?.trim(), logistics.shippingCurrency?.trim()].filter(Boolean);
              return parts.length ? parts.join(" ") : "—";
            })()}</p></div>
            <div className="md:col-span-2"><Label className="text-xs text-muted-foreground">Insurance</Label><p>{(() => {
              if (!logistics) return "—";
              if (logistics.includeInsurance === true) {
                return [
                  "Yes",
                  logistics.insuranceProvider?.trim(),
                  logistics.insurancePolicyNumber?.trim(),
                  logistics.insuredValue != null ? String(logistics.insuredValue) : "",
                ].filter(Boolean).join(" · ") || "Yes";
              }
              if (logistics.includeInsurance === false) return "No";
              const extra = [
                logistics.insuranceProvider?.trim(),
                logistics.insurancePolicyNumber?.trim(),
                logistics.insuredValue != null ? String(logistics.insuredValue) : "",
              ].filter(Boolean).join(" · ");
              return extra || "—";
            })()}</p></div>
          </div>
          </div>

          <div className="bg-card rounded-lg border border-border p-6 mb-4">
          <h3 className="text-base font-semibold mb-4">Sent to User History</h3>
          <div>
            {(buyDetailOrder.sentToUser?.length ?? 0) > 0 ? (
              <div className="space-y-2">
                {buyDetailOrder.sentToUser!.map((s, idx) => (
                  <div key={`${s.type}-${idx}`} className="rounded-md border border-slate-200 dark:border-slate-700 p-3 text-sm">
                    <p className="font-medium">{s.type === "transport_link" ? "Tracking Link" : s.type === "qr_or_bank" ? "Payment Link" : s.type} · {s.channel}</p>
                    <p className="text-muted-foreground text-xs">{s.date}</p>
                    <p className="text-xs mt-1">{s.detail || s.label || "—"}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No sent history.</p>
            )}
          </div>
          </div>
        </div>

        <Dialog open={!!orderForStatus} onOpenChange={(open) => { if (!open) { setOrderForStatus(null); setStatusUpdateNote(""); setStatusUpdateConversation(""); } }}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Update Order Status</DialogTitle>
              <DialogDescription>Change the status for {orderForStatus?.orderId || orderForStatus?.id}. This will sync across the dashboard and app.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label>New status</Label>
                <Select value={newStatus} onValueChange={setNewStatus}>
                  <SelectTrigger className="mt-2"><SelectValue placeholder="Select status" /></SelectTrigger>
                  <SelectContent>
                    {(orderForStatus?.type === "Buy" ? BUY_ORDER_STATUSES : ORDER_STATUSES).map((s) => (
                      <SelectItem key={s} value={s}>{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOrderForStatus(null)}>Cancel</Button>
              <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={async () => {
                if (!orderForStatus) return;
                const flowSteps = computeFlowStepsForOrder(orderForStatus, newStatus);
                dispatch({ type: "UPDATE_ORDER", payload: { ...orderForStatus, status: newStatus, flowSteps } });
                await apiUpdateOrder(orderForStatus.id, { status: newStatus, flowSteps }).catch(() => { toast.error("Failed to save"); return; });
                toast.success("Order status updated");
                setOrderForStatus(null);
              }}>Save</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog open={!!orderForCancel} onOpenChange={(open) => !open && setOrderForCancel(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel order?</AlertDialogTitle>
              <AlertDialogDescription>This will cancel order {orderForCancel?.id}.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep</AlertDialogCancel>
              <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={() => {
                if (!orderForCancel) return;
                dispatch({ type: "UPDATE_ORDER", payload: { ...orderForCancel, status: "Cancelled" } });
                apiUpdateOrder(orderForCancel.id, { status: "Cancelled" }).catch(() => toast.error("Failed to save"));
                toast.success("Order cancelled");
                setOrderForCancel(null);
              }}>Cancel Order</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    );
  }

  return (
    <div className="dashboard-screen p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:flex-wrap justify-between items-start sm:items-center gap-4 w-full min-w-0">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white shrink-0 min-w-0">Orders & Settlements</h1>
        <div className="flex flex-wrap gap-2 sm:gap-3 shrink-0">
          <Button
            size="sm"
            type="button"
            className="bg-primary hover:bg-primary/90 text-primary-foreground gap-2 whitespace-nowrap"
            onClick={handleExport}
          >
            <Download className="w-4 h-4 shrink-0" />
            Export
          </Button>
        </div>
      </div>

      <div className="flex gap-2 mb-6 mt-6 relative z-10">
        <button
          type="button"
          onClick={() => setOrderFlowTab("buy")}
          className={`px-6 py-2 rounded-lg font-medium text-sm transition hover-interactive ${
            orderFlowTab === "buy"
              ? "bg-emerald-600 text-white"
              : "dashboard-flow-tab-inactive bg-muted text-muted-foreground"
          }`}
        >
          Buy Orders
        </button>
        <button
          type="button"
          onClick={() => setOrderFlowTab("sell")}
          className={`px-6 py-2 rounded-lg font-medium text-sm transition hover-interactive ${
            orderFlowTab === "sell"
              ? "bg-emerald-600 text-white"
              : "dashboard-flow-tab-inactive bg-muted text-muted-foreground"
          }`}
        >
          Sell Orders
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="border-border">
          <CardContent className="p-3 flex flex-col gap-0.5">
            <p className="text-xs text-muted-foreground">{orderFlowTab === "buy" ? "Total Buy Orders" : "Total volume"}</p>
            <p className="text-xl font-bold text-slate-900 dark:text-white">{orderFlowTab === "buy"
              ? buyOrders.length
              : sellKpiMetrics.empty
                ? "—"
                : hidePriceAmounts()
                  ? "—"
                  : sellKpiMetrics.volume}</p>
          </CardContent>
        </Card>
        <Card className="border-border">
          <CardContent className="p-3 flex flex-col gap-0.5">
            <p className="text-xs text-muted-foreground">Active</p>
            <p className="text-xl font-bold text-blue-600">{orderFlowTab === "buy" ? activeBuyOrdersCount : sellKpiMetrics.empty ? "—" : sellKpiMetrics.active}</p>
          </CardContent>
        </Card>
        <Card className="border-border">
          <CardContent className="p-3 flex flex-col gap-0.5">
            <p className="text-xs text-muted-foreground">{orderFlowTab === "buy" ? "Payment Pending" : "Pending release"}</p>
            <p className="text-xl font-bold text-amber-600">{orderFlowTab === "buy" ? buyPaymentPendingCount : sellKpiMetrics.empty ? "—" : sellKpiMetrics.pendingRelease}</p>
          </CardContent>
        </Card>
        <Card className="border-border">
          <CardContent className="p-3 flex flex-col gap-0.5">
            <p className="text-xs text-muted-foreground">Completed</p>
            <p className="text-xl font-bold text-emerald-600">{orderFlowTab === "buy" ? completedBuyOrdersCount : sellKpiMetrics.empty ? "—" : sellKpiMetrics.completed}</p>
          </CardContent>
        </Card>
      </div>

      {orderFlowTab === "sell" && (
        <p className="text-sm text-muted-foreground mb-4">
          Click View Order to manage the full sell flow for each order.
        </p>
      )}

      <Tabs value={orderFlowTab === "sell" ? "orders" : mainTab} onValueChange={(v) => setMainTab(v as "orders" | "settlements")} className="w-full">
        {orderFlowTab === "sell" ? (
          <TabsList className="h-10 bg-muted p-1 gap-1 rounded-lg border border-border">
            <TabsTrigger value="orders" className="rounded-md text-sm font-medium text-slate-700 dark:text-slate-300 data-[state=active]:bg-card data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-accent dark:data-[state=active]:text-emerald-400 gap-2">
              <Gem className="h-4 w-4" />
              All Orders ({sellOrders.length})
            </TabsTrigger>
          </TabsList>
        ) : (
          <TabsList className="h-10 bg-muted p-1 gap-1 rounded-lg border border-border">
            <TabsTrigger value="orders" className="rounded-md text-sm font-medium text-slate-700 dark:text-slate-300 data-[state=active]:bg-card data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-accent dark:data-[state=active]:text-emerald-400 gap-2">
              <Gem className="h-4 w-4" />
              All Orders ({buyOrders.length})
            </TabsTrigger>
            <TabsTrigger value="settlements" className="rounded-md text-sm font-medium text-slate-700 dark:text-slate-300 data-[state=active]:bg-card data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-accent dark:data-[state=active]:text-emerald-400 gap-2">
              <CreditCard className="h-4 w-4" />
              Settlements ({flowPendingCount} pending)
            </TabsTrigger>
          </TabsList>
        )}

        <TabsContent value="orders" className="mt-6">
          {orderFlowTab === "sell" ? (
            <OrderTable
            orders={sellOrders}
            registryUsers={state.registryUsers}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            scopeFilter={internationalFilter}
            onScopeFilterChange={(v) => setInternationalFilter(v)}
            onOpenDetails={(order) => {
              onOpenFullOrderDetail?.(order.id, order.type === "Buy" ? "buy" : "sell");
            }}
            onOpenFullOrderDetail={onOpenFullOrderDetail}
            onCallBuyer={handleCallBuyer}
            onReserveEscrow={(order) => setOrderForReserve(order)}
            onTrack={(order) => onNavigateToLogistics?.(order.id)}
            onRelease={(order) => {
              const tx = state.transactions.find((t) => t.orderId === order.id);
              if (tx) setReleaseConfirmTx(tx);
              else toast.error("No settlement", { description: "No pending transaction linked to this order." });
            }}
            dispatch={dispatch}
            use6StepFlow
          />
          ) : (
            <Card className="border-border">
              <CardHeader className="pb-3">
                <div className="flex flex-col sm:flex-row justify-between gap-4 flex-wrap">
                  <div>
                    <CardTitle className="text-base">Buy Orders</CardTitle>
                    <CardDescription className="text-muted-foreground">Simple buy order view with status and core actions.</CardDescription>
                  </div>
                  <div className="relative w-full sm:w-80">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search Order ID, mineral, or buyer..."
                      className="pl-9"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50 dark:bg-slate-900/50">
                        <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Step</TableHead>
                        <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Status</TableHead>
                        <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Order ID</TableHead>
                        <TableHead className="font-semibold text-slate-900 dark:text-slate-100">User</TableHead>
                        <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Mineral & Quantity</TableHead>
                        <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Total Due</TableHead>
                        <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Payment Status</TableHead>
                        <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Settlement Status</TableHead>
                        <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Facility</TableHead>
                        <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Date</TableHead>
                        <TableHead className="text-right font-semibold text-slate-900 dark:text-slate-100">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {buyOrders.map((order) => {
                        const paymentReceived = (order.flowSteps ?? []).find((s) => s.label === "Payment Received")?.completed === true;
                        const settlementStatus =
                          order.status === "Completed" || order.status === "Order Completed"
                            ? "Settled"
                            : paymentReceived
                              ? "Paid"
                              : "Pending";
                        return (
                        <TableRow
                          key={order.id}
                          className="cursor-pointer hover-interactive"
                          onClick={() => onOpenBuyOrderDetails?.(order.id)}
                        >
                          <TableCell className="text-sm font-medium text-slate-700 dark:text-slate-300">
                            {order.status === "Order Submitted" ? "Order Submitted" :
                              order.status === "Awaiting Team Contact" ? "Awaiting Contact" :
                              order.status === "Price Confirmed" ? "Price Confirmed" :
                              order.status === "Payment Initiated" ? "Payment Initiated" :
                              (order.status === "Completed" || order.status === "Order Completed") ? "Order Completed" :
                              order.status}
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={order.status} />
                          </TableCell>
                          <TableCell>
                            <button
                              type="button"
                              className="font-medium text-[#A855F7] hover:underline"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenBuyOrderDetails?.(order.id);
                              }}
                            >
                              {order.id}
                            </button>
                          </TableCell>
                          <TableCell className="text-sm text-slate-700 dark:text-slate-300">{getRegistryUserName(state.registryUsers, order.userId)}</TableCell>
                          <TableCell>
                            <div>
                              <div className="font-medium text-slate-900 dark:text-white">{order.mineral}</div>
                              <div className="text-sm text-muted-foreground">{order.qty} {order.unit}</div>
                            </div>
                          </TableCell>
                          <TableCell className="text-sm text-slate-900 dark:text-slate-100">
                            {String(order.orderSummary?.total ?? (order as any)?.finalAmount ?? "—")}
                          </TableCell>
                          <TableCell>
                            <Badge className={paymentReceived ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}>
                              {paymentReceived ? "Received" : "Pending"}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge className={settlementStatus === "Settled" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" : settlementStatus === "Paid" ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}>
                              {settlementStatus}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm text-slate-900 dark:text-slate-100">{order.facility?.name ?? "—"}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{order.createdAt}</TableCell>
                          <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="flex gap-2 justify-end">
                              <button
                                type="button"
                                onClick={() => onOpenBuyOrderDetails?.(order.id)}
                                style={{background:"transparent", border:"1px solid #d1d5db", color:"#374151", padding:"6px 14px", borderRadius:"6px", cursor:"pointer", fontSize:"14px"}}
                              >
                                Details
                              </button>
                              <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => onOpenFullOrderDetail?.(order.id, "buy", "progress")}>View Order</Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      )})}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {orderFlowTab !== "sell" && (
        <TabsContent value="settlements" className="mt-6 space-y-6">
          <SettlementsTab
            onReleasePaymentRequest={(tx) => setReleaseConfirmTx(tx)}
            onOpenOrderDetail={onOpenFullOrderDetail}
          />
          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Settlements (payments)</CardTitle>
              <CardDescription className="text-muted-foreground">Payment and settlement records linked to orders. Filter by scope, status, and method.</CardDescription>
              <div className="flex flex-wrap gap-2 pt-2">
                <Select value={internationalFilter} onValueChange={(v) => setInternationalFilter(v as "all" | "domestic" | "international")}>
                  <SelectTrigger className="w-[150px]">
                    <SelectValue placeholder="Scope" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All scope</SelectItem>
                    <SelectItem value="domestic">Domestic only</SelectItem>
                    <SelectItem value="international">International only</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={statusFilterSettlement} onValueChange={(v) => setStatusFilterSettlement(v as "all" | "Pending" | "Completed" | "Failed")}>
                  <SelectTrigger className="w-[140px]">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All status</SelectItem>
                    <SelectItem value="Pending">Pending</SelectItem>
                    <SelectItem value="Completed">Completed</SelectItem>
                    <SelectItem value="Failed">Failed</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={methodFilter} onValueChange={(v) => setMethodFilter(v as "all" | "Bank Transfer" | "Wise" | "Blockchain Settlement")}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="Method" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All methods</SelectItem>
                    <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                    <SelectItem value="Wise">Wise</SelectItem>
                    <SelectItem value="Blockchain Settlement">Blockchain Settlement</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent>
              <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50 dark:bg-slate-900/50">
                      <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Transaction ID</TableHead>
                      <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Order ID</TableHead>
                      <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Counterparty</TableHead>
                      <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Type</TableHead>
                      <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Scope</TableHead>
                      <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Mineral</TableHead>
                      {!hidePriceAmounts() && <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Total due</TableHead>}
                      {!hidePriceAmounts() && <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Fee</TableHead>}
                      {!hidePriceAmounts() && <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Net</TableHead>}
                      {!hidePriceAmounts() && <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Currency</TableHead>}
                      <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Method</TableHead>
                      <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Status</TableHead>
                      <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Date & time</TableHead>
                      <TableHead className="font-semibold text-slate-900 dark:text-slate-100">Payout</TableHead>
                      <TableHead className="text-right font-semibold text-slate-900 dark:text-slate-100">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredTransactions.map((tx) => {
                      const order = allOrders.find((o) => o.id === tx.orderId);
                      const dueDisplay = order
                        ? resolveOrderTotalDueDisplay(order) || getBuyOrderPriceDisplay(order, state.minerals)
                        : tx.finalAmount;
                      const recordNorm = String(tx.finalAmount ?? "").replace(/[$,\s]/g, "").toLowerCase();
                      const dueNorm = String(dueDisplay ?? "").replace(/[$,\s]/g, "").toLowerCase();
                      const showRecordNote = Boolean(order && recordNorm && dueNorm && recordNorm !== dueNorm);
                      const txIntl = getTransactionIsInternational(tx, allOrders, state.registryUsers);
                      const payout = tx.payoutId ? state.payouts?.find((p) => p.id === tx.payoutId) : null;
                      return (
                        <TableRow key={tx.id}>
                          <TableCell className="font-medium text-emerald-600">{tx.id}</TableCell>
                          <TableCell className="text-sm text-slate-900 dark:text-slate-100">{tx.orderId}</TableCell>
                          <TableCell className="text-sm text-slate-700 dark:text-slate-300">{order ? getRegistryUserName(state.registryUsers, order.userId) : "—"}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className={tx.orderType === "Buy" ? "bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-300" : "bg-amber-50 text-amber-700 dark:bg-amber-900/20 dark:text-amber-300"}>
                              {tx.orderType}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={txIntl ? "bg-violet-50 text-violet-700 dark:bg-violet-900/20 dark:text-violet-300 border-violet-200" : "bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}>
                              {txIntl ? "International" : "Domestic"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm text-slate-900 dark:text-slate-100">{tx.mineral}</TableCell>
                          {!hidePriceAmounts() && (
                            <TableCell className="text-slate-900 dark:text-slate-100">
                              <div className="font-medium">{dueDisplay}</div>
                              {showRecordNote && (
                                <div className="text-xs text-muted-foreground mt-0.5">Record: {tx.finalAmount}</div>
                              )}
                            </TableCell>
                          )}
                          {!hidePriceAmounts() && <TableCell className="text-sm text-muted-foreground">{tx.serviceFee ?? "—"}</TableCell>}
                          {!hidePriceAmounts() && <TableCell className="text-sm text-muted-foreground">{tx.netAmount ?? "—"}</TableCell>}
                          {!hidePriceAmounts() && <TableCell className="text-sm text-slate-900 dark:text-slate-100">{tx.currency ?? "—"}</TableCell>}
                          <TableCell className="text-sm text-slate-900 dark:text-slate-100">{tx.method ?? "—"}{tx.paymentChannel ? ` · ${tx.paymentChannel}` : ""}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className={tx.status === "Completed" ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300" : tx.status === "Pending" ? "bg-amber-50 text-amber-700 dark:bg-amber-900/20 dark:text-amber-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}>
                              {tx.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground text-sm whitespace-nowrap">{tx.date ?? "—"}{tx.time ? ` ${tx.time}` : ""}</TableCell>
                          <TableCell className="text-xs">{payout ? <span className="text-emerald-600 dark:text-emerald-400" title={payout.label}>{payout.id}</span> : "—"}</TableCell>
                          <TableCell className="text-right">
                            {order && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-8 gap-1.5 px-3"
                                onClick={() => {
                                  onOpenFullOrderDetail?.(order.id, order.type === "Buy" ? "buy" : "sell");
                                }}
                              >
                                <Eye className="h-4 w-4" />
                                View order
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
        )}
      </Tabs>

      {/* Reserve escrow confirmation */}
      <Dialog open={!!orderForReserve} onOpenChange={(open) => { if (!open) setOrderForReserve(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-black dark:text-white">Reserve in escrow?</DialogTitle>
            <DialogDescription className="text-black dark:text-slate-200 mt-2">
              {orderForReserve && (
                <>
                  Reserve {hidePriceAmounts() ? "—" : getBuyOrderPriceDisplay(orderForReserve, state.minerals)} for order {orderForReserve.orderId || orderForReserve.id}? Money will be marked as reserved and step 3 complete.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-row items-center justify-end gap-3 pt-4 mt-4 border-t border-slate-200 dark:border-slate-700">
            <Button variant="outline" onClick={() => setOrderForReserve(null)}>Cancel</Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => { handleReserveConfirm(); setOrderForReserve(null); }}
              className="font-medium px-5 py-2"
            >
              Reserve $ — Complete Step 3/6
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Release payment confirmation */}
      <AlertDialog open={!!releaseConfirmTx} onOpenChange={(open) => { if (!open) setReleaseConfirmTx(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Release payment?</AlertDialogTitle>
            <AlertDialogDescription>
              {releaseConfirmTx && (
                <>
                  Release {hidePriceAmounts() ? "—" : releaseConfirmTx.finalAmount} to seller for order {releaseConfirmTx.orderId}? This will complete the settlement and mark the order done.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => releaseConfirmTx && handleReleasePayment(releaseConfirmTx)} className="bg-emerald-600 hover:bg-emerald-700">
              Release Payment
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!orderForStatus} onOpenChange={(open) => { if (!open) { setOrderForStatus(null); setStatusUpdateNote(""); setStatusUpdateConversation(""); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Update Order Status</DialogTitle>
            <DialogDescription>Change the status for {orderForStatus?.orderId || orderForStatus?.id}. This will sync across the dashboard and app. A call history entry will be created so it appears in Call history.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>New status</Label>
              <Select value={newStatus} onValueChange={setNewStatus}>
                <SelectTrigger className="mt-2"><SelectValue placeholder="Select status" /></SelectTrigger>
                <SelectContent>
                  {(orderForStatus?.type === "Buy" ? BUY_ORDER_STATUSES : ORDER_STATUSES).map((s) => {
                    const isBlurred = orderForStatus?.contactVerified && (s === "Order Submitted" || s === "Awaiting Team Contact");
                    return (
                      <SelectItem key={s} value={s} disabled={isBlurred} className={isBlurred ? "opacity-50 pointer-events-none" : ""}>
                        {s}{isBlurred ? " (locked after contact verified)" : ""}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="status-note-otm">Details for call history (optional)</Label>
              <Input id="status-note-otm" value={statusUpdateNote} onChange={(e) => setStatusUpdateNote(e.target.value)} placeholder="e.g. Customer confirmed delivery date" className="mt-2" />
            </div>
            <div>
              <Label htmlFor="status-conversation-otm">Conversation scenario for call history (optional)</Label>
              <Textarea id="status-conversation-otm" value={statusUpdateConversation} onChange={(e) => setStatusUpdateConversation(e.target.value)} placeholder="Chat-like summary of the conversation" rows={3} className="resize-none mt-2" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setOrderForStatus(null); setStatusUpdateNote(""); setStatusUpdateConversation(""); }}>Cancel</Button>
            <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={async () => {
              if (!orderForStatus) return;
              const flowSteps = computeFlowStepsForOrder(orderForStatus, newStatus);
              dispatch({ type: "UPDATE_ORDER", payload: { ...orderForStatus, status: newStatus, flowSteps } });
              await apiUpdateOrder(orderForStatus.id, { status: newStatus, flowSteps }).catch(() => { toast.error("Failed to save"); return; });
              const phone = orderForStatus.contactInfo?.phone || orderForStatus.facility?.contact || "";
              const userName = orderForStatus.contactInfo?.name || (orderForStatus.userId ? getRegistryUserName(state.registryUsers, orderForStatus.userId) : undefined) || "";
              if (phone) {
                try {
                  const res = await createCallHistory({
                    phoneNumber: phone,
                    orderId: orderForStatus.id,
                    userId: orderForStatus.userId,
                    userName: userName || undefined,
                    contextLabel: orderForStatus.orderId || orderForStatus.id,
                    note: statusUpdateNote.trim() || `Order status updated to ${newStatus}`,
                    conversationScenario: statusUpdateConversation.trim() || undefined,
                    admin: "Admin",
                    contactMethod: "Mobile",
                    type: "call",
                  });
                  dispatch({ type: "ADD_CALL_HISTORY", payload: { ...res, normalizedPhone: res.normalizedPhone } });
                } catch { /* non-blocking */ }
              }
              toast.success("Order status updated", { description: `${orderForStatus.orderId || orderForStatus.id} → ${newStatus}. Pipeline updated.${phone ? " Logged to Call history." : ""}` });
              setOrderForStatus(null);
              setStatusUpdateNote("");
              setStatusUpdateConversation("");
            }}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!orderForCancel} onOpenChange={(open) => !open && setOrderForCancel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel order?</AlertDialogTitle>
            <AlertDialogDescription>This will cancel order {orderForCancel?.id}. The change will reflect in the app and dashboard.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={() => {
              if (!orderForCancel) return;
              dispatch({ type: "UPDATE_ORDER", payload: { ...orderForCancel, status: "Cancelled" } });
              apiUpdateOrder(orderForCancel.id, { status: "Cancelled" }).catch(() => toast.error("Failed to save"));
              toast.success("Order cancelled", { description: orderForCancel.id });
              setOrderForCancel(null);
            }}>Cancel Order</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}