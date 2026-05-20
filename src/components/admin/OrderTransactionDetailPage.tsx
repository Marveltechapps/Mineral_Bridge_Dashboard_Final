import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "../ui/breadcrumb";
import { ArrowLeft, CreditCard, ExternalLink, Gem, Mail, MapPin, Phone, User } from "lucide-react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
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
import { useDashboardStore, getRegistryUserName, apiOrderToStore } from "../../store/dashboardStore";
import type { Order, Transaction } from "../../store/dashboardStore";
import type { ApiOrder } from "../../lib/dashboardApi";
import type { FinancialFlowStep } from "../../lib/financialApi";
import { FLOW_STEPS } from "../../lib/financialApi";
import { Stepper6 } from "./orders/Stepper6";
import { formatSellPaymentDisplay, resolveSellPaymentAmount } from "../../lib/sellOrderPayment";
import { BuyFlow6 } from "./orders/BuyFlow6";
import { SellFlow6 } from "./orders/SellFlow6";
import {
  updateOrder as apiUpdateOrder,
  updateTransaction as apiUpdateTransaction,
  sendNotificationToUser,
  fetchOrder,
} from "../../lib/dashboardApi";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../ui/tooltip";
import { getBuyOrderPriceDisplay } from "../../lib/buyOrderCatalogPrice";
import { hidePriceAmounts } from "../../lib/pricingFlags";
import { findOrderInStore } from "../../lib/resolveOrder";
import { hydrateSellOrderContext } from "../../lib/sellOrderHydration";

const BUY_FLOW_LABELS = ["Order Submitted", "Awaiting Team Contact", "Price Confirmed", "Payment Initiated", "Order Completed"] as const;
const SELL_FLOW_LABELS = [
  "Order Submitted",
  "Team Contact",
  "Testing",
  "Payment",
  "Collection & Logistics",
  "Completed",
] as const;

const SELL_STEPPER_LABELS = [
  "Order Submitted",
  "Team Contact",
  "Testing",
  "Payment",
  "Collection & Logistics",
  "Completed",
];

const safeFormatDate = (val: unknown) => {
  if (!val) return "—";
  const d = new Date(String(val));
  return isNaN(d.getTime()) ? "—" : d.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
};

const formatDateOnly = (val: unknown) => {
  if (!val) return "—";
  const d = new Date(String(val));
  return isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-US", { dateStyle: "medium" });
};
const toPositiveAmount = (val: unknown) => {
  const n = Number(val ?? 0);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const getFinancialCurrency = (val: unknown) => {
  const raw = String(val ?? "").trim();
  return /^[A-Za-z]{3}$/.test(raw) ? raw.toUpperCase() : "USD";
};
const formatFinancialAmount = (val: unknown, currency: string) => {
  const amount = toPositiveAmount(val);
  return amount != null ? `${amount} ${currency}` : "—";
};

/** Order flow / Payment / Logistics tab triggers (sell management). */
const SELL_MAIN_TAB_TRIGGER_CLASS =
  "rounded-md px-3 py-1.5 text-[13px] font-semibold !bg-emerald-600 !text-white hover:!bg-emerald-700 data-[state=active]:!bg-emerald-700 data-[state=active]:!text-white data-[state=active]:shadow-md border-0 transition-colors";

/** Plain outline control for sell order Payment / Transaction / Logistics tab headers */
const SELL_TAB_BTN_STYLE: CSSProperties = {
  background: "transparent",
  border: "1px solid #d1d5db",
  color: "#374151",
  padding: "6px 14px",
  borderRadius: "6px",
  cursor: "pointer",
  fontSize: "13px",
};

/** Sell overview: one amount + one ISO currency (avoids "$23.5 12" when `currency` is wrong or amount string is mangled). */
function formatSellOrderTotalDue(order: Order, relatedTx: Transaction | null): string {
  const o = order as Order & { paymentAmount?: unknown; paymentCurrency?: string; finalAmount?: unknown };
  const summary = order as Order & { orderSummary?: { total?: unknown } };
  const raw =
    o.paymentAmount ??
    o.aiEstimatedAmount ??
    o.lcAmount ??
    o.transferAmount ??
    summary.orderSummary?.total ??
    o.finalAmount ??
    relatedTx?.finalAmount ??
    null;
  if (raw === null || raw === undefined) return "—";
  const rawStr = String(raw).trim();
  if (rawStr === "" || rawStr === "—") return "—";

  const curRaw = String(o.paymentCurrency ?? order.currency ?? "USD").trim();
  const code = /^[A-Za-z]{2,4}$/.test(curRaw) ? curRaw.toUpperCase() : "USD";

  let amountPart = rawStr;
  const parts = amountPart.split(/\s+/);
  if (parts.length >= 2) {
    const last = parts[parts.length - 1]!;
    const rest = parts.slice(0, -1).join(" ");
    const restNum = rest.replace(/^\$/, "").replace(/,/g, "");
    if (/^\$?[\d.]+$/.test(restNum) && /^\d+$/.test(last) && last.length <= 3 && Number(last) <= 999) {
      amountPart = rest;
    }
  }

  const numeric =
    typeof raw === "number" && Number.isFinite(raw)
      ? raw
      : Number(String(amountPart).replace(/[^0-9.-]/g, ""));
  if (Number.isFinite(numeric) && /\d/.test(String(amountPart))) {
    try {
      return new Intl.NumberFormat("en-US", { style: "currency", currency: code }).format(numeric);
    } catch {
      return `${amountPart} ${code}`;
    }
  }
  if (/[A-Za-z]{2,4}\s*$/.test(amountPart)) return amountPart;
  return `${amountPart} ${code}`;
}

function sellGlobalStepFromStatus(status: string): number {
  const m: Record<string, number> = {
    Submitted: 1,
    "Order Submitted": 1,
    "Awaiting Team Contact": 2,
    "Dashboard Contacted": 2,
    "Sample Test Required": 3,
    "Testing Scheduled": 3,
    "Testing Confirmed": 3,
    "Price Confirmed": 4,
    "Payment Initiated": 5,
    "Logistics In Progress": 5,
    Completed: 6,
    "Order Completed": 6,
    Cancelled: 1,
  };
  return m[status] ?? 1;
}

function parseEtaFromNotes(notes: string): { eta: string; rest: string } {
  if (!notes.trim()) return { eta: "", rest: "" };
  const lines = notes.split("\n");
  const idx = lines.findIndex((l) => l.trim().toLowerCase().startsWith("estimated delivery:"));
  if (idx === -1) return { eta: "", rest: notes.trim() };
  const eta = lines[idx].replace(/^[^:]*:\s*/i, "").trim();
  const rest = [...lines.slice(0, idx), ...lines.slice(idx + 1)].join("\n").trim();
  return { eta, rest };
}

export interface OrderTransactionDetailPageProps {
  orderId: string;
  type: "buy" | "sell";
  onBack: () => void;
  originLabel?: string;
  originView?: string;
  /** Switch to full order detail (Overview, Communication, Testing, etc.). Back there goes to Buy/Sell Management. */
  onOpenFullOrderDetail?: () => void;
  /** Open the full 6-step flow in Financial & Reporting at the given transaction and step. */
  onOpenFinancialFlow?: (transactionId: string, step: FinancialFlowStep) => void;
  onNavigateToFinancial?: (orderId: string) => void;
  onNavigateToPartnersThirdParty?: (orderId: string) => void;
  /** Logistics → 3rd Party Details for this order (same view as deep link with `logisticsOpenThirdParty`). */
  onNavigateToLogisticsThirdParty?: (orderId: string) => void;
  onOpenLogisticsEdit?: (orderId: string) => void;
  onNavigateToCallHistory?: (args: { orderId: string }) => void;
  onNavigateToEnquiries?: (userId?: string, orderId?: string) => void;
}

export function OrderTransactionDetailPage({
  orderId,
  type,
  onBack,
  originLabel,
  originView: _originView,
  onOpenFullOrderDetail,
  onOpenFinancialFlow,
  onNavigateToFinancial,
  onNavigateToPartnersThirdParty,
  onNavigateToLogisticsThirdParty,
  onOpenLogisticsEdit,
  onNavigateToCallHistory,
  onNavigateToEnquiries,
}: OrderTransactionDetailPageProps) {
  const { state, dispatch } = useDashboardStore();
  const [orderForReserve, setOrderForReserve] = useState<Order | null>(null);
  const [releaseConfirmTx, setReleaseConfirmTx] = useState<Transaction | null>(null);
  const [retryingSettlement, setRetryingSettlement] = useState(false);
  const [sellViewTab, setSellViewTab] = useState<"flow" | "payment" | "logistics">("flow");
  const [resendPaymentLoading, setResendPaymentLoading] = useState(false);
  const [paymentSnapshotLoading, setPaymentSnapshotLoading] = useState(false);
  const [logisticsDeliveredLocal, setLogisticsDeliveredLocal] = useState(false);
  const [markingLogisticsDelivered, setMarkingLogisticsDelivered] = useState(false);
  const [orderFetchPending, setOrderFetchPending] = useState(false);
  const [sellFlowStepHint, setSellFlowStepHint] = useState(0);

  useEffect(() => {
    setLogisticsDeliveredLocal(false);
  }, [orderId]);

  const order = useMemo(
    () => findOrderInStore(orderId, state.buyOrders, state.sellOrders, type),
    [orderId, type, state.buyOrders, state.sellOrders],
  );

  useEffect(() => {
    if (order || !orderId.trim()) return;
    let cancelled = false;
    setOrderFetchPending(true);
    fetchOrder(orderId.trim())
      .then((raw) => {
        if (cancelled || !raw) return;
        const storeOrder = apiOrderToStore(raw as ApiOrder);
        const list = storeOrder.type === "Sell" ? state.sellOrders : state.buyOrders;
        const exists = list.some(
          (o) => o.id === storeOrder.id || (o.orderId != null && o.orderId === storeOrder.orderId),
        );
        dispatch({ type: exists ? "UPDATE_ORDER" : "ADD_ORDER", payload: storeOrder });
        if (storeOrder.type === "Sell") {
          void hydrateSellOrderContext(storeOrder, dispatch);
        }
      })
      .catch(() => {
        /* store may still resolve on next render */
      })
      .finally(() => {
        if (!cancelled) setOrderFetchPending(false);
      });
    return () => {
      cancelled = true;
    };
  }, [order, orderId, dispatch, state.buyOrders, state.sellOrders]);

  useEffect(() => {
    if (!order || order.type !== "Sell") return;
    void hydrateSellOrderContext(order, dispatch);
  }, [order?.id, order?.type, dispatch]);

  const relatedTx = useMemo(() => {
    if (!order) return null;
    return (
      state.transactions
        .filter((t) => {
          const txOrderId = String(t.orderId ?? "");
          return txOrderId === String(order.id) || txOrderId === String((order as { _id?: string })._id ?? "");
        })
        .sort((a, b) => {
          const at = Date.parse(String(a.createdAt ?? a.date ?? ""));
          const bt = Date.parse(String(b.createdAt ?? b.date ?? ""));
          if (Number.isNaN(at) && Number.isNaN(bt)) return 0;
          if (Number.isNaN(at)) return 1;
          if (Number.isNaN(bt)) return -1;
          return bt - at;
        })[0] ?? null
    );
  }, [order, state.transactions]);
  const sellPaymentTx = useMemo(() => {
    if (!order || order.type !== "Sell") return null;
    const oid = String((order as { _id?: string })._id || order.id);
    return (
      state.transactions
        .filter((tx) => tx.orderId === oid && tx.orderType === "Sell")
        .sort((a, b) => {
          const at = Date.parse(String(a.createdAt ?? a.date ?? ""));
          const bt = Date.parse(String(b.createdAt ?? b.date ?? ""));
          if (Number.isNaN(at) && Number.isNaN(bt)) return 0;
          if (Number.isNaN(at)) return 1;
          if (Number.isNaN(bt)) return -1;
          return bt - at;
        })[0] ?? null
    );
  }, [order, state.transactions]);
  const registryUser = order ? state.registryUsers.find((u) => u.id === order.userId) : null;
  const orderTotalDueDisplay = useMemo(
    () => (order ? getBuyOrderPriceDisplay(order, state.minerals) : "—"),
    [order, state.minerals]
  );
  const sellOverviewTotalDue = useMemo(() => {
    if (!order || type !== "sell") return "—";
    return formatSellOrderTotalDue(order, relatedTx);
  }, [order, type, relatedTx]);
  const sellHeaderAmount = useMemo(() => {
    if (!order || type !== "sell") return null;
    const o = order as any;
    const amt = o.lcAmount ?? o.paymentAmount ?? o.transferAmount ?? o.aiEstimatedAmount;
    const cur = /^[A-Z]{3}$/.test(String(o.currency ?? "")) ? o.currency : "USD";
    return amt ? `${amt} ${cur}` : null;
  }, [order, type]);
  const displayPhone = order?.contactInfo?.phone ?? registryUser?.phone;
  const displayEmail = order?.contactInfo?.email ?? registryUser?.email;
  const currentStep = order?.currentStep ?? 1;
  const globalStep =
    type === "buy"
      ? currentStep
      : Math.max(
          sellGlobalStepFromStatus(order?.status ?? ""),
          order?.currentStep ?? 1,
          sellFlowStepHint,
          1,
        );
  const logisticsForOrder = order
    ? state.logisticsDetails[order.id] ?? state.logisticsDetails[String((order as { _id?: string })._id || order.id)]
    : undefined;
  const testingDetail = useMemo(() => {
    if (!order || type !== "sell") return null;
    const orderAny = order as any;
    const fromOrder = orderAny.testingDetails ?? orderAny.testing ?? orderAny.thirdPartyTesting;
    if (fromOrder) return fromOrder;
    const fromStore =
      state.testingDetails?.[order.id] ??
      (order.orderId ? state.testingDetails?.[order.orderId] : undefined) ??
      Object.values(state.testingDetails ?? {}).find((entry: any) => entry.orderId === order.id || entry.orderId === order.orderId);
    if (fromStore) return fromStore;
    const fromActive = (state.activeTestingOrders ?? []).find((entry: any) =>
      entry.orderId === order.id || entry.orderId === order.orderId || entry.sellOrderId === order.id
    );
    return fromActive ?? null;
  }, [order, type, state.testingDetails, state.activeTestingOrders]);

  const sellPaymentInitiated = useMemo(() => {
    if (!order || order.type !== "Sell") return false;
    return Boolean(
      order.paymentIssuedAt ||
        order.paymentType === "LC" ||
        order.paymentType === "BankTransfer" ||
        order.status === "Payment Initiated" ||
        order.status === "Logistics In Progress" ||
        order.status === "Order Completed" ||
        sellPaymentTx?.status === "Payment Initiated" ||
        (sellPaymentTx?.status as string) === "Released" ||
        sellPaymentTx?.status === "Completed",
    );
  }, [order, sellPaymentTx?.status]);

  const sellOrderExt = order && order.type === "Sell"
    ? (order as Order & {
        paymentAmount?: string | number | null;
        paymentReleasedAt?: string;
        logisticsDeliveredAt?: string;
        paymentInitiated?: boolean;
        paymentCurrency?: string;
        lcType?: string;
        logisticsCarrier?: string;
        logisticsTracking?: string;
        logisticsTrackingUrl?: string;
        logisticsEstimatedDelivery?: string;
        logisticsNotes?: string;
        estimatedDelivery?: string;
      })
    : null;
  const logisticsDeliveredEffective = Boolean(sellOrderExt?.logisticsDeliveredAt) || logisticsDeliveredLocal;
  const logisticsNotesParsed = useMemo(
    () => parseEtaFromNotes(logisticsForOrder?.notes ?? ""),
    [logisticsForOrder?.notes],
  );

  const sellPaymentTabModel = useMemo(() => {
    if (!order || order.type !== "Sell") {
      return {
        hasData: false,
        pd: {} as Record<string, unknown>,
        pt: "" as string,
        ptKey: "" as "" | "LC" | "BankTransfer",
        amt: "—" as string | number,
        cur: "",
        amtLabel: "—",
        ref: "—",
        issuedLabel: "Not issued yet" as string,
      };
    }
    const o = order as Order & { lcType?: string; paymentAmount?: string | number | null };
    const tx = sellPaymentTx;
    const txExtra = tx as Transaction & { reference?: string };
    const pd = (tx?.paymentDetails || {}) as Record<string, unknown>;

    const ptRaw = o.paymentType ?? o.lcType ?? tx?.method ?? pd.paymentType ?? "";
    const pt = String(ptRaw ?? "").trim();
    const ptKey: "" | "LC" | "BankTransfer" =
      pt === "LC" ? "LC" : pt === "BankTransfer" || pt === "Bank Transfer" ? "BankTransfer" : "";

    const amtRaw =
      o.paymentAmount ??
      o.lcAmount ??
      o.transferAmount ??
      o.aiEstimatedAmount ??
      tx?.finalAmount ??
      pd.lcAmount ??
      pd.transferAmount;

    let amt: string | number = "—";
    if (amtRaw !== undefined && amtRaw !== null && String(amtRaw).trim() !== "") {
      amt = typeof amtRaw === "number" ? amtRaw : String(amtRaw);
    }

    const ref = String(o.transferRef ?? txExtra.reference ?? tx?.paymentDetails?.reference ?? (pd.transferRef as string) ?? "")
      .trim() || "—";

    const issuedRaw = o.paymentIssuedAt ?? tx?.date ?? (pd.initiatedAt as string | undefined);
    const issuedLabel = issuedRaw ? safeFormatDate(issuedRaw) : "Not issued yet";

    const curRaw = String(sellOrderExt?.paymentCurrency ?? o.currency ?? "").trim();
    const cur = /^[A-Za-z]{2,4}$/.test(curRaw) ? curRaw.toUpperCase() : "USD";
    const amtText = typeof amt === "number" ? amt.toLocaleString() : String(amt).trim();
    const amtLabel = amtText !== "—" && amtText !== "" ? (cur ? `${amtText} ${cur}` : amtText) : "—";

    const hasData = Boolean(
      issuedRaw ||
        o.paymentIssuedAt ||
        pt === "LC" ||
        pt === "BankTransfer" ||
        (pt && pt.length > 0) ||
        (amt !== "—" && String(amt).trim() !== "") ||
        (ref !== "—" && ref !== "") ||
        o.lcNumber ||
        o.transferRef ||
        tx?.finalAmount,
    );

    const ptDisplay =
      pt === "LC" || pt === "BankTransfer" ? pt : pt === "Bank Transfer" ? "Bank Transfer" : hasData && pt ? pt : pt || "";

    return { hasData, pd, pt: ptDisplay, ptKey, amt, cur, amtLabel, ref, issuedLabel };
  }, [order, sellPaymentTx, sellOrderExt?.paymentCurrency]);

  const settlementTx = type === "sell" ? sellPaymentTx ?? relatedTx : relatedTx;

  const logisticsData = useMemo(() => {
    if (!order || order.type !== "Sell") {
      return {
        carrier: "—",
        tracking: "—",
        trackingUrl: null as string | null,
        estimatedDelivery: "—",
        notes: "—",
        status: "Pending" as "Pending" | "In Transit" | "Delivered",
        hasData: false,
      };
    }
    const orderLogistics = order as Order & {
      carrierName?: string;
      trackingNumber?: string;
      trackingUrl?: string;
      estimatedDelivery?: string;
    };
    const logisticsStore = logisticsForOrder as
      | {
          carrier?: string;
          trackingNumber?: string;
          trackingUrl?: string;
          estimatedDelivery?: string;
          notes?: string;
        }
      | undefined;
    const carrier = String(sellOrderExt?.logisticsCarrier ?? orderLogistics.carrierName ?? logisticsStore?.carrier ?? "").trim();
    const tracking = String(sellOrderExt?.logisticsTracking ?? orderLogistics.trackingNumber ?? logisticsStore?.trackingNumber ?? "").trim();
    const trackingUrl = String(sellOrderExt?.logisticsTrackingUrl ?? orderLogistics.trackingUrl ?? logisticsStore?.trackingUrl ?? "").trim();
    const estimatedDelivery = String(
      sellOrderExt?.logisticsEstimatedDelivery ?? sellOrderExt?.estimatedDelivery ?? logisticsStore?.estimatedDelivery ?? "",
    ).trim();
    const notes = String(sellOrderExt?.logisticsNotes ?? logisticsNotesParsed.rest ?? "").trim();
    const hasData = Boolean(carrier || tracking || trackingUrl || estimatedDelivery || notes);
    return {
      carrier: carrier || "—",
      tracking: tracking || "—",
      trackingUrl: trackingUrl || null,
      estimatedDelivery: estimatedDelivery || "—",
      notes: notes || "—",
      status: logisticsDeliveredEffective ? "Delivered" : order.mineralCollected ? "In Transit" : "Pending",
      hasData,
    };
  }, [order, logisticsDeliveredEffective, logisticsForOrder, logisticsNotesParsed.rest, sellOrderExt]);

  const sellLogisticsInTransit = useMemo(() => {
    if (!order || order.type !== "Sell" || !logisticsData.hasData) return false;
    return logisticsData.status === "In Transit";
  }, [order, logisticsData]);

  const sellSettlement = useMemo(() => {
    if (!order || type !== "sell") {
      return {
        amountText: "—",
        currency: "USD",
        badgeLabel: "Pending",
        badgeClassName: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
        releasedAt: "",
        isReleased: false,
        isInitiated: false,
      };
    }
    const sellOrderExtAny = order as any;
    const settlementCurrency = "USD";
    const amountText = (() => {
      const o = order as any;
      const amt = o.lcAmount ?? o.paymentAmount ?? o.transferAmount ?? null;
      return amt != null ? `${amt} ${settlementCurrency}` : "—";
    })();
    const releasedAt = String(sellOrderExt?.paymentReleasedAt ?? order.mineralCollectedAt ?? "").trim();
    const isReleased = Boolean(order.mineralCollected || sellOrderExt?.paymentReleasedAt);
    const isInitiated = !isReleased && Boolean(sellOrderExt?.paymentInitiated || order.paymentType || sellOrderExt?.lcType);
    const badgeLabel = isReleased ? "Payment Released" : isInitiated ? "Payment Initiated" : "Pending";
    const badgeClassName = isReleased
      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"
      : isInitiated
        ? "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300"
        : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
    return { amountText, currency: settlementCurrency, badgeLabel, badgeClassName, releasedAt, isReleased, isInitiated };
  }, [order, sellOrderExt, sellPaymentTx, type]);

  const handleCallBuyer = (o: Order) => {
    const phone = o.contactInfo?.phone ?? state.registryUsers.find((u) => u.id === o.userId)?.phone;
    const name = o.contactInfo?.name ?? state.registryUsers.find((u) => u.id === o.userId)?.name ?? "Buyer";
    if (phone?.trim()) {
      window.open(`tel:${phone.trim().replace(/\s/g, "")}`, "_self");
      dispatch({ type: "SET_ORDER_CURRENT_STEP", payload: { orderId: o.id, type: "Buy", step: 2 } });
      apiUpdateOrder(o.id, { currentStep: 2 }).catch(() => toast.error("Failed to save"));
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
    toast.success(`${value} reserved`, { description: "Escrow reserved. Moving to Step 4." });
    setOrderForReserve(null);
  };

  const handleReleasePayment = (tx: Transaction) => {
    dispatch({ type: "UPDATE_TRANSACTION", payload: { ...tx, status: "Completed" } });
    apiUpdateTransaction(tx.id, { status: "Completed" }).catch(() => toast.error("Failed to save transaction"));
    const ord = orders.find((o) => o.id === tx.orderId);
    if (ord) {
      const labels = ord.type === "Buy" ? [...BUY_FLOW_LABELS] : [...SELL_FLOW_LABELS];
      const flowSteps = labels.map((label) => ({ label, completed: true, active: false }));
      dispatch({
        type: "UPDATE_ORDER",
        payload: { ...ord, status: "Completed", flowSteps, currentStep: 6 },
      });
      apiUpdateOrder(ord.id, { status: "Completed", flowSteps, currentStep: 6 }).catch(() => toast.error("Failed to save order"));
    }
    setReleaseConfirmTx(null);
    toast.success("Payment released", { description: `${hidePriceAmounts() ? "—" : tx.finalAmount} sent. Order ${tx.orderId} completed.` });
  };

  const handleCompleteStep2To3 = () => {
    if (!order || type !== "buy" || (order.currentStep ?? 1) !== 2) return;
    const value = getBuyOrderPriceDisplay(order, state.minerals);
    dispatch({ type: "SET_ORDER_CURRENT_STEP", payload: { orderId: order.id, type: "Buy", step: 3 } });
    apiUpdateOrder(order.id, { currentStep: 3 }).catch(() => toast.error("Failed to save"));
    toast.success("Step 2 completed!", { description: `Reserve ${hidePriceAmounts() ? "—" : value} (Step 3) unlocked` });
  };

  const handleRetrySettlement = async (tx: Transaction) => {
    setRetryingSettlement(true);
    await new Promise((r) => setTimeout(r, 2000));
    dispatch({ type: "UPDATE_TRANSACTION", payload: { ...tx, status: "Pending" } });
    apiUpdateTransaction(tx.id, { status: "Pending" }).catch(() => toast.error("Failed to save"));
    toast.success(`TX-${tx.id} RETRIED! Now Pending`);
    setRetryingSettlement(false);
  };

  const handleRefreshPaymentSnapshot = async () => {
    if (!order) return;
    setPaymentSnapshotLoading(true);
    try {
      const raw = await fetchOrder(order.id);
      const storeOrder = apiOrderToStore(raw as ApiOrder);
      dispatch({ type: "UPDATE_ORDER", payload: storeOrder });
      toast.success("Payment snapshot refreshed");
    } catch {
      toast.error("Failed to refresh order — try again");
    } finally {
      setPaymentSnapshotLoading(false);
    }
  };

  const handleMarkLogisticsDelivered = async () => {
    if (!order || order.type !== "Sell") return;
    setMarkingLogisticsDelivered(true);
    const at = new Date().toISOString();
    try {
      await apiUpdateOrder(order.id, { logisticsDeliveredAt: at } as Record<string, unknown>);
      dispatch({
        type: "UPDATE_ORDER",
        payload: { ...order, logisticsDeliveredAt: at } as Order,
      });
      setLogisticsDeliveredLocal(true);
      toast.success("Marked as delivered");
    } catch {
      toast.error("Failed to mark delivered");
    } finally {
      setMarkingLogisticsDelivered(false);
    }
  };

  const setActiveStep6 = (step: number) => {
    if (order && type === "buy") {
      const stepClamped = Math.min(Math.max(step, 1), 6);
      dispatch({ type: "SET_ORDER_CURRENT_STEP", payload: { orderId: order.id, type: "Buy", step: stepClamped } });
      apiUpdateOrder(order.id, { currentStep: stepClamped }).catch(() => toast.error("Failed to save"));
    }
    if (order && type === "sell") {
      const stepClamped = Math.min(Math.max(step - 3, 1), 3);
      dispatch({ type: "SET_ORDER_CURRENT_STEP", payload: { orderId: order.id, type: "Sell", step: stepClamped } });
      apiUpdateOrder(order.id, { currentStep: stepClamped }).catch(() => toast.error("Failed to save"));
    }
  };

  if (!order) {
    return (
      <div style={{ maxWidth: "912px", margin: "0 auto", padding: "24px" }} className="min-h-full bg-[#f1f5f1] dark:bg-slate-950 space-y-6">
        <Breadcrumb className="mb-4">
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <button type="button" onClick={onBack} className="text-xs font-medium text-muted-foreground hover:text-emerald-600">
                  {originLabel ?? "Orders & Settlements"}
                </button>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbPage className="text-xs font-medium">Order {orderId}</BreadcrumbPage>
          </BreadcrumbList>
        </Breadcrumb>
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">
              {orderFetchPending ? "Loading order…" : "Order not found."}
            </p>
            {!orderFetchPending && (
              <Button variant="outline" className="mt-4" onClick={onBack}>
                {originLabel ?? "Back to Orders & Settlements"}
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: "912px", margin: "0 auto", padding: "24px" }} className="min-h-full bg-[#f1f5f1] dark:bg-slate-950 space-y-6">
      <Breadcrumb className="mb-2">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <button
                type="button"
                onClick={onBack}
                className="text-xs font-medium text-muted-foreground hover:text-emerald-600 flex items-center gap-1"
              >
                <ArrowLeft className="h-3 w-3" />
                {originLabel ?? "Orders & Settlements"}
              </button>
              </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbPage className="text-xs font-medium text-slate-900 dark:text-white">{order.orderId || order.id}</BreadcrumbPage>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">{order.orderId || order.id}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {getRegistryUserName(state.registryUsers, order.userId)} · {order.type} · {order.mineral}
          </p>
          <div className="flex flex-wrap gap-2 mt-2">
            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-300 dark:border-emerald-800">
              {order.type}
            </Badge>
            <Badge
              className="bg-emerald-100 text-emerald-700 border border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800"
            >
              {order.status}
            </Badge>
            {order.type === "Sell" && (order as { testingPipelineStatus?: string }).testingPipelineStatus && (
              <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[#dcfce7] text-[#16a34a] border border-[#bbf7d0]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#16a34a]" />
                Testing: {(order as { testingPipelineStatus: string }).testingPipelineStatus}
              </span>
            )}
            <span className="text-sm font-semibold text-slate-900 dark:text-white">
              {type === "sell" ? (sellHeaderAmount ?? "—") : orderTotalDueDisplay}
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          {onOpenFullOrderDetail && (
            <Button variant="outline" size="sm" onClick={onOpenFullOrderDetail} className="gap-2">
              <ExternalLink className="h-4 w-4" />
              Full order detail
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onBack} className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            {originLabel ?? "Back to Orders & Settlements"}
          </Button>
        </div>
      </div>

      <Card className="border-[#bbf7d0] bg-[#f8fff9] dark:bg-emerald-950/10 dark:border-emerald-900/40">
        <CardHeader className="py-3 px-4">
          <CardTitle className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">Overview</CardTitle>
        </CardHeader>
        <CardContent className="py-0 px-4 pb-4 text-sm space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex items-center gap-2 text-emerald-900/80 dark:text-emerald-200/80">
              <User className="h-4 w-4 shrink-0" />
              <span>{getRegistryUserName(state.registryUsers, order.userId)}</span>
            </div>
            {displayPhone && (
              <a href={`tel:${displayPhone.replace(/\s/g, "")}`} className="flex items-center gap-2 text-[#A855F7] hover:underline">
                <Phone className="h-4 w-4 shrink-0" />
                {displayPhone}
              </a>
            )}
            {displayEmail && (
              <a href={`mailto:${displayEmail}`} className="flex items-center gap-2 text-[#A855F7] hover:underline">
                <Mail className="h-4 w-4 shrink-0" />
                {displayEmail}
              </a>
            )}
            {order.facility?.name && (
              <div className="flex items-start gap-2 text-emerald-900/80 dark:text-emerald-200/80 sm:col-span-2">
                <MapPin className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{order.facility.name}{order.facility.address ? ` · ${order.facility.address}` : ""}</span>
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-4 pt-1 border-t border-emerald-200 dark:border-emerald-900/40">
            <span className="text-emerald-900/80 dark:text-emerald-200/80">
              Total due:{" "}
              <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                {type === "sell" ? sellOverviewTotalDue : orderTotalDueDisplay}
              </span>
            </span>
            <span className="text-emerald-900/80 dark:text-emerald-200/80">Created: {order.createdAt}</span>
          </div>
        </CardContent>
      </Card>

      {order.type === "Sell" ? (
        <div className="rounded-[14px] overflow-hidden border border-[#bbf7d0] bg-[#f0fdf4] p-4 sm:p-5">
        <TooltipProvider>
        <Tabs
          value={sellViewTab}
          onValueChange={(v) => setSellViewTab(v as "flow" | "payment" | "logistics")}
          className="w-full"
        >
          <div className="flex flex-wrap gap-2 mb-3">
            {onNavigateToPartnersThirdParty && (
              <button
                type="button"
                onClick={() => onNavigateToPartnersThirdParty(order.id)}
                style={{
                  background: "transparent",
                  border: "1px solid #d1d5db",
                  color: "#374151",
                  padding: "6px 14px",
                  borderRadius: "6px",
                  cursor: "pointer",
                  fontSize: "14px",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                Open Partners · 3rd party
              </button>
            )}
            {onNavigateToLogisticsThirdParty && (
              <button
                type="button"
                onClick={() => onNavigateToLogisticsThirdParty(order.id)}
                style={{
                  background: "transparent",
                  border: "1px solid #d1d5db",
                  color: "#374151",
                  padding: "6px 14px",
                  borderRadius: "6px",
                  cursor: "pointer",
                  fontSize: "13px",
                }}
              >
                Open Logistics · 3rd party
              </button>
            )}
          </div>
          <TabsList className="h-auto w-full flex-wrap p-1 bg-transparent border-0 rounded-lg gap-1.5 justify-start shadow-none">
            <TabsTrigger value="flow" className={SELL_MAIN_TAB_TRIGGER_CLASS}>
              Order flow
            </TabsTrigger>
            <TabsTrigger value="payment" className={SELL_MAIN_TAB_TRIGGER_CLASS}>
              Payment
            </TabsTrigger>
            <TabsTrigger value="logistics" className={SELL_MAIN_TAB_TRIGGER_CLASS}>
              Logistics
            </TabsTrigger>
          </TabsList>
          <TabsContent value="flow" className="mt-4 space-y-6 outline-none">
            <Stepper6 activeStep={globalStep} stepLabels={SELL_STEPPER_LABELS} />
            <Card className="border-0 shadow-none bg-transparent mb-0 overflow-visible">
              <CardHeader className="flex items-center justify-between p-4 border-b border-slate-100">
                <CardTitle className="font-semibold text-slate-900 text-sm flex items-center gap-2">
                  <Gem className="h-4 w-4 text-slate-700 shrink-0" />
                  Step {globalStep}/6 (Sell flow)
                </CardTitle>
                <CardDescription className="text-[11px] text-slate-500 mt-0.5">
                  Team contact → testing → payment → collection & logistics → completed. Use action buttons below.
                </CardDescription>
              </CardHeader>
              <CardContent className="px-6 py-5 text-[#111827]">
                <SellFlow6
                  order={order}
                  onStepComplete={() => {}}
                  onSellGlobalStepChange={setSellFlowStepHint}
                  dispatch={dispatch}
                  orderType="Sell"
                  onNavigateToCallHistory={onNavigateToCallHistory}
                  onNavigateToEnquiries={onNavigateToEnquiries}
                  onNavigateToPartnersThirdParty={onNavigateToPartnersThirdParty}
                  onOpenLogisticsEdit={onOpenLogisticsEdit}
                  onOpenPaymentTab={() => setSellViewTab("payment")}
                  onNavigateToFinancial={
                    onNavigateToFinancial
                      ? (sellOrderId) => onNavigateToFinancial(sellOrderId)
                      : undefined
                  }
                />
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="payment" className="mt-4 outline-none">
            <Card className="rounded-[14px] border border-[#bbf7d0] bg-[#f8fff9] shadow-[0_1px_4px_rgba(0,0,0,0.06)] overflow-hidden">
              <CardHeader className="border-b border-[#dcfce7]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-sm font-bold text-[#166534]">Payment record</CardTitle>
                    <CardDescription className="text-xs text-[#15803d]">Synced from Order flow, order record, and linked transaction.</CardDescription>
                  </div>
                  <button
                    type="button"
                    disabled={paymentSnapshotLoading}
                    style={{
                      ...SELL_TAB_BTN_STYLE,
                      ...(paymentSnapshotLoading ? { opacity: 0.5, cursor: "wait" } : {}),
                    }}
                    onClick={() => void handleRefreshPaymentSnapshot()}
                  >
                    {paymentSnapshotLoading ? "Refreshing…" : "Live payment snapshot"}
                  </button>
                </div>
              </CardHeader>
              <CardContent className="text-[13px] space-y-4 pt-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] p-3">
                    <p className="text-[10px] uppercase tracking-wider text-[#15803d] font-bold">Payment Type</p>
                    <p className="mt-1 font-semibold text-[#14532d]">
                      {sellPaymentTabModel.pt === "LC" ||
                      sellPaymentTabModel.pt === "BankTransfer" ||
                      sellPaymentTabModel.pt === "Bank Transfer"
                        ? sellPaymentTabModel.pt
                        : sellPaymentTabModel.hasData
                          ? sellPaymentTabModel.pt || "—"
                          : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] p-3">
                    <p className="text-[10px] uppercase tracking-wider text-[#15803d] font-bold">Amount</p>
                    <p className="mt-1 font-semibold text-[#14532d]">{sellPaymentTabModel.hasData ? sellPaymentTabModel.amtLabel : "—"}</p>
                  </div>
                  <div className="rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] p-3">
                    <p className="text-[10px] uppercase tracking-wider text-[#15803d] font-bold">Issued date</p>
                    <p className="mt-1 font-semibold text-[#14532d]">{sellPaymentTabModel.issuedLabel}</p>
                  </div>
                </div>
                <div className="rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] p-4 space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#65a30d]">Payment details</p>
                  {sellPaymentTabModel.ptKey === "LC" ? (
                    <>
                      <p>
                        <span className="text-[#4b5563]">LC Number:</span> {order.lcNumber ?? (sellPaymentTabModel.pd.lcNumber as string) ?? "—"}
                      </p>
                      <p>
                        <span className="text-[#4b5563]">Issuing Bank:</span> {order.issuingBank ?? (sellPaymentTabModel.pd.issuingBank as string) ?? "—"}
                      </p>
                      <p>
                        <span className="text-[#4b5563]">LC Amount:</span> {order.lcAmount ?? (sellPaymentTabModel.pd.lcAmount as number) ?? "—"}
                      </p>
                      <p>
                        <span className="text-[#4b5563]">LC Expiry:</span> {formatDateOnly(order.lcExpiry ?? (sellPaymentTabModel.pd.lcExpiry as string))}
                      </p>
                      <p>
                        <span className="text-[#4b5563]">Terms:</span> {order.lcTerms ?? (sellPaymentTabModel.pd.lcTerms as string) ?? "—"}
                      </p>
                    </>
                  ) : null}
                  {sellPaymentTabModel.ptKey === "BankTransfer" ? (
                    <>
                      <p>
                        <span className="text-[#4b5563]">Bank Name:</span> {order.transferBankName ?? (sellPaymentTabModel.pd.transferBankName as string) ?? "—"}
                      </p>
                      <p>
                        <span className="text-[#4b5563]">Account:</span>{" "}
                        {(order as Order & { transferAccountNumber?: string }).transferAccountNumber ??
                          (sellPaymentTabModel.pd.maskedAccount as string) ??
                          "—"}
                      </p>
                      <p>
                        <span className="text-[#4b5563]">SWIFT:</span> {order.swift ?? (sellPaymentTabModel.pd.swiftBic as string) ?? "—"}
                      </p>
                      <p>
                        <span className="text-[#4b5563]">Transfer Amount:</span> {order.transferAmount ?? (sellPaymentTabModel.pd.transferAmount as number) ?? "—"}
                      </p>
                      <p>
                        <span className="text-[#4b5563]">Transfer Date:</span> {order.transferDate ?? (sellPaymentTabModel.pd.transferDate as string) ?? "—"}
                      </p>
                    </>
                  ) : null}
                  <p>
                    <span className="text-[#4b5563]">Reference number:</span> {sellPaymentTabModel.ref}
                  </p>
                  <p>
                    <span className="text-[#4b5563]">Notes:</span> {order.paymentNotes?.trim() ? order.paymentNotes : "—"}
                  </p>
                  {!sellPaymentTabModel.hasData && <p className="text-[#6b7280]">No payment details captured yet.</p>}
                </div>
                <div className="border-t border-[#dcfce7] pt-4 mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#65a30d] mb-3">Resend notification</p>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="inline-block">
                        {(() => {
                          const disabled = !order.userId || resendPaymentLoading || !sellPaymentInitiated;
                          return (
                            <button
                              type="button"
                              disabled={disabled}
                              style={{
                                ...SELL_TAB_BTN_STYLE,
                                ...(disabled
                                  ? {
                                      opacity: 0.5,
                                      cursor: resendPaymentLoading ? ("wait" as const) : ("not-allowed" as const),
                                    }
                                  : {}),
                              }}
                              onClick={async () => {
                                if (!order.userId || !sellPaymentInitiated) return;
                                setResendPaymentLoading(true);
                                try {
                                  if (order.paymentType === "LC") {
                                    await sendNotificationToUser(order.userId, {
                                      channel: "app",
                                      title: "Letter of Credit Issued",
                                      body: `Your Letter of Credit ${order.lcNumber ?? ""} from ${order.issuingBank ?? ""} has been issued.`,
                                    });
                                  } else {
                                    await sendNotificationToUser(order.userId, {
                                      channel: "app",
                                      title: "Payment Transferred",
                                      body: `Your payment of $${order.transferAmount ?? ""} with reference ${order.transferRef ?? ""} has been sent.`,
                                    });
                                  }
                                  toast.success("Seller notified via app");
                                } catch {
                                  toast.error("Failed to send notification — please try again");
                                } finally {
                                  setResendPaymentLoading(false);
                                }
                              }}
                            >
                              {resendPaymentLoading ? "Sending..." : "Resend to seller via app"}
                            </button>
                          );
                        })()}
                      </span>
                    </TooltipTrigger>
                    {!sellPaymentInitiated ? <TooltipContent>Initiate payment first</TooltipContent> : null}
                  </Tooltip>
                  {!order.userId && <p className="mt-2 text-[12px] text-[#6b7280]">No user ID on this order</p>}
                  <div style={{ display: "flex", gap: "8px", marginTop: "16px" }}>
                    <button
                      type="button"
                      onClick={() => onBack()}
                      style={{
                        background: "transparent",
                        border: "1px solid #d1d5db",
                        color: "#374151",
                        padding: "6px 14px",
                        borderRadius: "6px",
                        cursor: "pointer",
                        fontSize: "13px",
                      }}
                    >
                      ← {originLabel ?? "Back to Orders & Settlements"}
                    </button>
                    {onNavigateToFinancial ? (
                      <button
                        type="button"
                        onClick={() => onNavigateToFinancial(order.id)}
                        style={{
                          background: "transparent",
                          border: "1px solid #d1d5db",
                          color: "#374151",
                          padding: "6px 14px",
                          borderRadius: "6px",
                          cursor: "pointer",
                          fontSize: "13px",
                        }}
                      >
                        View in Financial & Reporting →
                      </button>
                    ) : null}
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="logistics" className="mt-4 outline-none">
            <Card className="rounded-[14px] border border-[#bbf7d0] bg-[#f0fdf4] shadow-[0_1px_4px_rgba(0,0,0,0.06)] overflow-hidden">
              <CardHeader className="border-b border-[#dcfce7]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-sm font-bold text-[#166534]">3rd party logistics</CardTitle>
                    <CardDescription className="text-xs text-[#15803d]">Tracking saved in Logistics → 3rd Party Details.</CardDescription>
                  </div>
                  <button
                    type="button"
                    disabled={paymentSnapshotLoading}
                    style={{
                      ...SELL_TAB_BTN_STYLE,
                      ...(paymentSnapshotLoading ? { opacity: 0.5, cursor: "wait" } : {}),
                    }}
                    onClick={() => void handleRefreshPaymentSnapshot()}
                  >
                    {paymentSnapshotLoading ? "Refreshing…" : "Live logistics status"}
                  </button>
                </div>
              </CardHeader>
              <CardContent className="text-[13px] space-y-4 pt-4">
                {logisticsData.hasData ? (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] p-3">
                        <p className="text-[10px] uppercase tracking-wider text-[#15803d] font-bold">Tracking status</p>
                        <div className="mt-1">
                          <Badge
                            variant="secondary"
                            className={
                              logisticsData.status === "Delivered"
                                ? "border-emerald-200 bg-emerald-100 text-emerald-800"
                                : logisticsData.status === "In Transit"
                                  ? "border-sky-200 bg-sky-100 text-sky-800"
                                  : "border-slate-200 bg-slate-100 text-slate-700"
                            }
                          >
                            {logisticsData.status}
                          </Badge>
                        </div>
                      </div>
                      <div className="rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] p-3">
                        <p className="text-[10px] uppercase tracking-wider text-[#15803d] font-bold">Carrier</p>
                        <p className="mt-1 font-semibold text-[#14532d]">{logisticsData.carrier || "—"}</p>
                      </div>
                      <div className="rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] p-3">
                        <p className="text-[10px] uppercase tracking-wider text-[#15803d] font-bold">Tracking Number</p>
                        <p className="mt-1 font-semibold text-[#14532d]">{logisticsData.tracking || "—"}</p>
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] p-4 space-y-2">
                      <p>
                        <span className="text-[#4b5563]">Estimated delivery:</span>{" "}
                        {logisticsData.estimatedDelivery !== "—" ? safeFormatDate(logisticsData.estimatedDelivery) : "—"}
                      </p>
                      <p>
                        <span className="text-[#4b5563]">Tracking URL:</span>{" "}
                        {logisticsData.trackingUrl ? (
                          <a
                            href={logisticsData.trackingUrl}
                            className="text-[#15803d] underline font-semibold break-all"
                            target="_blank"
                            rel="noreferrer"
                          >
                            {logisticsData.trackingUrl}
                          </a>
                        ) : (
                          "—"
                        )}
                      </p>
                      <p>
                        <span className="text-[#4b5563]">Notes:</span> {logisticsData.notes || "—"}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-full border-emerald-700 text-emerald-800 hover:bg-emerald-50"
                      disabled={!sellLogisticsInTransit || logisticsDeliveredEffective || markingLogisticsDelivered}
                      onClick={() => void handleMarkLogisticsDelivered()}
                    >
                      {markingLogisticsDelivered ? "Saving…" : "Mark as Delivered"}
                    </Button>
                  </>
                ) : (
                  <p className="text-[#15803d]">No logistics saved yet.</p>
                )}
                {onOpenLogisticsEdit && (
                  <button
                    type="button"
                    style={{ ...SELL_TAB_BTN_STYLE, marginTop: "8px" }}
                    onClick={() => {
                      onOpenLogisticsEdit?.(order.orderId ?? order.id);
                    }}
                  >
                    Edit in Logistics
                  </button>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
        </TooltipProvider>
        </div>
      ) : (
        <>
          <Stepper6 activeStep={globalStep} onStepChange={(s) => setActiveStep6(s)} />
          {relatedTx && onOpenFinancialFlow && (
            <div className="flex items-center gap-2 -mt-2">
              <Button
                variant="outline"
                size="sm"
                className="text-white border border-emerald-700 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800"
                onClick={() => onOpenFinancialFlow(relatedTx.id, (FLOW_STEPS[Math.min(globalStep, 6) - 1]?.id ?? "send-qr") as FinancialFlowStep)}
              >
                <ExternalLink className="h-4 w-4 mr-1.5" />
                Open in Financial flow (Send QR → … → Release)
              </Button>
            </div>
          )}
          <Card className="border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
            <CardHeader className="pb-3 pt-5 px-6 border-b border-slate-100 dark:border-slate-800">
              <CardTitle className="text-base font-semibold flex items-center gap-2 text-black dark:text-white">
                <Gem className="h-4 w-4 text-[#A855F7] shrink-0" />
                {order.type === "Buy" ? `Step ${currentStep}/6` : `Step ${currentStep + 3}/6 (Sell flow)`}
              </CardTitle>
              <CardDescription className="text-xs text-black dark:text-slate-300 mt-0.5">
                {order.type === "Buy" && currentStep === 1 && "Send QR to buyer for payment."}
                {order.type === "Buy" && currentStep === 2 && "Call buyer to confirm and prepare for reserve."}
                {order.type === "Buy" && currentStep === 3 && "Reserve escrow amount."}
                {order.type === "Buy" && currentStep === 4 && "Assign testing lab for sample verification."}
                {order.type === "Buy" && currentStep === 5 && "Issue LC (Letter of Credit)."}
                {order.type === "Buy" && currentStep === 6 && "Release payment and complete order."}
              </CardDescription>
            </CardHeader>
            <CardContent className="px-6 py-5 text-black dark:text-slate-100">
              {order.type === "Buy" && currentStep <= 3 ? (
                <BuyFlow6
                  order={order}
                  onStepComplete={(s) => setActiveStep6(s + 1)}
                  onCallBuyer={handleCallBuyer}
                  onReserveEscrow={(o) => setOrderForReserve(o)}
                  dispatch={dispatch}
                />
              ) : (
                <SellFlow6
                  order={order}
                  onStepComplete={(s) => order.type === "Buy" && setActiveStep6(s)}
                  dispatch={dispatch}
                  orderType={order.type === "Buy" ? "Buy" : "Sell"}
                  onNavigateToCallHistory={onNavigateToCallHistory}
                  onNavigateToEnquiries={onNavigateToEnquiries}
                  onNavigateToPartnersThirdParty={onNavigateToPartnersThirdParty}
                  onOpenLogisticsEdit={onOpenLogisticsEdit}
                  onNavigateToFinancial={
                    type === "sell" && settlementTx && onOpenFinancialFlow
                      ? () => onOpenFinancialFlow(settlementTx.id, sellSettlement.isReleased ? "release" : "lc-issued")
                      : undefined
                  }
                />
              )}
            </CardContent>
          </Card>
        </>
      )}

      {order.type === "Buy" && currentStep === 2 && (
        <Button
          onClick={handleCompleteStep2To3}
          className="w-full h-14 text-base bg-emerald-600 hover:bg-emerald-700 text-white"
        >
          2. Call buyer
        </Button>
      )}

      {settlementTx && settlementTx.status === "Failed" && (
        <Card className="border-2 border-red-200 dark:border-red-800 bg-red-50/50 dark:bg-red-950/20">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-3">
              <span className="w-3 h-3 bg-red-500 rounded-full animate-pulse" />
              <CardTitle className="text-base font-bold text-red-800 dark:text-red-300">
                {settlementTx.id} Failed
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="text-sm space-y-1">
              <p><strong>Order total due:</strong> {hidePriceAmounts() ? "—" : orderTotalDueDisplay}</p>
              <p><strong>Transaction record amount:</strong> {hidePriceAmounts() ? "—" : settlementTx.finalAmount}</p>
              <p><strong>Method:</strong> {settlementTx.method ?? "—"}</p>
              <p><strong>Date:</strong> {settlementTx.date ?? "—"}</p>
            </div>
            <Button
              onClick={() => handleRetrySettlement(settlementTx)}
              disabled={retryingSettlement}
              className="w-full h-14 bg-orange-500 hover:bg-orange-600 text-white"
            >
              {retryingSettlement ? (
                <>
                  <span className="inline-block w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                  Retrying...
                </>
              ) : (
                "Retry Settlement"
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {(type === "sell" || settlementTx) && settlementTx?.status !== "Failed" && (
        <Card className="border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
          <CardHeader className="pb-3 pt-5 px-6 border-b border-slate-100 dark:border-slate-800">
            <CardTitle className="text-base font-semibold flex items-center gap-2 text-slate-900 dark:text-white">
              <CreditCard className="h-4 w-4 text-[#A855F7] shrink-0" />
              Settlement
            </CardTitle>
            <CardDescription className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {type === "sell"
                ? "Settlement status follows the sell flow payment and collection steps."
                : "Transaction linked to this order. Release when payment is confirmed."}
            </CardDescription>
          </CardHeader>
          <CardContent className="px-6 py-5 space-y-4">
            <div className="rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-900/20 p-3 text-sm">
              {type === "sell" ? (
                <>
                  <p className="text-xs text-muted-foreground">Settlement amount for this sell order.</p>
                  <strong>
                    Settlement amount:{" "}
                    {formatSellPaymentDisplay(order, { relatedTx: settlementTx ?? sellPaymentTx ?? relatedTx })}
                  </strong>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">Order total due (Price Confirmed breakdown)</p>
              )}
              {!hidePriceAmounts() && type !== "sell" && (
                <p className="mt-1 font-bold text-emerald-700 dark:text-emerald-300">
                  {orderTotalDueDisplay}
                  {order.currency ? ` ${order.currency}` : ""}
                </p>
              )}
              {type !== "sell" && (
                <p className="text-xs text-muted-foreground mt-1">Updates when you save breakdown in Buy/Sell Management → Order progress → Price Confirmed.</p>
              )}
            </div>
            <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-sm font-medium text-slate-600 dark:text-slate-400">{settlementTx?.id ?? "No transaction yet"}</span>
                <Badge
                  variant="secondary"
                  className={`text-xs font-semibold ${
                    type === "sell"
                      ? sellSettlement.badgeClassName
                      : settlementTx?.status === "Pending"
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300"
                        : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300"
                  }`}
                >
                  {type === "sell" ? sellSettlement.badgeLabel : settlementTx?.status ?? "Pending"}
                </Badge>
              </div>
              {type === "sell" && sellSettlement.isReleased && sellSettlement.releasedAt ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Released on: {safeFormatDate(sellSettlement.releasedAt)}
                </p>
              ) : null}
              {!hidePriceAmounts() && settlementTx && (
                <>
                  <p className="text-xs text-muted-foreground">{type === "sell" ? "Linked transaction amount" : "Transaction record amount"}</p>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-slate-900 dark:text-white">{settlementTx.finalAmount}</span>
                    {settlementTx.currency && (
                      <span className="text-sm text-slate-500 dark:text-slate-400">{settlementTx.currency}</span>
                    )}
                  </div>
                </>
              )}
              {type !== "sell" ? (
                <p className="text-[11px] text-muted-foreground">
                  Recorded on payment / settlement; edit in Financial flow if it must match order total.
                </p>
              ) : null}
              {settlementTx && (settlementTx.method || settlementTx.date) && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {[
                    settlementTx.method,
                    type === "sell" && settlementTx.date
                      ? safeFormatDate(settlementTx.date)
                      : settlementTx.date,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </div>
            {settlementTx?.status === "Pending" && (
              <Button
                className="w-full h-11 bg-[#A855F7] hover:bg-purple-600 font-semibold rounded-lg"
                onClick={() => setReleaseConfirmTx(settlementTx)}
              >
                Release Payment
              </Button>
            )}
          </CardContent>
        </Card>
      )}
      {type === "sell" && order && (() => {
        const o = { ...order } as any;
        const td = testingDetail as any;
        const currency = getFinancialCurrency(o.currency);
        const isCancelled = o.status === "Cancelled";
        const payment = isCancelled
          ? null
          : toPositiveAmount(
              resolveSellPaymentAmount(o, undefined, settlementTx ?? sellPaymentTx ?? relatedTx) ??
                o.lcAmount ??
                o.paymentAmount ??
                o.transferAmount,
            );
        const testingFee = isCancelled ? null : toPositiveAmount(td?.testingAmount ?? o.testingFee);
        const transport = isCancelled ? null : toPositiveAmount(o.transportCost);
        const insurance = isCancelled ? null : toPositiveAmount(o.insuranceAmount);
        const platform = isCancelled ? null : toPositiveAmount(o.platformFee);
        const values = [payment, testingFee, transport, insurance, platform].filter((v): v is number => v != null);
        const total = values.reduce((a, b) => a + b, 0);
        const hasTotal = values.length >= 2;

        return (
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-4 mt-4">
            <h3 className="font-semibold text-sm mb-3 text-slate-900 dark:text-slate-100">
              Financial Summary
            </h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  Payment ({o.paymentType ?? o.lcType ?? "LC/Bank Transfer"})
                </span>
                <span className="font-medium">
                  {formatFinancialAmount(payment, currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Testing fee</span>
                <span>{formatFinancialAmount(testingFee, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Transport cost</span>
                <span>{formatFinancialAmount(transport, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Insurance</span>
                <span>{formatFinancialAmount(insurance, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Platform fee</span>
                <span>{formatFinancialAmount(platform, currency)}</span>
              </div>
              {hasTotal && (
                <div className="border-t border-slate-200 pt-2 flex justify-between font-semibold">
                  <span>Total costs</span>
                  <span>
                    {total} {currency}
                  </span>
                </div>
              )}
              {isCancelled && (
                <p className="text-xs text-red-500 mt-1">Order cancelled — amounts voided</p>
              )}
            </div>
          </div>
        );
      })()}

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

      <AlertDialog open={!!releaseConfirmTx} onOpenChange={(open) => { if (!open) setReleaseConfirmTx(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Release payment?</AlertDialogTitle>
            <AlertDialogDescription>
              {releaseConfirmTx && (
                <>
                  Release {hidePriceAmounts() ? "—" : releaseConfirmTx.finalAmount} to seller for order {releaseConfirmTx.orderId}? This will complete the settlement.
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
    </div>
  );
}
