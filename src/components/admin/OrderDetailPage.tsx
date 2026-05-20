import { useState, useEffect, useMemo, useRef } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "../ui/breadcrumb";
import {
  Gem,
  History,
  MessageSquare,
  FileText,
  Send,
  CreditCard,
  MapPin,
  RefreshCw,
  Ban,
  Plus,
  Link2,
  Users,
  HelpCircle,
  Truck,
  ExternalLink,
  Globe,
  ListOrdered,
  Phone,
  Mail,
  DollarSign,
  CheckCircle,
  AlertCircle,
  FlaskConical,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Upload,
} from "lucide-react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../ui/card";
import { Label } from "../ui/label";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { useDashboardStore, apiOrderToStore, apiTransactionToStore, getRegistryUserName, getLogisticsDetailsForOrder, getOrderIsInternational, normalizePhone, getCallHistoryForPhone, type AppActivity } from "../../store/dashboardStore";
import type { Order, OrderFlowStepData, OrderDeliveryLocation, SentToUser, CallHistoryEntry, LogisticsDetails } from "../../store/dashboardStore";
import { createAuditEntry as apiCreateAuditLog, createCallHistory, createTransaction as apiCreateTransaction, updateOrder as apiUpdateOrder, updateTransaction as apiUpdateTransaction, fetchScheduledCalls, fetchShipments, sendNotificationToUser } from "../../lib/dashboardApi";
import type { ApiScheduledCall, ApiShipment } from "../../lib/dashboardApi";
import { resolveBuyLogisticsFromShipments } from "../../lib/buyShipmentLogistics";
import { uploadFile, presignUpload } from "../../lib/api";
import { toast } from "sonner";
import { deliverUserMessage, describeDeliveryResult } from "../../lib/userChannelDelivery";
import { UserEmailLink } from "../common/UserEmailLink";
import {
  BUY_PRICE_SYNC_FROM_CATALOG,
  buyOrderUsesCatalogLine,
  computeBuyPriceTotals,
  formatOrderMoney,
  getBuyOrderCatalogPricing,
  getBuyOrderPriceDisplay,
  parseMoneyInputToNumber,
  resolveOrderTotalDueDisplay,
  resolveOrderTotalDueNumeric,
  resolveOrderTotalDueWithLiveBreakdown,
  resolvePlatformFeeAmount,
} from "../../lib/buyOrderCatalogPrice";
import { hidePriceAmounts } from "../../lib/pricingFlags";

type StepDialogType = "priceConfirmed" | "paymentInitiated" | "orderCompleted" | null;

const SENT_TYPES: SentToUser["type"][] = ["transport_link", "qr_or_bank", "sample_pickup_link", "lc_credit", "testing_certificate", "lab_report"];
const SENT_TYPE_LABELS: Record<SentToUser["type"], string> = {
  transport_link: "Logistics / transport link",
  qr_or_bank: "Bank details / QR or code",
  sample_pickup_link: "Sample pickup link",
  lc_credit: "LC / credit",
  testing_certificate: "Testing certificate",
  lab_report: "Lab report",
};

/** Channel options for "sent to user" — shown in dashboard and app. */
const SENT_CHANNELS = ["App", "Email", "SMS"] as const;

const ORDER_STATUSES = [
  "Order Submitted",
  "Awaiting Team Contact",
  "Sample Test Required",
  "Price Confirmed",
  "Payment Initiated",
  "Completed",
  "Cancelled",
] as const;

/** Buy orders: no "Sample Test Required" — sample/test docs come from seller or others; buyer flow skips that step */
const BUY_ORDER_STATUSES = [
  "Order Submitted",
  "Awaiting Team Contact",
  "Price Confirmed",
  "Payment Initiated",
  "Payment Received",
  "Logistics Confirmed",
  "Tracking Sent",
  "Completed",
  "Cancelled",
] as const;

/** Flow step labels by order type. Buy has no "Sample Test Required". */
const BUY_FLOW_STEP_LABELS = [
  "Order Submitted",
  "Awaiting Team Contact",
  "Price Confirmed",
  "Payment Initiated",
  "Payment Received",
  "Logistics Confirmed",
  "Tracking Sent",
  "Order Completed",
] as const;
const SELL_FLOW_STEP_LABELS = ["Order Submitted", "Awaiting Team Contact", "Sample Test Required", "Price Confirmed", "Payment Initiated", "Order Completed"] as const;

type FlowStep = { label: string; completed: boolean; active: boolean };

function isTrackingLinkSent(order: Order): boolean {
  return (
    Boolean(String((order as { trackingSentAt?: string }).trackingSentAt ?? "").trim()) ||
    (order.sentToUser ?? []).some((entry) => entry.type === "transport_link")
  );
}

/** Derive pipeline steps from order status. Final step marks all steps completed (not "current"). */
function buildFlowStepsFromStatus(stepLabels: readonly string[], status: string): FlowStep[] {
  if (status === "Cancelled") {
    return stepLabels.map((label) => ({ label, completed: false, active: false }));
  }
  if (status === "Completed" || status === "Order Completed") {
    return stepLabels.map((label) => ({ label, completed: true, active: false }));
  }
  const statusToStep =
    status === "Submitted" ? "Order Submitted" : status;
  const activeIndex = stepLabels.indexOf(statusToStep);
  return stepLabels.map((label, i) => ({
    label,
    completed: activeIndex >= 0 && i < activeIndex,
    active: activeIndex >= 0 && i === activeIndex,
  }));
}

function getFlowStepsForDisplay(order: Order, orderType: OrderDetailType): FlowStep[] {
  const stepLabels = orderType === "buy" ? [...BUY_FLOW_STEP_LABELS] : [...SELL_FLOW_STEP_LABELS];
  const status = order.status;
  if (status === "Completed" || status === "Order Completed") {
    return buildFlowStepsFromStatus(stepLabels, status);
  }
  if (orderType === "buy" && isTrackingLinkSent(order)) {
    const trackingIdx = stepLabels.indexOf("Tracking Sent");
    const completedIdx = stepLabels.indexOf("Order Completed");
    if (trackingIdx >= 0) {
      return stepLabels.map((label, i) => ({
        label,
        completed: i <= trackingIdx,
        active: i === completedIdx,
      }));
    }
  }
  return buildFlowStepsFromStatus(stepLabels, status);
}

function getOrderStatusColor(status: string) {
  if (status === "Completed" || status === "Order Completed" || status === "Settled")
    return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400";
  if (status === "Cancelled")
    return "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400";
  return "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400";
}

function hasValidDateValue(value: unknown): boolean {
  const text = String(value ?? "").trim();
  if (!text) return false;
  const parsed = Date.parse(text);
  return Number.isFinite(parsed);
}

function safeFormatDate(val: unknown): string {
  if (val === null || val === undefined) return "—";
  const s = String(val).trim();
  if (!s) return "—";
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
}

function orderSummaryFieldPresent(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") return value.trim() !== "";
  return true;
}

export type OrderDetailType = "sell" | "buy";

export interface OrderDetailPageProps {
  orderId: string;
  type: OrderDetailType;
  initialDetailTab?: "detail" | "progress" | "transaction" | "activity" | "logistics";
  onBack: () => void;
  onNavigateToUser?: (userId: string) => void;
  /** Navigate to Orders & Settlements. If openTab is "testing", the order sheet opens with Testing & Docs tab. */
  onNavigateToOrders?: (transactionId?: string, openTab?: string) => void;
  onNavigateToEnquiries?: (userId?: string, orderId?: string) => void;
  onNavigateToLogistics?: (orderId?: string) => void;
  onNavigateToAuditLog?: () => void;
  /** Open Call history filtered to this order (and optional phone). If omitted, "Log call" uses the inline dialog. */
  onNavigateToCallHistory?: (args: { orderId: string }) => void;
}

export function OrderDetailPage({
  orderId,
  type,
  initialDetailTab,
  onBack,
  onNavigateToUser,
  onNavigateToOrders,
  onNavigateToEnquiries,
  onNavigateToLogistics,
  onNavigateToAuditLog,
  onNavigateToCallHistory,
}: OrderDetailPageProps) {
  const { state, dispatch } = useDashboardStore();
  const [orderForStatus, setOrderForStatus] = useState<Order | null>(null);
  const [orderForCancel, setOrderForCancel] = useState<Order | null>(null);
  const [newStatus, setNewStatus] = useState<string>("");
  const [statusUpdateNote, setStatusUpdateNote] = useState("");
  const [statusUpdateConversation, setStatusUpdateConversation] = useState("");
  const [addCommOpen, setAddCommOpen] = useState(false);
  const [commEvent, setCommEvent] = useState("");
  const [activeDetailTab, setActiveDetailTab] = useState<string>(initialDetailTab ?? "detail");
  const [commNote, setCommNote] = useState("");
  const [commAdmin, setCommAdmin] = useState("Admin");
  const [commContactMethod, setCommContactMethod] = useState<"Email" | "Mobile" | "">("");
  const [addSentOpen, setAddSentOpen] = useState(false);
  const [sentType, setSentType] = useState<SentToUser["type"]>("transport_link");
  const [sentLabel, setSentLabel] = useState("");
  const [sentChannel, setSentChannel] = useState("App");
  const [sentDetail, setSentDetail] = useState("");
  const [addTestingOpen, setAddTestingOpen] = useState(false);
  const [newTestingLabel, setNewTestingLabel] = useState("");
  const [stepDialog, setStepDialog] = useState<StepDialogType>(null);
  const [priceConfirmedFinalAmount, setPriceConfirmedFinalAmount] = useState("");
  const [priceConfirmedNote, setPriceConfirmedNote] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [paymentLinkChannel, setPaymentLinkChannel] = useState("Notification");
  const [paymentLinkContent, setPaymentLinkContent] = useState("");
  const [bankAccountName, setBankAccountName] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankIfscOrSwift, setBankIfscOrSwift] = useState("");
  const [bankBranchName, setBankBranchName] = useState("");
  const [bankReferenceNote, setBankReferenceNote] = useState("");
  const [wireBankName, setWireBankName] = useState("");
  const [wireSwiftBic, setWireSwiftBic] = useState("");
  const [wireIbanOrAccount, setWireIbanOrAccount] = useState("");
  const [wireRoutingNumber, setWireRoutingNumber] = useState("");
  const [wireBeneficiaryName, setWireBeneficiaryName] = useState("");
  const [wireReference, setWireReference] = useState("");
  const [cashInstructions, setCashInstructions] = useState("");
  const [chequePayableTo, setChequePayableTo] = useState("");
  const [chequeMailingAddress, setChequeMailingAddress] = useState("");
  const [chequeInstructions, setChequeInstructions] = useState("");
  const [otherInstructions, setOtherInstructions] = useState("");
  const [trackingSendChannel, setTrackingSendChannel] = useState("App");
  const [paidAmount, setPaidAmount] = useState("");
  const [paidCurrency, setPaidCurrency] = useState("USD");
  const [payerReference, setPayerReference] = useState("");
  const [confirmationNote, setConfirmationNote] = useState("");
  const [confirmedByAdmin, setConfirmedByAdmin] = useState("");
  const [confirmedAt, setConfirmedAt] = useState<string | null>(null);
  const [isEditingPaymentReceived, setIsEditingPaymentReceived] = useState(true);
  const [savingPaymentReceived, setSavingPaymentReceived] = useState(false);
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentNote, setPaymentNote] = useState("");
  const [orderCompletedNote, setOrderCompletedNote] = useState("");
  const [scheduledCallForOrder, setScheduledCallForOrder] = useState<ApiScheduledCall | null>(null);
  /** Same source as LogisticsManagement when global store has no `shipments` yet. */
  const [buyShipmentsFromApi, setBuyShipmentsFromApi] = useState<ApiShipment[]>([]);
  // Price breakdown (Price Confirmed card) – synced from order.orderSummary, saved to orderSummary
  const [priceSubtotal, setPriceSubtotal] = useState("");
  const [priceTax, setPriceTax] = useState("");
  const [priceShippingCost, setPriceShippingCost] = useState("");
  const [priceInsurance, setPriceInsurance] = useState("");
  const [pricePlatformFee, setPricePlatformFee] = useState("");
  const [pricePlatformFeePercent, setPricePlatformFeePercent] = useState("");
  const [priceTotal, setPriceTotal] = useState("");
  const [priceCurrency, setPriceCurrency] = useState("USD");
  const [priceBreakdownSaving, setPriceBreakdownSaving] = useState(false);
  const [priceShippingCostAutoFilled, setPriceShippingCostAutoFilled] = useState(false);
  const [priceShippingCostTouched, setPriceShippingCostTouched] = useState(false);
  const [breakdownSaved, setBreakdownSaved] = useState(false);
  const [isPriceBreakdownSaved, setIsPriceBreakdownSaved] = useState(false);
  const [hasPriceBreakdownSavedOnce, setHasPriceBreakdownSavedOnce] = useState(false);
  const [showTransportChangedWarning, setShowTransportChangedWarning] = useState(false);
  const [isShippingManuallyEdited, setIsShippingManuallyEdited] = useState(false);
  // Record payment (from QR) – create transaction linked to this order
  const [recordPaymentOpen, setRecordPaymentOpen] = useState(false);
  const [recordPaymentAmount, setRecordPaymentAmount] = useState("");
  const [recordPaymentCurrency, setRecordPaymentCurrency] = useState("USD");
  const [recordPaymentMethod, setRecordPaymentMethod] = useState("Bank Transfer");
  const [recordPaymentNote, setRecordPaymentNote] = useState("");
  const [recordPaymentSaving, setRecordPaymentSaving] = useState(false);
  const [paymentReceiptUploading, setPaymentReceiptUploading] = useState(false);
  const [paymentReceiptViewing, setPaymentReceiptViewing] = useState(false);
  const [sendingLogisticsChannel, setSendingLogisticsChannel] = useState<"app" | "email" | null>(null);
  const [trackingSent, setTrackingSent] = useState(false);
  const [trackingSentAt, setTrackingSentAt] = useState<string | null>(null);
  const [sendingTracking, setSendingTracking] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAdvancingStep, setIsAdvancingStep] = useState(false);
  const [paymentReceived, setPaymentReceived] = useState(false);
  const [paymentReceivedAt, setPaymentReceivedAt] = useState<string | null>(null);
  const [isContactHistoryExpanded, setIsContactHistoryExpanded] = useState(false);
  const [expandedTxSections, setExpandedTxSections] = useState({
    flowChecklist: true,
    orderReference: false,
    priceBreakdown: false,
    paymentInitiated: false,
    paymentReceived: false,
    settlementDocs: false,
  });
  const previousPaymentMethodRef = useRef("");
  const priceFormDirtyRef = useRef(false);
  const lastPriceHydrateKeyRef = useRef("");

  useEffect(() => {
    setActiveDetailTab(initialDetailTab ?? "detail");
  }, [orderId, initialDetailTab]);

  useEffect(() => {
    priceFormDirtyRef.current = false;
    lastPriceHydrateKeyRef.current = "";
  }, [orderId]);

  const orders = type === "sell" ? state.sellOrders : state.buyOrders;
  const order = orders.find((o) => o.id === orderId) ?? null;

  const relatedTx = order
    ? state.transactions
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
    : null;

  useEffect(() => {
    if (type !== "buy") {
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
  }, [type, order?.id]);

  const storeShipments = (state as unknown as { shipments?: ApiShipment[] }).shipments;
  const shipmentsListForBuy = storeShipments ?? buyShipmentsFromApi;

  const buyLogisticsBundle = useMemo(() => {
    if (type !== "buy" || !order) {
      return { shipment: null as ApiShipment | null, logistics: null as LogisticsDetails | null };
    }
    const storeL = getLogisticsDetailsForOrder(state, order.id);
    const embedded = (order as Order & { logisticsDetails?: LogisticsDetails }).logisticsDetails;
    return resolveBuyLogisticsFromShipments(shipmentsListForBuy, order, storeL, embedded);
  }, [type, order, shipmentsListForBuy, state.logisticsDetails]);

  const buyShipmentMatch = type === "buy" ? buyLogisticsBundle.shipment : null;

  const buyCatalogPricing = useMemo(() => {
    if (!order || order.type !== "Buy") return null;
    return getBuyOrderCatalogPricing(state.minerals, order);
  }, [order, state.minerals]);

  const buyPriceSyncActive = Boolean(
    order && type === "buy" && buyOrderUsesCatalogLine(order, state.minerals)
  );

  const priceBreakdownMath = useMemo(() => {
    if (!order) return null;
    const cur = priceCurrency.trim() || order.currency || "USD";
    const lineSub =
      buyPriceSyncActive && buyCatalogPricing?.lineSubtotal != null
        ? buyCatalogPricing.lineSubtotal
        : parseMoneyInputToNumber(priceSubtotal);
    const { tax, shipping, platform, total, shippingError } = computeBuyPriceTotals({
      lineSubtotal: lineSub,
      taxRaw: priceTax,
      shippingRaw: priceShippingCost,
      platformFeeRaw: pricePlatformFee,
      platformFeePercentRaw: pricePlatformFeePercent,
    });
    const insuranceParsed = parseMoneyInputToNumber(priceInsurance);
    const insurance = insuranceParsed ?? 0;
    const insuranceError = priceInsurance.trim() !== "" && insuranceParsed === null;
    const totalWithInsurance = Math.round((total + insurance) * 100) / 100;
    return {
      lineSub,
      tax,
      shipping,
      insurance,
      platform,
      total: totalWithInsurance,
      shippingError: shippingError || insuranceError,
      insuranceError,
      totalFormatted: formatOrderMoney(totalWithInsurance, cur),
      lineFormatted: lineSub != null ? formatOrderMoney(lineSub, cur) : "",
      cur,
    };
  }, [
    order,
    buyPriceSyncActive,
    buyCatalogPricing,
    priceSubtotal,
    priceTax,
    priceShippingCost,
    priceInsurance,
    pricePlatformFee,
    pricePlatformFeePercent,
    priceCurrency,
  ]);

  const markPriceBreakdownDirty = () => {
    priceFormDirtyRef.current = true;
    if (isPriceBreakdownSaved) setIsPriceBreakdownSaved(false);
  };

  const validatePriceBreakdownRequired = (withToast: boolean) => {
    const checks: Array<{ label: string; value: string; allowZero?: boolean }> = [
      { label: "Subtotal", value: priceSubtotal, allowZero: true },
      { label: "Currency", value: priceCurrency, allowZero: false },
      { label: "Secure Transport", value: priceShippingCost, allowZero: true },
      { label: "Insurance", value: priceInsurance, allowZero: true },
      { label: "Tax", value: priceTax, allowZero: true },
      { label: "Platform fee $", value: pricePlatformFee, allowZero: true },
      { label: "Platform fee %", value: pricePlatformFeePercent, allowZero: true },
    ];
    for (const check of checks) {
      const v = String(check.value ?? "").trim();
      if (!v) {
        if (withToast) {
          if (check.label === "Insurance") {
            toast.error("Please enter an Insurance amount. Enter 0 if not applicable.");
          } else {
            toast.error(`${check.label} is required.`);
          }
        }
        return false;
      }
      if (check.label === "Currency") continue;
      const parsed = parseMoneyInputToNumber(v);
      if (parsed === null || (!check.allowZero && parsed <= 0)) {
        if (withToast) {
          if (check.label === "Insurance") {
            toast.error("Please enter an Insurance amount. Enter 0 if not applicable.");
          } else {
            toast.error(`Invalid ${check.label.toLowerCase()} value.`);
          }
        }
        return false;
      }
    }
    return true;
  };

  useEffect(() => {
    if (!order?.id) {
      setScheduledCallForOrder(null);
      return;
    }
    fetchScheduledCalls({ orderId: order.id })
      .then((list) => setScheduledCallForOrder(list[0] ?? null))
      .catch(() => setScheduledCallForOrder(null));
  }, [order?.id]);

  useEffect(() => {
    setIsContactHistoryExpanded(false);
  }, [order?.id]);

  // Sync price breakdown inputs from order (initial load / after save). Skip while admin is typing.
  useEffect(() => {
    if (!order) return;
    const sum = order.orderSummary;
    const cur = order.currency || "USD";
    const est = order.aiEstimatedAmount || "";
    const savedAt = String((order as any)?.priceBreakdown?.savedAt ?? (sum as any)?.savedAt ?? "").trim();
    const hydrateKey = `${order.id}:${savedAt}`;
    if (priceFormDirtyRef.current && lastPriceHydrateKeyRef.current.startsWith(`${order.id}:`)) {
      return;
    }
    lastPriceHydrateKeyRef.current = hydrateKey;
    priceFormDirtyRef.current = false;
    const catalog = getBuyOrderCatalogPricing(state.minerals, order);
    const useCatalogLine =
      BUY_PRICE_SYNC_FROM_CATALOG && order.type === "Buy" && catalog.lineSubtotal != null;
    const pb = (order as any)?.priceBreakdown ?? {};
    const isBuyFlow = type === "buy";
    const mergeBuyPrice = (pbVal: unknown, summaryVal: unknown): string => {
      const v = pbVal ?? summaryVal;
      if (v === null || v === undefined) return "";
      return String(v);
    };
    setPriceCurrency(sum?.currency ?? cur);
    if (useCatalogLine) {
      setPriceSubtotal(formatOrderMoney(catalog.lineSubtotal!, cur));
    } else if (isBuyFlow) {
      const subMerged = mergeBuyPrice(pb.subtotal, sum?.subtotal);
      setPriceSubtotal(subMerged || String(sum?.subtotal ?? est ?? ""));
    } else {
      setPriceSubtotal(sum?.subtotal ?? est);
    }
    if (isBuyFlow) {
      setPriceTax(mergeBuyPrice(pb.tax, sum?.tax));
      setPriceShippingCost(mergeBuyPrice(pb.transportCost, sum?.shippingCost));
      setPriceInsurance(mergeBuyPrice(pb.insurance, (sum as { insurance?: unknown } | undefined)?.insurance));
      setPricePlatformFee(mergeBuyPrice(pb.platformFee, sum?.platformFee));
      const pctMerged = pb.platformFeePercent ?? sum?.platformFeePercent;
      setPricePlatformFeePercent(pctMerged != null && pctMerged !== "" ? String(pctMerged) : "");
    } else {
      setPriceTax(sum?.tax ?? "");
      setPriceShippingCost(sum?.shippingCost ?? "");
      setPriceInsurance(String(pb.insurance ?? ""));
      setPricePlatformFee(sum?.platformFee ?? "");
      setPricePlatformFeePercent(sum?.platformFeePercent != null ? String(sum.platformFeePercent) : "");
    }
    if (useCatalogLine && catalog.lineSubtotal != null) {
      const taxStr = isBuyFlow ? mergeBuyPrice(pb.tax, sum?.tax) : (sum?.tax ?? "");
      const shipStr = isBuyFlow ? mergeBuyPrice(pb.transportCost, sum?.shippingCost) : (sum?.shippingCost ?? "");
      const taxN = parseMoneyInputToNumber(taxStr) ?? 0;
      const shipN = parseMoneyInputToNumber(shipStr) ?? 0;
      const platFeeStr = isBuyFlow ? mergeBuyPrice(pb.platformFee, sum?.platformFee) : (sum?.platformFee ?? "");
      const platPctStr = isBuyFlow
        ? (pb.platformFeePercent != null && pb.platformFeePercent !== ""
            ? String(pb.platformFeePercent)
            : sum?.platformFeePercent != null
              ? String(sum.platformFeePercent)
              : "")
        : sum?.platformFeePercent != null
          ? String(sum.platformFeePercent)
          : "";
      const plat = resolvePlatformFeeAmount(catalog.lineSubtotal, platFeeStr, platPctStr);
      setPriceTotal(
        formatOrderMoney(Math.round((catalog.lineSubtotal + taxN + shipN + plat) * 100) / 100, cur)
      );
    } else if (isBuyFlow) {
      const totalMerged = mergeBuyPrice(pb.totalDue, sum?.total);
      setPriceTotal(totalMerged || String(sum?.total ?? est ?? ""));
    } else {
      setPriceTotal(sum?.total ?? est);
    }
    const persisted = (order as any)?.priceBreakdown ?? {};
    const requiredPersisted =
      isBuyFlow
        ? [
            persisted.subtotal ?? sum?.subtotal,
            persisted.transportCost ?? sum?.shippingCost,
            persisted.insurance ?? (sum as { insurance?: unknown } | undefined)?.insurance,
            persisted.tax ?? sum?.tax,
            persisted.platformFee ?? sum?.platformFee,
            persisted.platformFeePercent ?? sum?.platformFeePercent,
          ]
        : [
            persisted.subtotal,
            persisted.transportCost,
            persisted.insurance,
            persisted.tax,
            persisted.platformFee,
            persisted.platformFeePercent,
          ];
    const hasValidPersistedRequired = requiredPersisted.every((val) => {
      if (val === null || val === undefined) return false;
      const parsed = parseMoneyInputToNumber(String(val));
      return parsed !== null;
    });
    const saved = Boolean(savedAt) && hasValidPersistedRequired;
    setBreakdownSaved(saved);
    setIsPriceBreakdownSaved(saved);
    setHasPriceBreakdownSavedOnce(saved);
  }, [order?.id, order?.orderSummary, order?.currency, order?.aiEstimatedAmount, type, (order as any)?.priceBreakdown?.savedAt]);

  // One-time catalog subtotal when minerals load (do not overwrite admin edits).
  useEffect(() => {
    if (!order || type !== "buy" || priceFormDirtyRef.current) return;
    if (!BUY_PRICE_SYNC_FROM_CATALOG) return;
    const catalog = getBuyOrderCatalogPricing(state.minerals, order);
    if (catalog.lineSubtotal == null || priceSubtotal.trim() !== "") return;
    const cur = order.currency || "USD";
    setPriceSubtotal(formatOrderMoney(catalog.lineSubtotal, cur));
  }, [order?.id, state.minerals, type, priceSubtotal]);
  const userEnquiries = order?.userId ? state.enquiries.filter((e) => e.userId === order.userId) : [];
  const logistics =
    order && type === "buy"
      ? buyLogisticsBundle.logistics
      : order
        ? getLogisticsDetailsForOrder(state, order.id)
        : null;
  const paymentCurrency = (order?.currency ?? order?.orderSummary?.currency ?? "USD") as string;
  const buyLiveBreakdownForDisplay = Boolean(
    type === "buy" &&
      priceBreakdownMath &&
      priceBreakdownMath.lineSub != null &&
      priceBreakdownMath.totalFormatted
  );
  const buyLiveBreakdownValid = Boolean(
    buyLiveBreakdownForDisplay && priceBreakdownMath && !priceBreakdownMath.shippingError
  );
  const effectiveOrderTotal = resolveOrderTotalDueWithLiveBreakdown(order, {
    currency: paymentCurrency,
    liveTotal: buyLiveBreakdownForDisplay ? priceBreakdownMath!.total : null,
    liveTotalFormatted: buyLiveBreakdownForDisplay ? priceBreakdownMath!.totalFormatted : null,
    liveBreakdownValid: buyLiveBreakdownForDisplay,
    forceShow: true,
    priceTotalRaw: priceTotal,
  });
  const totalDueValue =
    effectiveOrderTotal.display || String(relatedTx?.finalAmount ?? "").trim();
  const orderFinalAmountForDisplay = totalDueValue;
  const paymentLinkSentForFlow = (order.sentToUser ?? []).some((entry) => entry.type === "qr_or_bank");
  const paymentSentEntries = (order.sentToUser ?? []).filter((entry) => entry.type === "qr_or_bank") as Array<SentToUser & { paymentMethod?: string }>;
  const lastPaymentSentMethod = paymentSentEntries.length
    ? String((paymentSentEntries[paymentSentEntries.length - 1] as any).paymentMethod ?? "").trim()
    : "";
  const hasPaymentMethodResendWarning = Boolean(lastPaymentSentMethod && paymentMethod && lastPaymentSentMethod !== paymentMethod);
  const trackingSentForFlow = isTrackingLinkSent(order);
  const logisticsConfirmedAt = String((order as any)?.logisticsConfirmedAt ?? "").trim();
  const logisticsConfirmedBy = String((order as any)?.logisticsConfirmedBy ?? "").trim();
  const isLogisticsConfirmed = Boolean(
    (order.flowSteps ?? []).find((s: any) => s.label === "Logistics Confirmed")?.completed === true ||
    (order.timeline ?? []).find((s: any) => s.label === "Logistics Confirmed")
  );
  const paymentReceivedDone = Boolean(
    (order as any)?.paymentReceivedAt ??
    (order as any)?.paidAmount ??
    (relatedTx as any)?.paidAmount
  );
  const paymentReceivedFromOrder = Boolean(
    (order.flowSteps ?? []).find((s: any) => s.label === "Payment Received")?.completed === true ||
    (order.timeline ?? []).find((s: any) => s.label === "Payment Received")
  );
  const receiptUploadedDone = Boolean((relatedTx as any)?.receiptKey || (relatedTx as any)?.receiptUrl || relatedTx?.paymentReceiptKey || (relatedTx as any)?.receiptFileKey);
  const displayPaymentMethod = String(order.paymentMethod ?? relatedTx?.method ?? "").trim() || "—";
  const hasContactStepCompleted = useMemo(
    () => state.callHistory.some((e) => e.orderId === order.id) || Boolean(order.contactVerified),
    [state.callHistory, order.id, order.contactVerified]
  );
  const canCompleteNextStep = useMemo(() => {
    if (order.status === "Cancelled" || order.status === "Completed" || order.status === "Order Completed") return false;
    if (order.status === "Awaiting Team Contact") return hasContactStepCompleted;
    if (order.status === "Price Confirmed") return isPriceBreakdownSaved;
    if (order.status === "Payment Initiated") return Boolean(paymentMethod) && paymentLinkSentForFlow;
    if (order.status === "Payment Received") return Boolean(paymentReceivedAt);
    if (order.status === "Logistics Confirmed") return Boolean(logistics) && isLogisticsConfirmed;
    if (order.status === "Tracking Sent") return trackingSentForFlow;
    return true;
  }, [order.status, hasContactStepCompleted, isPriceBreakdownSaved, paymentMethod, paymentLinkSentForFlow, paymentReceivedAt, logistics, isLogisticsConfirmed, trackingSentForFlow]);
  const financeBreakdown = {
    subtotal: order?.orderSummary?.subtotal ?? null,
    secureTransport: order?.orderSummary?.shippingCost ?? null,
    insurance: (order as any)?.orderSummary?.insurance ?? null,
    tax: order?.orderSummary?.tax ?? null,
    platformFeeAmount: order?.orderSummary?.platformFee ?? null,
    platformFeePercent: order?.orderSummary?.platformFeePercent ?? null,
    totalDue: resolveOrderTotalDueNumeric(order) ?? order?.orderSummary?.total ?? null,
    currency: String(order?.orderSummary?.currency ?? order?.currency ?? "USD").trim(),
  };
  const paymentReceivedCompleted = (order.flowSteps ?? []).find((s: any) => s.label === "Payment Received")?.completed === true;
  const progressPaymentStatusReceived =
    type === "buy"
      ? Boolean(paymentReceivedAt) ||
        paymentReceivedCompleted ||
        hasValidDateValue((relatedTx as { paymentReceivedAt?: string })?.paymentReceivedAt)
      : Boolean(paymentReceivedAt);
  const financeSubtotalDisplay =
    financeBreakdown.subtotal !== null && financeBreakdown.subtotal !== undefined && String(financeBreakdown.subtotal) !== ""
      ? String(financeBreakdown.subtotal)
      : "—";
  const financeTransportDisplay =
    financeBreakdown.secureTransport !== null && financeBreakdown.secureTransport !== undefined && String(financeBreakdown.secureTransport) !== ""
      ? String(financeBreakdown.secureTransport)
      : "—";
  const financeInsuranceDisplay =
    financeBreakdown.insurance !== null && financeBreakdown.insurance !== undefined && String(financeBreakdown.insurance) !== ""
      ? String(financeBreakdown.insurance)
      : "—";
  const financeTaxDisplay =
    financeBreakdown.tax !== null && financeBreakdown.tax !== undefined && String(financeBreakdown.tax) !== ""
      ? String(financeBreakdown.tax)
      : "—";
  const financePlatformFeeDisplay =
    financeBreakdown.platformFeeAmount !== null && financeBreakdown.platformFeeAmount !== undefined && String(financeBreakdown.platformFeeAmount) !== ""
      ? String(financeBreakdown.platformFeeAmount)
      : "—";
  const financePlatformFeePercentDisplay =
    financeBreakdown.platformFeePercent !== null && financeBreakdown.platformFeePercent !== undefined && String(financeBreakdown.platformFeePercent) !== ""
      ? String(financeBreakdown.platformFeePercent)
      : "—";
  const paymentReceivedStatusDisplay = paymentReceivedCompleted || hasValidDateValue((order as any)?.paymentReceivedAt) ? "Received" : "Pending";
  const paymentReceivedStatusClass =
    paymentReceivedStatusDisplay === "Received"
      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30"
      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";
  const settlementStatusLabel =
    String(relatedTx?.status ?? "").toLowerCase() === "failed"
      ? "Failed"
      : (order.status === "Order Completed" || order.status === "Completed")
        ? "Settled"
        : paymentReceivedDone
          ? "Payment Received"
          : "Pending";
  const settlementBadgeClass =
    settlementStatusLabel === "Settled" || settlementStatusLabel === "Payment Received"
      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30"
      : settlementStatusLabel === "Failed"
        ? "bg-red-100 text-red-700 dark:bg-red-900/30"
        : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";
  const currentAdminName = (state.currentRegistryUserId ? getRegistryUserName(state.registryUsers, state.currentRegistryUserId) : "") || "Admin";
  const paymentSentHistory = (order.sentToUser ?? []).filter((entry) => entry.type === "qr_or_bank");
  const paymentLinkSent = paymentSentHistory.length > 0;
  const latestPaymentSend = paymentSentHistory.length ? paymentSentHistory[paymentSentHistory.length - 1] : null;
  const firstPaymentSend = paymentSentHistory.length ? paymentSentHistory[0] : null;
  const hasSavedPriceBreakdownForChecklist = Boolean(order?.orderSummary?.subtotal !== null && order?.orderSummary?.subtotal !== undefined);
  const hasAnyPaymentSaved = Boolean(
    String((order as any)?.paymentReceivedAt ?? "").trim() ||
    String((order as any)?.paidAmount ?? "").trim() ||
    String((order as any)?.confirmedAt ?? "").trim()
  );
  const totalDueNumeric =
    effectiveOrderTotal.numeric ??
    parseMoneyInputToNumber(String(relatedTx?.finalAmount ?? ""));
  const confirmedTotalDueStrip = useMemo(() => {
    if (hidePriceAmounts(order) || !totalDueValue || totalDueValue === "—") return null;
    return (
      <div className="flex items-center justify-between rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 px-3 py-2">
        <span className="text-xs font-medium text-muted-foreground">Total due</span>
        <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">{totalDueValue}</span>
      </div>
    );
  }, [totalDueValue]);
  const paidAmountNumeric = parseMoneyInputToNumber(paidAmount);
  const hasPaidAmount = String(paidAmount ?? "").trim().length > 0;
  const isAmountMismatch =
    totalDueNumeric !== null &&
    paidAmountNumeric !== null &&
    Math.abs(totalDueNumeric - paidAmountNumeric) > 0.0001;
  const hasPaymentReceipt = receiptUploadedDone;
  const isOrderInternational = getOrderIsInternational(order, state.registryUsers);
  const isOrderCompleted = order.status === "Completed" || order.status === "Order Completed";
  /** Buy: only true after admin clicks "Mark Order Completed" (not auto-advanced from tracking send). */
  const isBuyOrderExplicitlyCompleted = useMemo(() => {
    if (type !== "buy" || !order) return false;
    return Boolean(
      String(order.completedBy ?? "").trim() ||
      order.flowStepData?.orderCompleted?.completedAt
    );
  }, [type, order?.id, order?.completedBy, order?.flowStepData?.orderCompleted]);
  const needsPaymentLinkAction = !paymentLinkSentForFlow;
  const needsPaymentReceivedAction = !paymentReceivedFromOrder;
  const needsReceiptUploadAction = !hasPaymentReceipt;
  const allFinancialStepsCompleted =
    hasSavedPriceBreakdownForChecklist &&
    paymentLinkSentForFlow &&
    paymentReceivedFromOrder &&
    hasPaymentReceipt &&
    isLogisticsConfirmed &&
    trackingSentForFlow &&
    (order.status === "Completed" || (order.flowSteps ?? []).find((s: any) => s.label === "Order Completed")?.completed === true);
  const transactionHistory = useMemo(() => {
    const events: Array<{ label: string; at: string; detail?: string }> = [];
    if (order?.createdAt) events.push({ label: "Order created", at: String(order.createdAt) });
    if ((order as any)?.priceBreakdown?.savedAt) {
      events.push({ label: "Price breakdown saved", at: String((order as any).priceBreakdown.savedAt) });
    }
    if ((order as any)?.paymentReceivedAt) {
      events.push({
        label: "Payment received",
        at: String((order as any).paymentReceivedAt),
        detail: paymentMethod ? `Method: ${paymentMethod}` : undefined,
      });
    }
    if (relatedTx?.date || relatedTx?.time) {
      events.push({
        label: "Settlement updated",
        at: `${relatedTx?.date ?? ""} ${relatedTx?.time ?? ""}`.trim(),
        detail: relatedTx?.method ? `Method: ${relatedTx.method}` : undefined,
      });
    }
    return events;
  }, [order, relatedTx, paymentMethod]);

  useEffect(() => {
    if (!order) {
      setTrackingSent(false);
      setTrackingSentAt(null);
      return;
    }
    const persisted = String((order as any).trackingSentAt ?? "").trim();
    if (persisted) {
      setTrackingSent(true);
      setTrackingSentAt(new Date(persisted).toLocaleString());
      return;
    }
    setTrackingSent(false);
    setTrackingSentAt(null);
  }, [order]);

  useEffect(() => {
    if (!order) {
      setPaymentReceived(false);
      setPaymentReceivedAt(null);
      return;
    }
    if (type === "buy") {
      const orderAt = String((order as any).paymentReceivedAt ?? "").trim();
      const txAt = String((relatedTx as any)?.paymentReceivedAt ?? "").trim();
      const persisted = orderAt || txAt;
      const flowCompleted =
        (order.flowSteps ?? []).find((s: any) => s.label === "Payment Received")?.completed === true;
      if (persisted) {
        setPaymentReceived(true);
        setPaymentReceivedAt(new Date(persisted).toLocaleString());
      } else if (flowCompleted) {
        setPaymentReceived(true);
        setPaymentReceivedAt("Confirmed");
      } else {
        setPaymentReceived(false);
        setPaymentReceivedAt(null);
      }
      return;
    }
    const persisted = String((order as any).paymentReceivedAt ?? "").trim();
    if (persisted) {
      setPaymentReceived(true);
      setPaymentReceivedAt(new Date(persisted).toLocaleString());
    } else {
      setPaymentReceived(false);
      setPaymentReceivedAt(null);
    }
  }, [order, relatedTx, type]);

  useEffect(() => {
    if (!order) return;
    setPaymentMethod(order.paymentMethod ?? "");
  }, [order?.id, order?.paymentMethod]);
  useEffect(() => {
    const prev = previousPaymentMethodRef.current;
    if (!prev) {
      previousPaymentMethodRef.current = paymentMethod;
      return;
    }
    if (prev === paymentMethod) return;
    setBankAccountName("");
    setBankAccountNumber("");
    setBankName("");
    setBankIfscOrSwift("");
    setBankBranchName("");
    setBankReferenceNote("");
    setWireBankName("");
    setWireSwiftBic("");
    setWireIbanOrAccount("");
    setWireRoutingNumber("");
    setWireBeneficiaryName("");
    setWireReference("");
    setCashInstructions("");
    setChequePayableTo("");
    setChequeMailingAddress("");
    setChequeInstructions("");
    setOtherInstructions("");
    setPaymentLinkContent("");
    previousPaymentMethodRef.current = paymentMethod;
  }, [paymentMethod]);
  useEffect(() => {
    if (!order?.id) return;
    setExpandedTxSections({
      flowChecklist: true,
      orderReference: false,
      priceBreakdown: false,
      paymentInitiated: isOrderCompleted ? false : needsPaymentLinkAction,
      paymentReceived: isOrderCompleted ? false : (needsPaymentReceivedAction || isAmountMismatch),
      settlementDocs: isOrderCompleted ? false : needsReceiptUploadAction,
    });
    // Reset only when order changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id]);

  useEffect(() => {
    if (isOrderCompleted) return;
    setExpandedTxSections((prev) => ({
      ...prev,
      paymentInitiated: prev.paymentInitiated || needsPaymentLinkAction,
      paymentReceived: prev.paymentReceived || needsPaymentReceivedAction || isAmountMismatch,
      settlementDocs: prev.settlementDocs || needsReceiptUploadAction,
    }));
  }, [isOrderCompleted, needsPaymentLinkAction, needsPaymentReceivedAction, isAmountMismatch, needsReceiptUploadAction]);

  const toggleTxSection = (key: keyof typeof expandedTxSections) => {
    setExpandedTxSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };
  useEffect(() => {
    if (!order) return;
    const persistedPaidAmount = String((order as any)?.paidAmount ?? (relatedTx as any)?.paidAmount ?? "").trim();
    const persistedPaidCurrency = String((order as any)?.paidCurrency ?? (relatedTx as any)?.paidCurrency ?? order.currency ?? order.orderSummary?.currency ?? "USD").trim();
    const persistedPayerReference = String((order as any)?.payerReference ?? (relatedTx as any)?.payerReference ?? "").trim();
    const persistedConfirmationNote = String((order as any)?.confirmationNote ?? (relatedTx as any)?.confirmationNote ?? "").trim();
    const persistedConfirmedBy = String((order as any)?.confirmedByAdmin ?? (relatedTx as any)?.confirmedByAdmin ?? "").trim();
    const persistedConfirmedAt = String((order as any)?.confirmedAt ?? (relatedTx as any)?.confirmedAt ?? "").trim();
    const defaultPaid =
      persistedPaidAmount ||
      (totalDueValue && totalDueValue !== "—" ? totalDueValue : "") ||
      (totalDueNumeric != null ? formatOrderMoney(totalDueNumeric, persistedPaidCurrency || paymentCurrency) : "");
    setPaidAmount(defaultPaid);
    setPaidCurrency(persistedPaidCurrency || "USD");
    setPayerReference(persistedPayerReference);
    setConfirmationNote(persistedConfirmationNote);
    setConfirmedByAdmin(persistedConfirmedBy);
    setConfirmedAt(persistedConfirmedAt ? new Date(persistedConfirmedAt).toLocaleString() : null);
    const isPaymentStepCompleted = (order.flowSteps ?? []).find((s: any) => s.label === "Payment Received")?.completed === true;
    if (type === "buy") {
      const hasOrderPaymentAt = String((order as any)?.paymentReceivedAt ?? "").trim();
      const hasTxPaymentAt = hasValidDateValue((relatedTx as any)?.paymentReceivedAt);
      setIsEditingPaymentReceived(!(isPaymentStepCompleted || hasTxPaymentAt || Boolean(hasOrderPaymentAt)));
    } else {
      setIsEditingPaymentReceived(!isPaymentStepCompleted);
    }
  }, [order?.id, order?.flowSteps, relatedTx?.id, relatedTx, type, totalDueValue, totalDueNumeric, paymentCurrency]);
  const listLabel = type === "sell" ? "Sell Management" : "Buy Management";

  // Reset "autofill/touched" when switching orders
  useEffect(() => {
    setPriceShippingCostAutoFilled(false);
    setPriceShippingCostTouched(false);
    setShowTransportChangedWarning(false);
    setIsShippingManuallyEdited(false);
  }, [order?.id]);

  // If saved shipping differs from logistics shipping on load, treat as manually edited value.
  useEffect(() => {
    if (!order) return;
    const savedTransport = String(order.orderSummary?.shippingCost ?? "").trim();
    const logisticsAmount = String(logistics?.shippingAmount ?? "").trim();
    if (savedTransport && logisticsAmount && savedTransport !== logisticsAmount) {
      setIsShippingManuallyEdited(true);
    }
  }, [order?.id, order?.orderSummary?.shippingCost, logistics?.shippingAmount]);

  // Autofill Secure Transport from logistics record (once, unless admin has typed)
  useEffect(() => {
    const amt = logistics?.shippingAmount?.trim();
    if (!amt) return;
    if (priceShippingCostTouched) return;
    if (priceShippingCost.trim() !== "") return;
    setPriceShippingCost(amt);
    setPriceShippingCostAutoFilled(true);
    if (breakdownSaved) {
      setShowTransportChangedWarning(true);
    }
    const orderCurrency = (order?.orderSummary?.currency || order?.currency || "USD") as string;
    const logisticsCurrency = (logistics?.shippingCurrency || "USD") as string;
    if (logisticsCurrency !== orderCurrency) {
      toast.warning(`Transport currency (${logisticsCurrency}) differs from order currency (${orderCurrency}). Please verify amounts.`);
    }
  }, [breakdownSaved, logistics?.shippingAmount, logistics?.shippingCurrency, order?.currency, order?.orderSummary?.currency, priceShippingCostTouched, priceShippingCost]);

  // Re-fetch logistics from API for Step 3+ statuses to avoid stale store values.
  useEffect(() => {
    if (!order?.id) return;
    if (!(
      order.status === "Price Confirmed" ||
      order.status === "Payment Initiated" ||
      order.status === "Payment Received" ||
      order.status === "Logistics Confirmed" ||
      order.status === "Tracking Sent" ||
      order.status === "Order Completed"
    )) {
      return;
    }
    fetchShipments({ orderId: order.id })
      .then((rows) => {
        const latest = rows?.[0];
        if (!latest) return;
        const existing = getLogisticsDetailsForOrder(state, order.id);
        dispatch({
          type: "SET_LOGISTICS_DETAILS",
          payload: {
            orderId: order.id,
            carrierName: latest.carrierName || latest.carrier || existing?.carrierName || "",
            trackingNumber: latest.trackingNumber || existing?.trackingNumber || "",
            trackingUrl: latest.trackingUrl || existing?.trackingUrl || "",
            qrPayload: existing?.qrPayload || latest.trackingUrl || latest.trackingNumber || "",
            contactPhone: latest.contactPhone || existing?.contactPhone || "",
            contactEmail: latest.contactEmail || existing?.contactEmail || "",
            notes: latest.notes || existing?.notes || "",
            shippingAmount: latest.shippingAmount || existing?.shippingAmount || "",
            shippingCurrency: latest.shippingCurrency || existing?.shippingCurrency || "USD",
            updatedAt: existing?.updatedAt || new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
            sentVia: existing?.sentVia,
            shipmentId: latest.id || existing?.shipmentId,
          },
        });
      })
      .catch(() => {
        // non-blocking refresh
      });
  }, [dispatch, order?.id, order?.status, state]);

  // Live total recalculation as admin types
  useEffect(() => {
    if (!order) return;
    const cur = priceCurrency.trim() || order.currency || "USD";

    const subRaw = buyPriceSyncActive && buyCatalogPricing?.lineSubtotal != null
      ? formatOrderMoney(buyCatalogPricing.lineSubtotal, cur)
      : priceSubtotal;
    const sub = buyPriceSyncActive && buyCatalogPricing?.lineSubtotal != null
      ? buyCatalogPricing.lineSubtotal
      : parseMoneyInputToNumber(subRaw);
    const tax = parseMoneyInputToNumber(priceTax);
    const ship = parseMoneyInputToNumber(priceShippingCost);
    const pfFlatRaw = pricePlatformFee.trim();
    const pfFlat = pfFlatRaw ? parseMoneyInputToNumber(pfFlatRaw) : 0;
    const pfPctRaw = pricePlatformFeePercent.trim();
    const pfPct = pfPctRaw ? parseMoneyInputToNumber(pfPctRaw) : 0;

    const invalidSub = !buyPriceSyncActive && subRaw.trim() !== "" && sub === null;
    const invalidTax = priceTax.trim() !== "" && tax === null;
    const invalidShip = priceShippingCost.trim() !== "" && ship === null;
    const invalidPfFlat = pfFlatRaw !== "" && pfFlat === null;
    const invalidPfPct = pfPctRaw !== "" && pfPct === null;
    if (invalidSub || invalidTax || invalidShip || invalidPfFlat || invalidPfPct) {
      setPriceTotal("");
      return;
    }

    const subN = sub ?? 0;
    const taxN = tax ?? 0;
    const shipN = ship ?? 0;
    const pfAmt = pfFlatRaw ? (pfFlat ?? 0) : Math.round((subN * ((pfPct ?? 0) / 100)) * 100) / 100;
    const total = Math.round((subN + taxN + shipN + pfAmt) * 100) / 100;
    setPriceTotal(formatOrderMoney(total, cur));
  }, [
    order,
    buyPriceSyncActive,
    buyCatalogPricing,
    priceSubtotal,
    priceTax,
    priceShippingCost,
    pricePlatformFee,
    pricePlatformFeePercent,
    priceCurrency,
  ]);

  const handleSendLogisticsToUser = async (orderId: string, userId: string, trackingUrl: string, channel: "app" | "email") => {
    if (!trackingUrl?.trim()) {
      toast.error("No tracking URL", { description: "Add a tracking URL in the Logistics module first." });
      return;
    }
    setSendingLogisticsChannel(channel);
    try {
      const result = await deliverUserMessage({
        userId,
        title: "Track your order",
        body: `Track your order using the link below.`,
        link: trackingUrl,
        channel,
        data: { type: "logistics_tracking", orderId },
      });
      const existing = getLogisticsDetailsForOrder(state, orderId);
      const prevSent = existing?.sentVia ?? [];
      const nextSent = prevSent.includes(channel) ? prevSent : [...prevSent, channel];
      dispatch({
        type: "SET_LOGISTICS_DETAILS",
        payload: {
          ...existing,
          orderId,
          carrierName: existing?.carrierName ?? "",
          trackingNumber: existing?.trackingNumber ?? "",
          trackingUrl: existing?.trackingUrl ?? "",
          qrPayload: existing?.qrPayload ?? "",
          contactPhone: existing?.contactPhone ?? "",
          contactEmail: existing?.contactEmail ?? "",
          notes: existing?.notes ?? "",
          updatedAt: existing?.updatedAt ?? new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
          sentVia: nextSent,
          shipmentId: existing?.shipmentId,
        },
      });
      const msg = describeDeliveryResult(channel, result);
      if (msg.variant === "success") toast.success(msg.title, { description: msg.description });
      else toast.error(msg.title, { description: msg.description });
    } catch (e) {
      toast.error("Failed to send", { description: e instanceof Error ? e.message : "Could not send logistics link." });
    } finally {
      setSendingLogisticsChannel(null);
    }
  };

  const apiSendTrackingToUser = async (args: {
    orderId: string;
    userId: string;
    carrierName?: string;
    trackingNumber?: string;
    trackingUrl: string;
  }) => {
    await sendNotificationToUser(args.userId, {
      title: "Track your shipment",
      body: `${args.carrierName ?? "Carrier"} · ${args.trackingNumber ?? "Tracking available"}`,
      link: args.trackingUrl,
      channel: "app",
      data: {
        orderId: args.orderId,
        carrierName: args.carrierName,
        trackingNumber: args.trackingNumber,
      },
    });
  };

  const handleSendTracking = async () => {
    if (!order) return;
    if (isSubmitting) return;
    if (!logistics?.trackingUrl) {
      toast.error("No tracking URL found. Save logistics details first.");
      return;
    }
    if (trackingSent) {
      toast.warning(`Tracking already sent on ${trackingSentAt ?? "this order"}`);
      return;
    }
    if (order.status !== "Order Completed") {
      toast.error("Cannot send before order is completed.");
      return;
    }
    try {
      new URL(logistics.trackingUrl);
    } catch {
      toast.error("Invalid tracking URL format.");
      return;
    }

    setSendingTracking(true);
    setIsSubmitting(true);
    const sentAtIso = new Date().toISOString();
    const buyerId = String((order as any).buyerId ?? order.userId ?? "").trim();
    try {
      await apiSendTrackingToUser({
        orderId: order.id,
        userId: buyerId,
        carrierName: logistics.carrierName,
        trackingNumber: logistics.trackingNumber,
        trackingUrl: logistics.trackingUrl,
      });
      await apiUpdateOrder(order.id, { trackingSentAt: sentAtIso });
      dispatch({ type: "UPDATE_ORDER", payload: { ...order, trackingSentAt: sentAtIso } as any });
      const currentAdminId = state.currentRegistryUserId ?? "admin";
      await apiCreateAuditLog({
        action: "TRACKING_SENT",
        type: "order",
        details: `orderId=${order.id}; performedBy=${currentAdminId}; userId=${buyerId}; sentAt=${sentAtIso}`,
      });
      setTrackingSent(true);
      setTrackingSentAt(new Date(sentAtIso).toLocaleString());
      toast.success("Tracking link sent to user!");
    } catch (e) {
      const message = e instanceof Error ? e.message.toLowerCase() : "";
      if (message.includes("already") || message.includes("tracking")) {
        toast.warning("Already sent by another session.");
      } else {
        toast.error("Failed to send tracking. Try again.");
      }
    } finally {
      setSendingTracking(false);
      setIsSubmitting(false);
    }
  };

  const handleMarkPaymentReceived = async () => {
    if (!order) return;
    if (isSubmitting) return;
    if (!paymentMethod) {
      toast.error("Select payment method first.");
      return;
    }
    if (totalDueNumeric === null || totalDueNumeric <= 0) {
      toast.error("No price breakdown found. Complete Step 3 (Price Confirmed) first.");
      return;
    }
    if (paymentReceived) return;
    const confirm = window.confirm(`Confirm payment received for ${totalDueValue || formatOrderMoney(totalDueNumeric, paymentCurrency)}?`);
    if (!confirm) return;
    setSendingTracking(true);
    setIsSubmitting(true);
    try {
      const nowIso = new Date().toISOString();
      await apiUpdateOrder(order.id, { paymentMethod, paymentReceivedAt: nowIso });
      dispatch({ type: "UPDATE_ORDER", payload: { ...order, paymentMethod, paymentReceivedAt: nowIso } as any });
      const currentAdminId = state.currentRegistryUserId ?? "admin";
      await apiCreateAuditLog({
        action: "PAYMENT_RECEIVED",
        type: "order",
        details: `orderId=${order.id}; performedBy=${currentAdminId}; paymentReceivedAt=${nowIso}`,
      });
      setPaymentReceived(true);
      setPaymentReceivedAt(new Date(nowIso).toLocaleString());
      toast.success("Payment marked as received");
    } catch {
      toast.error("Failed to mark payment received.");
    } finally {
      setSendingTracking(false);
      setIsSubmitting(false);
    }
  };

  const handleSavePaymentReceivedDetails = async () => {
    if (!order) return;
    const paidRaw = String(paidAmount ?? "").trim();
    if (!paidRaw) {
      toast.error("Please enter the received amount");
      return;
    }
    const paidParsed = parseMoneyInputToNumber(paidRaw);
    if (paidParsed === null) {
      toast.error("Please enter a valid received amount");
      return;
    }
    if (paidParsed === 0) {
      toast.error("Paid amount cannot be 0");
      return;
    }
    if (!paymentMethod.trim()) {
      toast.error("Please select payment method");
      return;
    }
    const nowIso = new Date().toISOString();
    const paymentPayload = {
      paymentMethod: paymentMethod.trim(),
      paymentReceivedAt: nowIso,
      paidAmount: paidRaw,
      paidCurrency: (paidCurrency || paymentCurrency || "USD").trim(),
      payerReference: payerReference.trim(),
      confirmationNote: confirmationNote.trim(),
      confirmedByAdmin: currentAdminName,
      confirmedAt: nowIso,
    } as const;
    setSavingPaymentReceived(true);
    try {
      await apiUpdateOrder(order.id, paymentPayload);
      dispatch({ type: "UPDATE_ORDER", payload: { ...order, ...paymentPayload } as any });
      if (relatedTx) {
        await apiUpdateTransaction(relatedTx.id, paymentPayload as any);
        dispatch({ type: "UPDATE_TRANSACTION", payload: { ...relatedTx, ...paymentPayload } as any });
      }
      setPaymentReceived(true);
      setPaymentReceivedAt(new Date(nowIso).toLocaleString());
      setConfirmedByAdmin(currentAdminName);
      setConfirmedAt(new Date(nowIso).toLocaleString());
      setIsEditingPaymentReceived(false);
      const advanced = await applyStepAndAdvance(order, "Logistics Confirmed", {});
      if (advanced) {
        toast.success("Payment received. Order moved to Logistics Confirmed.");
      } else {
        toast.error("Payment saved but failed to advance order.");
      }
    } catch {
      toast.error("Failed to save payment received details.");
    } finally {
      setSavingPaymentReceived(false);
    }
  };

  const handleSendPaymentLinkStep = async () => {
    if (!order) return;
    if ((order as any)?.paymentReceivedAt) {
      toast.error("Payment already received");
      return;
    }
    if (!paymentMethod.trim()) {
      toast.error("Select payment method first.");
      return;
    }
    if (!paymentLinkChannel.trim()) {
      toast.error("Please select a channel.");
      return;
    }
    if (paymentMethod === "Bank Transfer") {
      if (!bankAccountName.trim()) { toast.error("Account Name is required."); return; }
      if (!bankAccountNumber.trim()) { toast.error("Account Number is required."); return; }
      if (!bankName.trim()) { toast.error("Bank Name is required."); return; }
      if (!bankIfscOrSwift.trim()) {
        toast.error(isOrderInternational ? "SWIFT Code is required." : "IFSC Code is required.");
        return;
      }
    } else if (paymentMethod === "Wire Transfer") {
      if (!wireBankName.trim()) { toast.error("Bank Name is required."); return; }
      if (!wireSwiftBic.trim()) { toast.error("SWIFT / BIC Code is required."); return; }
      if (!wireIbanOrAccount.trim()) { toast.error("IBAN / Account Number is required."); return; }
      if (!wireBeneficiaryName.trim()) { toast.error("Beneficiary Name is required."); return; }
    } else if (paymentMethod === "Cheque") {
      if (!chequePayableTo.trim()) { toast.error("Payable To is required."); return; }
      if (!chequeMailingAddress.trim()) { toast.error("Mailing Address is required."); return; }
    } else if (paymentMethod === "Other") {
      if (!paymentLinkContent.trim()) {
        toast.error("Payment link / QR payload is required.");
        return;
      }
    }
    const detailLines: string[] = [`Method: ${paymentMethod}`, `Channel: ${paymentLinkChannel}`];
    if (paymentMethod === "Bank Transfer") {
      detailLines.push(
        `Account Name: ${bankAccountName}`,
        `Account Number: ${bankAccountNumber}`,
        `Bank Name: ${bankName}`,
        `${isOrderInternational ? "SWIFT Code" : "IFSC Code"}: ${bankIfscOrSwift}`
      );
      if (bankBranchName.trim()) detailLines.push(`Branch Name: ${bankBranchName.trim()}`);
      if (bankReferenceNote.trim()) detailLines.push(`Reference / Note: ${bankReferenceNote.trim()}`);
    } else if (paymentMethod === "Wire Transfer") {
      detailLines.push(
        `Bank Name: ${wireBankName}`,
        `SWIFT / BIC Code: ${wireSwiftBic}`,
        `IBAN / Account Number: ${wireIbanOrAccount}`,
        `Beneficiary Name: ${wireBeneficiaryName}`
      );
      if (wireRoutingNumber.trim()) detailLines.push(`Routing Number: ${wireRoutingNumber.trim()}`);
      if (wireReference.trim()) detailLines.push(`Reference: ${wireReference.trim()}`);
    } else if (paymentMethod === "Cash") {
      if (cashInstructions.trim()) detailLines.push(`Instructions: ${cashInstructions.trim()}`);
      else detailLines.push("Instructions: Pay at office and ask for receipt.");
    } else if (paymentMethod === "Cheque") {
      detailLines.push(`Payable To: ${chequePayableTo}`, `Mailing Address: ${chequeMailingAddress}`);
      if (chequeInstructions.trim()) detailLines.push(`Instructions: ${chequeInstructions.trim()}`);
    } else {
      detailLines.push(`Payment link / QR payload: ${paymentLinkContent.trim()}`);
      if (otherInstructions.trim()) detailLines.push(`Instructions: ${otherInstructions.trim()}`);
    }
    const nowIso = new Date().toISOString();
    const nowLabel = new Date(nowIso).toLocaleString();
    const sentItem = {
      type: "qr_or_bank",
      label: "Payment Link",
      date: nowLabel,
      channel: paymentLinkChannel,
      detail: detailLines.join("\n"),
      sentAt: nowIso,
      sentBy: currentAdminName,
      paymentMethod: paymentMethod.trim(),
    } as SentToUser & { sentAt: string; sentBy: string; paymentMethod: string };
    const updatedSent = [...(order.sentToUser ?? []), sentItem] as any;
    const flowStepData: OrderFlowStepData = {
      ...(order.flowStepData ?? {}),
      paymentInitiated: {
        method: paymentMethod.trim(),
        reference: bankReferenceNote.trim() || wireReference.trim() || undefined,
        initiatedAt: nowLabel,
        note: detailLines.join("\n"),
      },
    };
    try {
      await apiUpdateOrder(order.id, {
        sentToUser: updatedSent,
        paymentMethod: paymentMethod.trim(),
        flowStepData,
      } as Record<string, unknown>);
      dispatch({
        type: "UPDATE_ORDER",
        payload: { ...order, sentToUser: updatedSent, paymentMethod: paymentMethod.trim(), flowStepData } as Order,
      });
      setPaymentLinkContent("");
      const advanced = await applyStepAndAdvance(
        { ...order, sentToUser: updatedSent, paymentMethod: paymentMethod.trim(), flowStepData },
        "Payment Received",
        {},
      );
      if (advanced) {
        toast.success("Payment link sent. Order moved to Payment Received.");
      } else {
        toast.error("Payment link saved but failed to advance order.");
      }
    } catch {
      toast.error("Failed to send payment link.");
    }
  };

  const handleConfirmLogisticsStep = async () => {
    if (!order) return;
    if (!logistics) {
      toast.error("No logistics record found. Please add details in the Logistics tab.");
      return;
    }
    const nowIso = new Date().toISOString();
    try {
      await apiUpdateOrder(order.id, { logisticsConfirmedAt: nowIso, logisticsConfirmedBy: currentAdminName } as any);
      dispatch({ type: "UPDATE_ORDER", payload: { ...order, logisticsConfirmedAt: nowIso, logisticsConfirmedBy: currentAdminName } as any });
      const advanced = await applyStepAndAdvance(order, "Tracking Sent", {});
      if (advanced) {
        toast.success("Logistics confirmed. Order moved to Tracking Sent.");
      } else {
        toast.error("Logistics confirmed but failed to advance order.");
      }
    } catch {
      toast.error("Failed to confirm logistics.");
    }
  };

  const handleSendTrackingStep = async () => {
    if (!order) return;
    if (!logistics?.trackingUrl) {
      toast.error("Add tracking URL in Logistics tab first");
      return;
    }
    const nowIso = new Date().toISOString();
    const nowLabel = new Date(nowIso).toLocaleString();
    const sentItem = {
      type: "transport_link",
      label: "Tracking Link",
      date: nowLabel,
      channel: trackingSendChannel,
      detail: logistics.trackingUrl,
      sentAt: nowIso,
      sentBy: currentAdminName,
    } as SentToUser & { sentAt: string; sentBy: string };
    const updatedSent = [...(order.sentToUser ?? []), sentItem] as any;
    try {
      await apiUpdateOrder(order.id, { sentToUser: updatedSent, trackingSentAt: nowIso } as any);
      dispatch({ type: "UPDATE_ORDER", payload: { ...order, sentToUser: updatedSent, trackingSentAt: nowIso } as any });
      setTrackingSent(true);
      setTrackingSentAt(new Date(nowIso).toLocaleString());
      const advanced = await applyStepAndAdvance(
        { ...order, sentToUser: updatedSent, trackingSentAt: nowIso } as Order,
        "Tracking Sent",
        {},
      );
      if (advanced) {
        toast.success("Tracking link sent. Use Mark Order Completed on step 8 when ready to close the order.");
      } else {
        toast.error("Tracking sent but failed to advance order.");
      }
    } catch {
      toast.error("Failed to send tracking link.");
    }
  };

  if (!order) {
    return (
      <div className="p-6">
        <Breadcrumb className="mb-4">
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <button
                  type="button"
                  onClick={onBack}
                  className="text-xs font-medium text-muted-foreground hover:text-emerald-600 transition-colors"
                >
                  {listLabel}
                </button>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage className="text-xs font-medium text-slate-900 dark:text-white">
                Order {order?.orderId || orderId}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <Card className="border-none shadow-sm">
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">Order not found.</p>
            <Button variant="outline" className="mt-4" onClick={onBack}>
              Back to {listLabel}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const handleSaveStatus = async () => {
    if (!orderForStatus) return;
    const orderType = orderForStatus.type === "Sell" ? "sell" : "buy";
    const stepLabels = orderType === "buy" ? [...BUY_FLOW_STEP_LABELS] : [...SELL_FLOW_STEP_LABELS];
    const statusForStore =
      orderType === "buy" && (newStatus === "Completed" || newStatus === "Order Completed")
        ? "Order Completed"
        : newStatus;
    const flowSteps = buildFlowStepsFromStatus(stepLabels, statusForStore);
    const updated = {
      ...orderForStatus,
      status: statusForStore,
      flowSteps,
    };
    dispatch({ type: "UPDATE_ORDER", payload: updated });
    await apiUpdateOrder(orderForStatus.id, { status: statusForStore, flowSteps }).catch(() => { toast.error("Failed to save"); return; });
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
      } catch {
        // non-blocking
      }
    }
    toast.success("Order status updated", { description: `${orderForStatus.orderId || orderForStatus.id} → ${newStatus}. Pipeline updated.${phone ? " Logged to Call history." : ""}` });
    setOrderForStatus(null);
    setStatusUpdateNote("");
    setStatusUpdateConversation("");
  };

  const handleCancelOrder = () => {
    if (!orderForCancel) return;
    if ((orderForCancel as any).paymentReceivedAt) {
      toast.error("Cannot cancel order after payment has been received. Contact support.");
      return;
    }
    if (orderForCancel.status === "Order Completed" || orderForCancel.status === "Completed") {
      toast.error("Cannot cancel a completed order.");
      return;
    }
    dispatch({ type: "UPDATE_ORDER", payload: { ...orderForCancel, status: "Cancelled" } });
    apiUpdateOrder(orderForCancel.id, { status: "Cancelled" }).catch(() => toast.error("Failed to save"));
    toast.success("Order cancelled", { description: orderForCancel.orderId || orderForCancel.id });
    setOrderForCancel(null);
    onBack();
  };

  const applyStepAndAdvance = async (o: Order, newStatus: string, stepData: Partial<OrderFlowStepData>) => {
    const orderType = o.type === "Sell" ? "sell" : "buy";
    const stepLabels = orderType === "buy" ? [...BUY_FLOW_STEP_LABELS] : [...SELL_FLOW_STEP_LABELS];
    const statusForStore =
      orderType === "buy" && (newStatus === "Completed" || newStatus === "Order Completed")
        ? "Order Completed"
        : newStatus;
    const flowSteps = buildFlowStepsFromStatus(stepLabels, statusForStore);
    const updated: Order = {
      ...o,
      status: statusForStore,
      flowSteps,
      flowStepData: { ...(o.flowStepData ?? {}), ...stepData },
    };
    dispatch({ type: "UPDATE_ORDER", payload: updated });
    try {
      await apiUpdateOrder(o.id, { status: statusForStore, flowSteps, flowStepData: updated.flowStepData });
      return true;
    } catch {
      return false;
    }
  };

  const handlePriceConfirmedSubmit = async () => {
    if (!order) return;
    if (isSubmitting) return;
    const syncedFinal =
      type === "buy" && buyPriceSyncActive && priceBreakdownMath && !priceBreakdownMath.shippingError && priceBreakdownMath.lineSub != null
        ? priceBreakdownMath.totalFormatted
        : "";
    const finalAmount = (syncedFinal || priceConfirmedFinalAmount.trim()).trim();
    if (!finalAmount) {
      toast.error("Enter final amount");
      return;
    }
    const confirmedAt = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    setIsSubmitting(true);
    try {
      const ok = await applyStepAndAdvance(order, "Price Confirmed", {
        priceConfirmed: {
          finalAmount,
          currency: order.currency,
          confirmedAt,
          note: priceConfirmedNote.trim() || undefined,
        },
      });
      if (!ok) {
        toast.error("Failed to advance order. Please try again.");
        return;
      }
      toast.success("Price confirmed", { description: `Final amount: ${hidePriceAmounts() ? "—" : finalAmount} ${order.currency}` });
      setStepDialog(null);
      setPriceConfirmedFinalAmount("");
      setPriceConfirmedNote("");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePaymentInitiatedSubmit = async () => {
    if (!order) return;
    if (isSubmitting) return;
    const initiatedAt = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    setIsSubmitting(true);
    try {
      const ok = await applyStepAndAdvance(order, "Payment Initiated", {
        paymentInitiated: {
          method: paymentMethod,
          reference: paymentReference.trim() || undefined,
          initiatedAt,
          note: paymentNote.trim() || undefined,
        },
      });
      if (!ok) {
        toast.error("Failed to advance order. Please try again.");
        return;
      }
      toast.success("Payment initiated", { description: paymentMethod });
      setStepDialog(null);
      setPaymentReference("");
      setPaymentNote("");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMarkBuyOrderCompleted = async () => {
    if (!order || type !== "buy") return;
    if (isSubmitting) return;
    const hasPayment =
      Boolean(String(order.paymentReceivedAt ?? "").trim()) || paymentReceivedFromOrder;
    if (!hasPayment) {
      toast.error("Mark payment as received before completing the order.");
      return;
    }
    const nowIso = new Date().toISOString();
    const completedAtLabel = new Date().toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    setIsSubmitting(true);
    try {
      const stepLabels = [...BUY_FLOW_STEP_LABELS];
      const flowSteps = buildFlowStepsFromStatus(stepLabels, "Order Completed");
      const flowStepData = {
        ...(order.flowStepData ?? {}),
        orderCompleted: {
          completedAt: completedAtLabel,
          note: orderCompletedNote.trim() || undefined,
        },
      };
      const updated: Order = {
        ...order,
        status: "Order Completed",
        flowSteps,
        flowStepData,
        completedAt: nowIso,
        completedBy: currentAdminName,
      };
      dispatch({ type: "UPDATE_ORDER", payload: updated });
      await apiUpdateOrder(order.id, {
        status: "Order Completed",
        flowSteps,
        flowStepData,
        completedAt: nowIso,
        completedBy: currentAdminName,
      } as Record<string, unknown>);
      toast.success("Order marked as completed", { description: order.orderId || order.id });
    } catch {
      toast.error("Failed to mark order completed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOrderCompletedSubmit = async () => {
    if (!order) return;
    if (isSubmitting) return;
    if (!paymentReceivedAt && !String(order.paymentReceivedAt ?? "").trim()) {
      toast.error("Mark payment as received before completing order.");
      return;
    }
    if (!logistics?.trackingUrl) {
      toast.warning("Logistics not saved. Order will complete but tracking cannot be sent to user.");
    }
    const completedAt = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    setIsSubmitting(true);
    try {
      const ok = await applyStepAndAdvance(order, "Completed", {
        orderCompleted: { completedAt, note: orderCompletedNote.trim() || undefined },
      });
      if (!ok) {
        toast.error("Failed to advance order. Please try again.");
        return;
      }
      toast.success("Order completed", { description: order.orderId || order.id });
      setStepDialog(null);
      setOrderCompletedNote("");
    } finally {
      setIsSubmitting(false);
    }
  };

  const flowStepsForPipeline = getFlowStepsForDisplay(order, type);
  const currentStepIndex = flowStepsForPipeline.findIndex((s) => s.active);
  const isLastStep = currentStepIndex < 0 || currentStepIndex >= flowStepsForPipeline.length - 1;
  const nextHeaderStepLabel = flowStepsForPipeline[currentStepIndex + 1]?.label;
  const showCompleteNextStepButton =
    order.status !== "Cancelled" &&
    !isLastStep &&
    order.status !== "Price Confirmed" &&
    !(type === "buy" && nextHeaderStepLabel === "Order Completed");
  const nextStepAction = async () => {
    if (!order || isAdvancingStep || order.status === "Cancelled" || isLastStep) return;
    const nextStepLabel = flowStepsForPipeline[currentStepIndex + 1]?.label;
    if (!nextStepLabel) return;
    if (type === "buy" && nextStepLabel === "Order Completed") {
      toast.info("Use Mark Order Completed on step 8 to update status and close the order.");
      return;
    }
    const nextStatus = nextStepLabel === "Order Completed" ? "Completed" : nextStepLabel;
    setIsAdvancingStep(true);
    try {
      const ok = await applyStepAndAdvance(order, nextStatus, {});
      if (!ok) {
        toast.error("Failed to advance order. Please try again.");
        return;
      }
      toast.success(`Order moved to ${nextStepLabel}`);
    } catch {
      toast.error("Failed to advance order. Please try again.");
    } finally {
      setIsAdvancingStep(false);
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-5xl mx-auto px-4">
      {/* Breadcrumbs */}
      <Breadcrumb className="mb-2">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <button
                type="button"
                onClick={onBack}
                className="text-xs font-medium text-muted-foreground hover:text-emerald-600 transition-colors"
              >
                {listLabel}
              </button>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage className="text-xs font-medium text-slate-900 dark:text-white">
              {order.orderId || order.id}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      {/* Header - Order summary (card style, consistent with dashboard) */}
      <Card className="border border-slate-200 dark:border-slate-700 shadow-sm">
        <CardContent className="p-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold text-slate-900 dark:text-white">{order.orderId || order.id}</h1>
                <Badge className={getOrderStatusColor(order.status)}>{order.status}</Badge>
                <Badge variant="outline" className={type === "sell" ? "bg-amber-50 text-amber-700 dark:bg-amber-900/20 dark:text-amber-400" : "bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-400"}>
                  {type === "sell" ? "Sell" : "Buy"}
                </Badge>
                {order.contactVerified && (
                  <Badge variant="outline" className="border-emerald-500 text-emerald-700 dark:text-emerald-400">Contact verified</Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground mt-1 truncate">
                {getRegistryUserName(state.registryUsers, order.userId)} · {order.createdAt} · {order.mineral} · {order.qty} {order.unit}
              </p>
              {totalDueValue && totalDueValue !== "—" && (
                <p className="text-sm font-medium text-emerald-600 dark:text-emerald-400 mt-1">
                  Total due: {totalDueValue}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 shrink-0">
              {showCompleteNextStepButton && (
                <Button size="default" className="bg-emerald-600 hover:bg-emerald-700" onClick={nextStepAction} disabled={isSubmitting || isAdvancingStep || !canCompleteNextStep}>
                  {isAdvancingStep ? "Advancing..." : "Complete Next Step →"}
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => { setOrderForStatus(order); setNewStatus(order.status); }}>
                <RefreshCw className="h-4 w-4 mr-2" />
                Update Status
              </Button>
              {order.status !== "Cancelled" && (
                <Button variant="outline" size="sm" className="text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20" onClick={() => setOrderForCancel(order)}>
                  <Ban className="h-4 w-4 mr-2" />
                  Cancel Order
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabs: Order progress, Detail, Financial, Activity (controlled so step cards can switch tab) */}
      <Tabs value={activeDetailTab} onValueChange={setActiveDetailTab} className="w-full">
        <TabsList className="h-10 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1 gap-1 rounded-lg w-auto">
          <TabsTrigger value="detail" className="rounded-md text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400 gap-2">
            <Gem className="h-4 w-4" /> Order detail
          </TabsTrigger>
          <TabsTrigger value="progress" className="rounded-md text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400 gap-2">
            <ListOrdered className="h-4 w-4" /> Order progress
          </TabsTrigger>
          <TabsTrigger value="transaction" className="rounded-md text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400 gap-2">
            <CreditCard className="h-4 w-4" /> Financial & transaction
          </TabsTrigger>
          <TabsTrigger value="activity" className="rounded-md text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400 gap-2">
            <MessageSquare className="h-4 w-4" /> Activity & docs
          </TabsTrigger>
          <TabsTrigger value="logistics" className="rounded-md text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400 gap-2">
            <Truck className="h-4 w-4" /> Logistics
          </TabsTrigger>
        </TabsList>

        <div className="mt-4 space-y-6">
          <TabsContent value="progress" className="mt-0 space-y-6">
            {/* Progress summary – same pattern as Sell Management Orders tab */}
            <Card className="border-none shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold text-slate-900 dark:text-white">Order progress</CardTitle>
                <CardDescription className="text-xs">Current step for this order. Full pipeline is in Orders & Settlements.</CardDescription>
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  {flowStepsForPipeline.map((s, i) => (
                    <span
                      key={s.label}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
                        s.completed ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" : s.active ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {s.completed ? "✓" : i + 1} {s.label}
                    </span>
                  ))}
                </div>
              </CardHeader>
            </Card>

            {/* Step detail cards – clickable, navigate to related tab or dashboard section */}
            <div className="flex flex-col gap-4">
            {flowStepsForPipeline.map((s, i) => {
              const registryUser = order.userId ? state.registryUsers.find((u) => u.id === order.userId) : null;
              const contactName = order.contactInfo?.name ?? registryUser?.name ?? "—";
              const contactPhone = order.contactInfo?.phone ?? registryUser?.phone ?? "—";
              const contactEmail = order.contactInfo?.email ?? registryUser?.email ?? "—";
              const orderCallHistory = state.callHistory
                .filter((e) => e.orderId === order.id)
                .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
              const hasMoreContactAttempts = orderCallHistory.length > 3;
              const visibleContactAttempts = isContactHistoryExpanded
                ? orderCallHistory
                : orderCallHistory.slice(0, 3);
              const isPriceConfirmedCard = s.label === "Price Confirmed";
              const isPriceConfirmedComplete = isPriceConfirmedCard ? isPriceBreakdownSaved : s.completed;
              const isTrackingSentStepDone =
                s.label === "Tracking Sent" && (trackingSentForFlow || trackingSent);
              const stepBadge =
                isPriceConfirmedComplete || s.completed || isTrackingSentStepDone
                  ? "Completed"
                  : s.active
                    ? "Current"
                    : "Pending";
              const handleStepClick = () => {
                if (s.label === "Order Submitted") setActiveDetailTab("detail");
                else if (s.label === "Awaiting Team Contact") onNavigateToEnquiries?.(order.userId);
                else if (s.label === "Sample Test Required") onNavigateToOrders?.(relatedTx?.id, "testing");
                else if (s.label === "Price Confirmed" || s.label === "Payment Initiated" || s.label === "Payment Received") setActiveDetailTab("transaction");
                else if (s.label === "Logistics Confirmed" || s.label === "Tracking Sent") {
                  if (onNavigateToLogistics) onNavigateToLogistics(order.id);
                  else setActiveDetailTab("logistics");
                }
                else if (s.label === "Order Completed") setActiveDetailTab("activity");
              };
              const goToLabel =
                s.label === "Order Submitted" ? "Go to Order detail" :
                s.label === "Awaiting Team Contact" ? "Go to Enquiry & Support" :
                s.label === "Sample Test Required" ? "Go to Orders & Settlements → Testing & Docs" :
                s.label === "Price Confirmed" || s.label === "Payment Initiated" || s.label === "Payment Received" ? "Go to Financial & transaction" :
                s.label === "Logistics Confirmed" || s.label === "Tracking Sent" ? "Go to Logistics" :
                s.label === "Order Completed" ? "Go to Activity & docs" : null;
              return (
                <Card
                  key={s.label}
                  role="button"
                  tabIndex={0}
                  className={`p-4 border-none shadow-sm cursor-pointer transition-all hover:shadow-md hover:ring-2 hover:ring-emerald-400/30 dark:hover:ring-emerald-500/20 ${s.active ? "ring-2 ring-amber-400/50 dark:ring-amber-500/30 ring-offset-2 dark:ring-offset-slate-900" : ""}`}
                  onClick={(e) => { e.preventDefault(); handleStepClick(); }}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleStepClick(); } }}
                >
                  <CardHeader className="p-0 pb-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        <span className="flex items-center justify-center w-7 h-7 rounded-lg text-xs font-semibold shrink-0 bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300">
                          {s.completed ? "✓" : i + 1}
                        </span>
                        {s.label}
                      </CardTitle>
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary" className={isPriceConfirmedComplete ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border-0" : s.active ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-0" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-0"}>
                          {stepBadge}
                        </Badge>
                        {goToLabel && (
                          <span
                            className={`text-xs font-medium flex items-center gap-0.5 ${
                              s.label === "Order Submitted"
                                ? "text-slate-900 dark:text-slate-100"
                                : "text-emerald-600 dark:text-emerald-400"
                            }`}
                          >
                            {goToLabel}
                            <ChevronRight className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 p-0">
                    {s.label === "Order Submitted" && (
                      <>
                        <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                          <div>
                            <Label className="text-xs text-muted-foreground">Order ID</Label>
                            <p className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">{order.orderId || order.id}</p>
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Created</Label>
                            <p className="font-medium text-sm">{order.createdAt}</p>
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">User</Label>
                            <p className="font-medium text-sm">{getRegistryUserName(state.registryUsers, order.userId)}</p>
                            {order.userId && <p className="font-mono text-xs text-muted-foreground">{order.userId}</p>}
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Phone</Label>
                            <p className="font-medium text-sm">{contactPhone}</p>
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Email</Label>
                            <UserEmailLink email={contactEmail} className="font-medium text-sm" />
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Mineral / Qty</Label>
                            <p className="font-medium text-sm">{order.mineral} · {order.qty} {order.unit}</p>
                          </div>
                          {!hidePriceAmounts() && (
                            <div>
                              <Label className="text-xs text-muted-foreground">Amount</Label>
                              <p className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                                {totalDueValue || "—"}
                              </p>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                    {s.label === "Awaiting Team Contact" && (
                      <>
                        <div className="mt-2">
                          <CardDescription className="text-xs mb-3">
                            Contact the buyer and log all attempts below.
                          </CardDescription>
                        </div>
                        {(order.contactVerified || scheduledCallForOrder?.verified) && (
                          <div className="mt-3 mb-4">
                            <Badge variant="outline" className="border-emerald-500 text-emerald-700 dark:text-emerald-400">
                              <CheckCircle className="h-3.5 w-3.5 mr-1" /> Verified
                            </Badge>
                          </div>
                        )}
                        <div className="mt-2">
                          <div className="grid grid-cols-2 gap-x-8 gap-y-3 mb-4">
                            <div>
                              <Label className="text-xs text-muted-foreground uppercase tracking-wide mb-0.5">Name</Label>
                              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{contactName}</p>
                            </div>
                            <div>
                              <Label className="text-xs text-muted-foreground uppercase tracking-wide mb-0.5">Phone</Label>
                              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{contactPhone}</p>
                            </div>
                            <div>
                              <Label className="text-xs text-muted-foreground uppercase tracking-wide mb-0.5">Email</Label>
                              <UserEmailLink email={contactEmail} className="text-sm font-semibold text-slate-900 dark:text-slate-100" />
                            </div>
                            {(order.contactInfo?.companyName ?? registryUser?.role) && (
                              <div>
                                <Label className="text-xs text-muted-foreground uppercase tracking-wide mb-0.5">Company / Role</Label>
                                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{order.contactInfo?.companyName ?? registryUser?.role ?? "—"}</p>
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2 py-4 border-t border-b border-slate-200 dark:border-slate-700">
                          {contactPhone && contactPhone !== "—" && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="gap-2"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                onNavigateToCallHistory?.({ orderId: order.id });
                              }}
                            >
                              <Phone className="h-4 w-4" />
                              Log Call
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="gap-2"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              onNavigateToCallHistory?.({ orderId: order.id });
                            }}
                          >
                            <Mail className="h-4 w-4" />
                            Log Email
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="gap-2"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              onNavigateToCallHistory?.({ orderId: order.id });
                            }}
                          >
                            <FileText className="h-4 w-4" />
                            Add Note
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="gap-2"
                            disabled={!onNavigateToEnquiries}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              onNavigateToEnquiries?.(order.userId, order.id);
                            }}
                          >
                            <MessageSquare className="h-4 w-4" />
                            Go to Chat
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setOrderForStatus(order);
                              setNewStatus(type === "buy" ? "Price Confirmed" : "Sample Test Required");
                            }}
                          >
                            <CheckCircle className="h-4 w-4" />
                            Mark Contact Done
                          </Button>
                        </div>
                        {state.callHistory.some((e) => e.orderId === order.id && e.note?.includes("Callback requested")) && (
                          <div className="mt-4 p-3 rounded-lg bg-amber-50 border border-amber-200 dark:bg-amber-900/20 dark:border-amber-800">
                            <div className="flex items-start gap-2">
                              <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                              <div className="text-sm text-amber-800 dark:text-amber-200">
                                <p className="font-medium">Pending callback request</p>
                                <p className="text-xs mt-1">User requested callback. Log the callback attempt below.</p>
                              </div>
                            </div>
                          </div>
                        )}
                        {orderCallHistory.length > 0 && (
                          <div className="mt-4 space-y-3">
                            <p className="text-xs text-muted-foreground uppercase tracking-wide">
                              Contact History ({orderCallHistory.length} attempts)
                            </p>
                            <div
                              className={`space-y-3 overflow-hidden transition-all duration-300 ease-in-out ${
                                isContactHistoryExpanded ? "max-h-[4000px]" : "max-h-[560px]"
                              }`}
                            >
                            {visibleContactAttempts.map((entry, index) => (
                              <div key={entry.id}
                                className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                                <div className="flex items-center justify-between px-3 py-2 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-medium text-slate-500">
                                      Attempt {index + 1}
                                    </span>
                                    {entry.type === "call" ? (
                                      <Phone className="h-3 w-3 text-slate-500" />
                                    ) : (
                                      <Mail className="h-3 w-3 text-slate-500" />
                                    )}
                                    <span className="text-xs text-muted-foreground">
                                      {new Date(entry.at).toLocaleString("en-GB", {
                                        day: "numeric", month: "short", year: "numeric",
                                        hour: "2-digit", minute: "2-digit"
                                      })}
                                    </span>
                                  </div>
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                                    entry.status === "verified"
                                      ? "bg-emerald-100 text-emerald-700"
                                      : "bg-slate-100 text-slate-600"
                                  }`}>
                                    {entry.status === "verified" ? "✓ Verified" : "Pending"}
                                  </span>
                                </div>
                                <div className="px-3 py-3 space-y-2">
                                  {entry.note && (
                                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                                      <span className="font-medium text-slate-500 uppercase text-xs tracking-wide">Note: </span>
                                      {entry.note}
                                    </p>
                                  )}
                                  {entry.conversationScenario && (
                                    <p
                                      className="text-xs text-slate-600 dark:text-slate-400 font-mono bg-slate-50 dark:bg-slate-800 rounded px-2 py-1.5 mt-1"
                                      style={{
                                        wordBreak: "break-all",
                                        overflowWrap: "anywhere",
                                        whiteSpace: "pre-wrap",
                                        maxWidth: "100%"
                                      }}
                                    >
                                      {entry.conversationScenario}
                                    </p>
                                  )}
                                  {entry.callRecordingUrl && (
                                    <div className="pt-1">
                                      <audio controls src={entry.callRecordingUrl}
                                        className="h-7 mt-1"
                                        style={{ maxWidth: "280px" }}
                                      />
                                    </div>
                                  )}
                                  {!entry.note && !entry.conversationScenario && (
                                    <p className="text-xs text-muted-foreground italic">No notes added.</p>
                                  )}
                                </div>
                              </div>
                            ))}
                            </div>
                            {hasMoreContactAttempts && (
                              <button
                                type="button"
                                className="text-xs text-emerald-600 hover:underline"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setIsContactHistoryExpanded((prev) => !prev);
                                }}
                              >
                                {isContactHistoryExpanded ? "Show Less" : "Show More"}
                              </button>
                            )}
                          </div>
                        )}

                        {orderCallHistory.length === 0 && (
                          <div className="mt-4 py-4 text-center">
                            <p className="text-xs text-muted-foreground italic">
                              No contact attempts yet. Use the buttons above to log your first attempt.
                            </p>
                          </div>
                        )}

                        {orderCallHistory.length > 0 && (
                          <button
                            type="button"
                            onClick={() => onNavigateToCallHistory?.({ orderId: order.id })}
                            className="mt-2 text-xs text-emerald-600 hover:underline"
                          >
                            View full call history →
                          </button>
                        )}
                      </>
                    )}
                    {s.label === "Sample Test Required" && (
                      <>
                        <CardDescription className="text-xs flex items-center gap-1.5">
                          <FlaskConical className="h-3.5 w-3.5" />
                          Testing & certification (Sell flow). Document upload, testing quantity, lab and result. Click card or &quot;Upload documents&quot; to open the Testing page in Orders & Settlements.
                        </CardDescription>
                        <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                          <div>
                            <Label className="text-xs text-muted-foreground">Testing quantity</Label>
                            <p className="font-medium text-sm">{order.qty} {order.unit}</p>
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Lab</Label>
                            <p className="font-medium text-sm">{order.testingLab ?? "—"}</p>
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Result summary</Label>
                            <p className="font-medium text-sm">{order.testingResultSummary ?? "—"}</p>
                          </div>
                          {order.testingReportReceivedAt && (
                            <div>
                              <Label className="text-xs text-muted-foreground">Report received</Label>
                              <p className="font-medium text-sm">{order.testingReportReceivedAt}</p>
                            </div>
                          )}
                        </div>
                        {order.testingReqs && order.testingReqs.length > 0 && (
                          <div className="pt-3 border-t border-slate-200 dark:border-slate-700">
                            <Label className="text-xs text-muted-foreground">Document upload / requirements</Label>
                            <ul className="mt-1.5 space-y-1.5">
                              {order.testingReqs.map((req, i) => (
                                <li key={i} className="flex items-center justify-between text-sm">
                                  <span className="font-medium text-slate-900 dark:text-slate-100">{req.label}</span>
                                  <Badge
                                    variant="secondary"
                                    className={req.status === "Uploaded" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border-0 text-xs" : "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-0 text-xs"}
                                  >
                                    {req.status}
                                  </Badge>
                                </li>
                              ))}
                            </ul>
                            <Button
                              type="button"
                              size="sm"
                              variant="default"
                              className="mt-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                              onClick={(e) => { e.stopPropagation(); relatedTx ? onNavigateToOrders?.(relatedTx.id, "testing") : (setActiveDetailTab("transaction"), setTimeout(() => document.getElementById("testing-docs-card")?.scrollIntoView({ behavior: "smooth" }), 100)); }}
                            >
                              <Upload className="h-3.5 w-3.5 mr-1.5" />
                              Upload documents
                            </Button>
                            <p className="text-xs text-muted-foreground mt-1.5">Opens Orders & Settlements → Testing & Docs.</p>
                          </div>
                        )}
                        {(!order.testingReqs || order.testingReqs.length === 0) && (
                          <div className="pt-3 border-t border-slate-200 dark:border-slate-700">
                            <Label className="text-xs text-muted-foreground">Document upload / requirements</Label>
                            <p className="text-sm text-muted-foreground mt-1">No requirements yet. Add document types and upload files on the Testing page in Orders & Settlements.</p>
                            <Button
                              type="button"
                              size="sm"
                              variant="default"
                              className="mt-2 bg-emerald-600 hover:bg-emerald-700 text-white"
                              onClick={(e) => { e.stopPropagation(); relatedTx ? onNavigateToOrders?.(relatedTx.id, "testing") : (setActiveDetailTab("transaction"), setTimeout(() => document.getElementById("testing-docs-card")?.scrollIntoView({ behavior: "smooth" }), 100)); }}
                            >
                              <Upload className="h-3.5 w-3.5 mr-1.5" />
                              Go to Testing page
                            </Button>
                          </div>
                        )}
                      </>
                    )}
                    {s.label === "Price Confirmed" && (
                     <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                        <CardDescription className="text-xs flex items-center gap-1.5">
                          <DollarSign className="h-3.5 w-3.5" />
                          {buyPriceSyncActive
                            ? "Line subtotal = quantity × Buy Management unit price. Tax, transport, and platform fees are added; total updates live. Same breakdown appears in Financial & transaction and User Management."
                            : "Enter price breakdown below. Same details appear in Financial & transaction tab."}
                        </CardDescription>
                        {confirmedTotalDueStrip && <div className="mb-3">{confirmedTotalDueStrip}</div>}
                        {buyPriceSyncActive && buyCatalogPricing && (
                          <div className="rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50/90 dark:bg-emerald-900/25 p-3 text-xs space-y-1">
                            <p className="font-semibold text-emerald-900 dark:text-emerald-100">Buy Management (source of truth)</p>
                            <p className="text-slate-700 dark:text-slate-300">
                              Unit price:{" "}
                              {buyCatalogPricing.unitPrice != null
                                ? formatOrderMoney(buyCatalogPricing.unitPrice, priceBreakdownMath?.cur ?? order.currency)
                                : "—"}{" "}
                              × Quantity: {buyCatalogPricing.quantity ?? "—"} {order.unit}
                            </p>
                          </div>
                        )}
                        {BUY_PRICE_SYNC_FROM_CATALOG && order.type === "Buy" && !buyPriceSyncActive && !buyCatalogPricing?.catalogMineral && (
                          <p className="text-xs text-amber-800 dark:text-amber-200 rounded-md border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-2">
                            No catalog mineral matches &quot;{order.mineral}&quot;. Use manual subtotal/total, or align the order mineral name with Buy Management.
                          </p>
                        )}
                        {priceBreakdownMath?.shippingError && (
                          <p className="text-xs text-destructive font-medium">Secure Transport must be a valid non-negative number (enter 0 if none).</p>
                        )}
                        {buyPriceSyncActive &&
                          order.orderSummary?.total &&
                          priceBreakdownMath &&
                          parseMoneyInputToNumber(order.orderSummary.total) != null &&
                          Math.abs((parseMoneyInputToNumber(order.orderSummary.total) ?? 0) - priceBreakdownMath.total) > 0.02 && (
                            <p className="text-xs text-amber-800 dark:text-amber-200 rounded-md border border-amber-200 p-2">
                              Saved total differs from the current calculation. Save breakdown again to sync, or adjust tax / transport / fees.
                            </p>
                          )}
                        <div className="space-y-3 text-sm">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <Label className="text-sm text-gray-600">Subtotal (qty × unit)</Label>
                              {buyPriceSyncActive ? (
                                <div className="w-full border rounded px-3 py-2 mt-1 font-mono text-sm font-medium text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/80">
                                  {priceBreakdownMath?.lineFormatted || "—"}
                                </div>
                              ) : (
                                <Input
                                  value={priceSubtotal}
                                onChange={(e) => { setPriceSubtotal(e.target.value); markPriceBreakdownDirty(); }}
                                  className="w-full border rounded px-3 py-2 mt-1"
                                  placeholder="e.g. 975"
                                />
                              )}
                            </div>
                            <div>
                              <Label className="text-sm text-gray-600">Currency</Label>
                              <Select value={priceCurrency} onValueChange={(value) => { setPriceCurrency(value); markPriceBreakdownDirty(); }}>
                                <SelectTrigger className="w-full border rounded px-3 py-2 mt-1">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="USD">USD</SelectItem>
                                  <SelectItem value="EUR">EUR</SelectItem>
                                  <SelectItem value="GBP">GBP</SelectItem>
                                  <SelectItem value="INR">INR</SelectItem>
                                  <SelectItem value="AED">AED</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>

                            <div>
                              <div className="flex items-center justify-between mb-1">
                                <Label className="text-sm text-gray-600">Secure Transport</Label>
                                <button
                                  type="button"
                                  onClick={() => onNavigateToLogistics?.(order.id)}
                                  className="text-xs text-blue-500 hover:underline cursor-pointer"
                                >
                                  Enter in Logistics →
                                </button>
                              </div>
                              <Input
                                value={priceShippingCost}
                                onChange={(e) => {
                                  if (!priceShippingCostTouched) setPriceShippingCostTouched(true);
                                  if (priceShippingCostAutoFilled) setPriceShippingCostAutoFilled(false);
                                  setPriceShippingCost(e.target.value);
                                  markPriceBreakdownDirty();
                                }}
                                className="w-full border rounded px-3 py-2"
                                placeholder="e.g. 1200"
                              />
                              {priceShippingCostAutoFilled && (
                                <p className="text-[11px] text-muted-foreground mt-1">
                                  Auto-filled from logistics record. You can edit this.
                                </p>
                              )}
                              {isShippingManuallyEdited && logistics?.shippingAmount && (
                                <p className="text-[11px] text-muted-foreground mt-1">
                                  Saved value differs from logistics amount ({logistics.shippingAmount}).
                                </p>
                              )}
                              {showTransportChangedWarning && (
                                <div className="flex items-center gap-2 text-amber-600 text-xs mt-1">
                                  <AlertCircle className="w-3 h-3" />
                                  Transport cost updated. Re-save price breakdown to apply changes.
                                </div>
                              )}
                            </div>
                            <div>
                              <Label className="text-sm text-gray-600">Insurance</Label>
                              <Input
                                value={priceInsurance}
                                onChange={(e) => { setPriceInsurance(e.target.value); markPriceBreakdownDirty(); }}
                                className="w-full border rounded px-3 py-2 mt-1"
                                placeholder="e.g. 250"
                              />
                            </div>
                            <div>
                              <Label className="text-sm text-gray-600">Tax</Label>
                              <Input
                                value={priceTax}
                                onChange={(e) => { setPriceTax(e.target.value); markPriceBreakdownDirty(); }}
                                className="w-full border rounded px-3 py-2 mt-1"
                                placeholder="0 or $0"
                              />
                            </div>

                            <div>
                              <Label className="text-sm text-gray-600">Platform fee $</Label>
                              <Input
                                value={pricePlatformFee}
                                onChange={(e) => { setPricePlatformFee(e.target.value); markPriceBreakdownDirty(); }}
                                className="w-full border rounded px-3 py-2 mt-1"
                                placeholder="e.g. $500"
                              />
                            </div>
                            <div>
                              <Label className="text-sm text-gray-600">Platform fee %</Label>
                              <Input
                                value={pricePlatformFeePercent}
                                onChange={(e) => { setPricePlatformFeePercent(e.target.value); markPriceBreakdownDirty(); }}
                                className="w-full border rounded px-3 py-2 mt-1"
                                placeholder="e.g. 1"
                              />
                            </div>
                          </div>

                          <div className="mt-2">
                            <Label className="text-sm text-gray-600">Total due (calculated)</Label>
                            <div className="w-full border rounded px-3 py-2 mt-1 bg-gray-50 text-green-600 font-semibold">
                              {priceBreakdownMath?.totalFormatted ?? "—"}
                            </div>
                          </div>
                          {hasPriceBreakdownSavedOnce && !isPriceBreakdownSaved && (
                            <p className="text-xs text-amber-600">You have unsaved changes</p>
                          )}
                          <div className="flex justify-start pt-1">
                          <Button
                            type="button"
                            size="sm"
                            className="bg-emerald-600 hover:bg-emerald-700 w-auto px-6"
                            disabled={
                              isSubmitting ||
                              priceBreakdownSaving ||
                              !priceBreakdownMath ||
                              priceBreakdownMath.shippingError ||
                              parseMoneyInputToNumber(priceShippingCost) === null ||
                              !validatePriceBreakdownRequired(false) ||
                              (buyPriceSyncActive
                                ? priceBreakdownMath.lineSub == null
                                : !priceSubtotal.trim() || !priceTotal.trim())
                            }
                            onClick={async (e) => {
                              e.stopPropagation();
                              if (!order || !priceBreakdownMath) return;
                              if (!validatePriceBreakdownRequired(true)) {
                                return;
                              }
                              const ship = parseMoneyInputToNumber(priceShippingCost);
                              if (ship === null) {
                                toast.error("Invalid Secure Transport", { description: "Use a non-negative number (0 allowed)." });
                                return;
                              }
                              const taxN = parseMoneyInputToNumber(priceTax);
                              if (String(priceTax).trim() !== "" && taxN === null) {
                                toast.error("Invalid tax amount");
                                return;
                              }
                              const insuranceN = parseMoneyInputToNumber(priceInsurance);
                              if (insuranceN === null) {
                                toast.error("Invalid insurance amount");
                                return;
                              }
                              const pfPctRaw = pricePlatformFeePercent.trim();
                              const pfPct = pfPctRaw ? parseMoneyInputToNumber(pfPctRaw) : null;
                              if (pfPct === null) {
                                toast.error("Invalid platform fee %");
                                return;
                              }
                              const pfFlatRaw = pricePlatformFee.trim();
                              const pfFlat = pfFlatRaw ? parseMoneyInputToNumber(pfFlatRaw) : null;
                              if (pfFlat === null) {
                                toast.error("Invalid platform fee amount");
                                return;
                              }
                              setPriceBreakdownSaving(true);
                              setIsSubmitting(true);
                              setShowTransportChangedWarning(false);
                              const subtotalStr = buyPriceSyncActive
                                ? priceBreakdownMath.lineFormatted
                                : priceSubtotal.trim();
                              const totalStr = buyPriceSyncActive ? priceBreakdownMath.totalFormatted : priceTotal.trim();
                              const calculatedTotal =
                                parseMoneyInputToNumber(totalStr) ??
                                priceBreakdownMath.total;
                              const nowIso = new Date().toISOString();
                              const orderSummary = {
                                subtotal: subtotalStr,
                                tax: priceTax.trim() || undefined,
                                shippingCost: priceShippingCost.trim(),
                                insurance: priceInsurance.trim() !== "" ? priceInsurance.trim() : undefined,
                                platformFee: pricePlatformFee.trim() || undefined,
                                platformFeePercent: pfPct != null ? pfPct : undefined,
                                total: totalStr,
                                currency: priceCurrency.trim() || "USD",
                              };
                              const priceBreakdown = {
                                subtotal: parseMoneyInputToNumber(priceSubtotal) ?? 0,
                                tax: parseMoneyInputToNumber(priceTax) ?? 0,
                                transportCost: parseMoneyInputToNumber(priceShippingCost) ?? 0,
                                insurance: parseMoneyInputToNumber(priceInsurance) ?? 0,
                                platformFee: parseMoneyInputToNumber(pricePlatformFee) ?? 0,
                                platformFeePercent: parseMoneyInputToNumber(pricePlatformFeePercent) ?? 0,
                                totalDue: calculatedTotal,
                                savedAt: nowIso,
                              };
                              const priceConfirmedFlow: OrderFlowStepData = {
                                ...(order.flowStepData ?? {}),
                                priceConfirmed: {
                                  finalAmount: totalStr,
                                  currency: priceCurrency.trim() || "USD",
                                  confirmedAt: nowIso,
                                },
                              };
                              try {
                                const updated = await apiUpdateOrder(order.id, {
                                  finalAmount: totalStr,
                                  currency: priceCurrency.trim() || "USD",
                                  orderSummary,
                                  priceBreakdown: priceBreakdown as any,
                                  flowStepData: priceConfirmedFlow,
                                });
                                const storeOrder = apiOrderToStore(updated);
                                const merged: Order = {
                                  ...order,
                                  ...storeOrder,
                                  finalAmount: (storeOrder as any).finalAmount ?? totalStr,
                                  currency: (storeOrder as any).currency ?? (priceCurrency.trim() || "USD"),
                                  orderSummary: (storeOrder.orderSummary ?? orderSummary) as Order["orderSummary"],
                                  priceBreakdown: ((storeOrder as any).priceBreakdown ?? priceBreakdown) as Order["priceBreakdown"],
                                  flowStepData: (storeOrder.flowStepData ?? priceConfirmedFlow) as OrderFlowStepData,
                                };
                                dispatch({ type: "UPDATE_ORDER", payload: merged });
                                if (relatedTx) {
                                  try {
                                    await apiUpdateTransaction(relatedTx.id, {
                                      finalAmount: totalStr,
                                      currency: priceCurrency.trim() || "USD",
                                      status: "Price Confirmed",
                                      updatedAt: nowIso,
                                    });
                                    dispatch({
                                      type: "UPDATE_TRANSACTION",
                                      payload: {
                                        ...relatedTx,
                                        finalAmount: totalStr,
                                        currency: priceCurrency.trim() || "USD",
                                        status: "Price Confirmed",
                                      },
                                    });
                                  } catch {
                                    toast.error("Transaction sync failed", { description: "Order saved, but failed to sync transaction final amount." });
                                  }
                                }
                                setBreakdownSaved(true);
                                setIsPriceBreakdownSaved(true);
                                setHasPriceBreakdownSavedOnce(true);
                                setShowTransportChangedWarning(false);
                                setIsShippingManuallyEdited(false);
                                priceFormDirtyRef.current = false;
                                lastPriceHydrateKeyRef.current = `${order.id}:${nowIso}`;
                                if (order.status === "Price Confirmed" && !hasPriceBreakdownSavedOnce) {
                                  const advanced = await applyStepAndAdvance(order, "Payment Initiated", {});
                                  if (advanced) {
                                    toast.success("Price confirmed. Order moved to Payment Initiated.");
                                  } else {
                                    toast.error("Price saved but failed to advance order. Please use Update Status to proceed.");
                                  }
                                } else {
                                  toast.success("Price breakdown updated.");
                                }
                              } catch {
                                toast.error("Failed to save price breakdown");
                              } finally {
                                setPriceBreakdownSaving(false);
                                setIsSubmitting(false);
                              }
                            }}
                          >
                            {priceBreakdownSaving ? "Saving…" : "Save breakdown"}
                          </Button>
                          </div>
                        </div>
                      </div>
                    )}
                    {s.label === "Payment Initiated" && (
                      <>
                        <CardDescription className="text-xs flex items-center gap-1.5">
                          <CreditCard className="h-3.5 w-3.5" />
                          Payment setup and link dispatch.
                        </CardDescription>
                        {confirmedTotalDueStrip && <div className="mb-3">{confirmedTotalDueStrip}</div>}
                        <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm" onClick={(e) => e.stopPropagation()}>
                          <div>
                            <Label className="text-xs text-muted-foreground">Total Due</Label>
                            <p className="font-semibold text-sm text-emerald-600 dark:text-emerald-400">
                              {totalDueValue || "—"}
                            </p>
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Currency</Label>
                            <p className="font-medium text-sm">{paymentCurrency || "USD"}</p>
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Payment method</Label>
                            <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                              <SelectTrigger className="h-8 mt-1">
                                <SelectValue placeholder="Select payment method" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                                <SelectItem value="Wire Transfer">Wire Transfer</SelectItem>
                                <SelectItem value="Cash">Cash</SelectItem>
                                <SelectItem value="Cheque">Cheque</SelectItem>
                                <SelectItem value="Other">Other</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          {order.paymentTerms && (
                            <div>
                              <Label className="text-xs text-muted-foreground">Payment terms</Label>
                              <p className="font-medium text-sm">{order.paymentTerms}</p>
                            </div>
                          )}
                        </div>
                        <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-3" onClick={(e) => e.stopPropagation()}>
                          <Label className="text-xs text-muted-foreground">Send Payment Link</Label>
                          {hasPaymentMethodResendWarning && (
                            <div className="rounded-md border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/20 p-2 text-xs text-amber-700 dark:text-amber-300">
                              You already sent payment details via {lastPaymentSentMethod}. Sending again will create a new entry.
                            </div>
                          )}
                          {(order as any)?.paymentReceivedAt && (
                            <div className="rounded-md border border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/30 p-2 text-xs text-slate-600 dark:text-slate-300">
                              Payment already received. Resend is disabled.
                            </div>
                          )}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <Label className="text-xs text-muted-foreground">Channel</Label>
                              <Select value={paymentLinkChannel} onValueChange={setPaymentLinkChannel}>
                                <SelectTrigger className="h-8 mt-1">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="SMS">SMS</SelectItem>
                                  <SelectItem value="Email">Email</SelectItem>
                                  <SelectItem value="Notification">Notification</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            {paymentMethod === "Bank Transfer" && (
                              <>
                                <div>
                                  <Label className="text-xs text-muted-foreground">Account Name</Label>
                                  <Input value={bankAccountName} onChange={(e) => setBankAccountName(e.target.value)} className="mt-1" />
                                </div>
                                <div>
                                  <Label className="text-xs text-muted-foreground">Account Number</Label>
                                  <Input value={bankAccountNumber} onChange={(e) => setBankAccountNumber(e.target.value)} className="mt-1" />
                                </div>
                                <div>
                                  <Label className="text-xs text-muted-foreground">Bank Name</Label>
                                  <Input value={bankName} onChange={(e) => setBankName(e.target.value)} className="mt-1" />
                                </div>
                                <div>
                                  <Label className="text-xs text-muted-foreground">{isOrderInternational ? "SWIFT Code" : "IFSC Code"}</Label>
                                  <Input value={bankIfscOrSwift} onChange={(e) => setBankIfscOrSwift(e.target.value)} className="mt-1" />
                                </div>
                                <div>
                                  <Label className="text-xs text-muted-foreground">Branch Name (optional)</Label>
                                  <Input value={bankBranchName} onChange={(e) => setBankBranchName(e.target.value)} className="mt-1" />
                                </div>
                                <div>
                                  <Label className="text-xs text-muted-foreground">Reference / Note (optional)</Label>
                                  <Input value={bankReferenceNote} onChange={(e) => setBankReferenceNote(e.target.value)} className="mt-1" />
                                </div>
                              </>
                            )}
                            {paymentMethod === "Wire Transfer" && (
                              <>
                                <div>
                                  <Label className="text-xs text-muted-foreground">Bank Name</Label>
                                  <Input value={wireBankName} onChange={(e) => setWireBankName(e.target.value)} className="mt-1" />
                                </div>
                                <div>
                                  <Label className="text-xs text-muted-foreground">SWIFT / BIC Code</Label>
                                  <Input value={wireSwiftBic} onChange={(e) => setWireSwiftBic(e.target.value)} className="mt-1" />
                                </div>
                                <div>
                                  <Label className="text-xs text-muted-foreground">IBAN / Account Number</Label>
                                  <Input value={wireIbanOrAccount} onChange={(e) => setWireIbanOrAccount(e.target.value)} className="mt-1" />
                                </div>
                                <div>
                                  <Label className="text-xs text-muted-foreground">Routing Number (optional)</Label>
                                  <Input value={wireRoutingNumber} onChange={(e) => setWireRoutingNumber(e.target.value)} className="mt-1" />
                                </div>
                                <div>
                                  <Label className="text-xs text-muted-foreground">Beneficiary Name</Label>
                                  <Input value={wireBeneficiaryName} onChange={(e) => setWireBeneficiaryName(e.target.value)} className="mt-1" />
                                </div>
                                <div>
                                  <Label className="text-xs text-muted-foreground">Reference (optional)</Label>
                                  <Input value={wireReference} onChange={(e) => setWireReference(e.target.value)} className="mt-1" />
                                </div>
                              </>
                            )}
                            {paymentMethod === "Cash" && (
                              <div className="md:col-span-2">
                                <Label className="text-xs text-muted-foreground">Instructions (optional)</Label>
                                <Textarea
                                  value={cashInstructions}
                                  onChange={(e) => setCashInstructions(e.target.value)}
                                  className="mt-1 resize-none"
                                  rows={3}
                                  placeholder="e.g. Pay at office, ask for receipt"
                                />
                              </div>
                            )}
                            {paymentMethod === "Cheque" && (
                              <>
                                <div>
                                  <Label className="text-xs text-muted-foreground">Payable To</Label>
                                  <Input value={chequePayableTo} onChange={(e) => setChequePayableTo(e.target.value)} className="mt-1" />
                                </div>
                                <div>
                                  <Label className="text-xs text-muted-foreground">Mailing Address</Label>
                                  <Input value={chequeMailingAddress} onChange={(e) => setChequeMailingAddress(e.target.value)} className="mt-1" />
                                </div>
                                <div className="md:col-span-2">
                                  <Label className="text-xs text-muted-foreground">Instructions (optional)</Label>
                                  <Textarea value={chequeInstructions} onChange={(e) => setChequeInstructions(e.target.value)} className="mt-1 resize-none" rows={3} />
                                </div>
                              </>
                            )}
                            {paymentMethod === "Other" && (
                              <>
                                <div className="md:col-span-2">
                                  <Label className="text-xs text-muted-foreground">Payment link / QR payload</Label>
                                  <Textarea
                                    value={paymentLinkContent}
                                    onChange={(e) => setPaymentLinkContent(e.target.value)}
                                    className="mt-1 resize-none"
                                    rows={3}
                                    placeholder="Paste payment link or QR payload"
                                  />
                                </div>
                                <div className="md:col-span-2">
                                  <Label className="text-xs text-muted-foreground">Instructions (optional)</Label>
                                  <Textarea value={otherInstructions} onChange={(e) => setOtherInstructions(e.target.value)} className="mt-1 resize-none" rows={3} />
                                </div>
                              </>
                            )}
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            className="bg-emerald-600 hover:bg-emerald-700 text-white"
                            disabled={Boolean((order as any)?.paymentReceivedAt)}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSendPaymentLinkStep();
                            }}
                          >
                            <Send className="h-4 w-4 mr-2" />
                            Send Payment Link
                          </Button>
                          {(order.sentToUser ?? []).filter((entry) => entry.type === "qr_or_bank").length > 0 && (
                            <div>
                              <Label className="text-xs text-muted-foreground">Sent history</Label>
                              <div className="mt-2 rounded-lg border border-slate-200 dark:border-slate-700 divide-y divide-slate-200 dark:divide-slate-700">
                                {(order.sentToUser ?? [])
                                  .filter((entry) => entry.type === "qr_or_bank")
                                  .map((entry, idx) => (
                                    <div key={`${entry.date}-${idx}`} className="p-3 text-xs">
                                      <p className="font-medium text-slate-900 dark:text-slate-100">{entry.label || "Payment Link"}</p>
                                      <p className="text-muted-foreground mt-0.5">
                                        {((entry as any).paymentMethod ? `${(entry as any).paymentMethod} · ` : "")}
                                        {entry.channel} · {entry.date}
                                      </p>
                                      {entry.detail && <p className="text-muted-foreground mt-0.5 break-all">{entry.detail}</p>}
                                    </div>
                                  ))}
                              </div>
                            </div>
                          )}
                        </div>
                        {totalDueNumeric === null || totalDueNumeric <= 0 ? (
                          <div className="mt-4 flex items-center gap-2 text-amber-600 text-sm">
                            <AlertCircle className="w-4 h-4" />
                            No price breakdown found. Complete Step 3 (Price Confirmed) first.
                          </div>
                        ) : null}
                      </>
                    )}
                    {s.label === "Payment Received" && (
                      <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
                        <CardDescription className="text-xs flex items-center gap-1.5">
                          <CheckCircle className="h-3.5 w-3.5 text-emerald-600" />
                          Confirm incoming payment details. Saved price and payment setup from earlier steps appear below.
                        </CardDescription>
                        {confirmedTotalDueStrip && <div className="mb-3">{confirmedTotalDueStrip}</div>}
                        {(order.orderSummary || order.flowStepData?.priceConfirmed || order.flowStepData?.paymentInitiated) && (
                          <div className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/40 p-3 text-sm space-y-2 mb-3">
                            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">From Price Confirmed & Payment Initiated</p>
                            {order.orderSummary && (
                              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                                {order.orderSummary.subtotal ? (
                                  <>
                                    <span className="text-muted-foreground">Subtotal</span>
                                    <span className="font-medium">{order.orderSummary.subtotal}</span>
                                  </>
                                ) : null}
                                {order.orderSummary.shippingCost ? (
                                  <>
                                    <span className="text-muted-foreground">Transport</span>
                                    <span className="font-medium">{order.orderSummary.shippingCost}</span>
                                  </>
                                ) : null}
                                {(order.orderSummary as { insurance?: string }).insurance ? (
                                  <>
                                    <span className="text-muted-foreground">Insurance</span>
                                    <span className="font-medium">{(order.orderSummary as { insurance?: string }).insurance}</span>
                                  </>
                                ) : null}
                                {order.orderSummary.tax ? (
                                  <>
                                    <span className="text-muted-foreground">Tax</span>
                                    <span className="font-medium">{order.orderSummary.tax}</span>
                                  </>
                                ) : null}
                                {order.orderSummary.platformFee ? (
                                  <>
                                    <span className="text-muted-foreground">Platform fee</span>
                                    <span className="font-medium">{order.orderSummary.platformFee}</span>
                                  </>
                                ) : null}
                                <span className="text-muted-foreground">Total due</span>
                                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                  {totalDueValue || "\u2014"}
                                </span>
                              </div>
                            )}
                            {(order.flowStepData?.paymentInitiated || order.paymentMethod) && (
                              <p className="text-xs pt-2 border-t border-slate-200 dark:border-slate-700">
                                Payment initiated: {order.flowStepData?.paymentInitiated?.method || order.paymentMethod}
                              </p>
                            )}
                          </div>
                        )}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                          <div>
                            <Label className="text-xs text-muted-foreground">Total Due</Label>
                            <p className="font-semibold text-emerald-600 dark:text-emerald-400">{totalDueValue || "—"}</p>
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Payment method</Label>
                            <p className="font-medium">{paymentMethod || "—"}</p>
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Paid amount</Label>
                            {isEditingPaymentReceived ? (
                              <Input value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} className="mt-1" placeholder="Required" />
                            ) : (
                              <p className="font-medium">{paidAmount || "—"}</p>
                            )}
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Payer reference / UTR / hash</Label>
                            {isEditingPaymentReceived ? (
                              <Input value={payerReference} onChange={(e) => setPayerReference(e.target.value)} className="mt-1" placeholder="Optional" />
                            ) : (
                              <p className="font-medium">{payerReference || "—"}</p>
                            )}
                          </div>
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground">Confirmation note</Label>
                          {isEditingPaymentReceived ? (
                            <Textarea value={confirmationNote} onChange={(e) => setConfirmationNote(e.target.value)} className="mt-1 resize-none" rows={3} placeholder="Optional" />
                          ) : (
                            <p className="text-sm text-muted-foreground">{confirmationNote || "—"}</p>
                          )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                          <div>
                            <Label className="text-xs text-muted-foreground">Confirmed by</Label>
                            <p className="font-medium">{confirmedByAdmin || currentAdminName}</p>
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Confirmed at</Label>
                            <p className="font-medium">{confirmedAt || "—"}</p>
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Payment status</Label>
                            <Badge
                              className={
                                progressPaymentStatusReceived
                                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30"
                                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              }
                            >
                              {progressPaymentStatusReceived ? "Received" : "Pending"}
                            </Badge>
                          </div>
                        </div>
                        {hasPaidAmount && paidAmountNumeric !== null && totalDueNumeric !== null && (
                          <div className={`rounded-md border p-3 text-sm ${isAmountMismatch ? "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300" : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-300"}`}>
                            {isAmountMismatch
                              ? `Amount mismatch — expected ${totalDueValue || "—"}, received ${paidAmount}`
                              : "Amount matches"}
                          </div>
                        )}
                        {isEditingPaymentReceived ? (
                          <Button type="button" className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={handleSavePaymentReceivedDetails} disabled={savingPaymentReceived}>
                            {savingPaymentReceived ? "Saving..." : "Mark as Received"}
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                              setIsEditingPaymentReceived(true);
                              toast.info("Payment details edited. Please confirm again.");
                            }}
                          >
                            Edit
                          </Button>
                        )}
                      </div>
                    )}
                    {s.label === "Logistics Confirmed" && (
                      <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
                        <CardDescription className="text-xs flex items-center gap-1.5">
                          <Truck className="h-3.5 w-3.5" />
                          Confirm logistics details before sending tracking.
                        </CardDescription>
                        {confirmedTotalDueStrip && <div className="mb-3">{confirmedTotalDueStrip}</div>}
                        {logistics ? (
                          <>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                              <div>
                                <Label className="text-xs text-muted-foreground">Carrier name</Label>
                                <p className="font-medium">{logistics.carrierName || "—"}</p>
                              </div>
                              <div>
                                <Label className="text-xs text-muted-foreground">Tracking number</Label>
                                <p className="font-medium">{logistics.trackingNumber || "—"}</p>
                              </div>
                              <div>
                                <Label className="text-xs text-muted-foreground">Tracking URL</Label>
                                <p className="font-medium break-all">{logistics.trackingUrl || "—"}</p>
                              </div>
                              <div>
                                <Label className="text-xs text-muted-foreground">Estimated amount</Label>
                                <p className="font-medium">{logistics.shippingAmount || "—"}</p>
                              </div>
                              <div>
                                <Label className="text-xs text-muted-foreground">Insurance included</Label>
                                <p className="font-medium">{logistics.includeInsurance ? "Yes" : "No"}</p>
                              </div>
                              <div>
                                <Label className="text-xs text-muted-foreground">Confirmed</Label>
                                <p className="font-medium">
                                  {isLogisticsConfirmed
                                    ? (() => {
                                        const formatted = safeFormatDate(logisticsConfirmedAt);
                                        return formatted === "—"
                                          ? `${logisticsConfirmedBy || "Admin"}`
                                          : `${formatted} · ${logisticsConfirmedBy || "Admin"}`;
                                      })()
                                    : "Pending"}
                                </p>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {onNavigateToLogistics && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onNavigateToLogistics(order.id);
                                  }}
                                >
                                  Edit tracking
                                </Button>
                              )}
                              <Button type="button" className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={handleConfirmLogisticsStep}>
                                Confirm Logistics
                              </Button>
                            </div>
                          </>
                        ) : (
                          <div className="rounded-md border border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/20 p-3 text-sm text-amber-700 dark:text-amber-300">
                            No logistics record found. Add carrier and tracking in Logistics.
                            {onNavigateToLogistics ? (
                              <button
                                type="button"
                                className="ml-1 underline font-medium"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onNavigateToLogistics(order.id);
                                }}
                              >
                                Open Logistics edit
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="ml-1 underline"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveDetailTab("logistics");
                                }}
                              >
                                Open Logistics tab
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                    {s.label === "Tracking Sent" && (
                      <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
                        <CardDescription className="text-xs flex items-center gap-1.5">
                          <Send className="h-3.5 w-3.5" />
                          Send tracking link to user and complete the order.
                        </CardDescription>
                        {confirmedTotalDueStrip && <div className="mb-3">{confirmedTotalDueStrip}</div>}
                        <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm max-w-md">
                          <div>
                            <Label className="text-xs text-muted-foreground">Status</Label>
                            <p
                              className={`font-medium text-sm ${
                                trackingSentForFlow || trackingSent
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-slate-600 dark:text-slate-400"
                              }`}
                            >
                              {trackingSentForFlow || trackingSent ? "Sent" : "Pending"}
                            </p>
                          </div>
                          {(trackingSentForFlow || trackingSent) && (
                            <div>
                              <Label className="text-xs text-muted-foreground">Sent at</Label>
                              <p className="font-medium text-sm">
                                {trackingSentAt ??
                                  (() => {
                                    const raw = String((order as any)?.trackingSentAt ?? "").trim();
                                    return raw ? new Date(raw).toLocaleString() : "—";
                                  })()}
                              </p>
                            </div>
                          )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                          <div>
                            <Label className="text-xs text-muted-foreground">Tracking URL</Label>
                            <p className="font-medium break-all">{logistics?.trackingUrl || "—"}</p>
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Carrier name</Label>
                            <p className="font-medium">{logistics?.carrierName || "—"}</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <Label className="text-xs text-muted-foreground">Channel</Label>
                            <Select value={trackingSendChannel} onValueChange={setTrackingSendChannel}>
                              <SelectTrigger className="h-8 mt-1">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="App">App</SelectItem>
                                <SelectItem value="Email">Email</SelectItem>
                                <SelectItem value="SMS">SMS</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        {!logistics?.trackingUrl && (
                          <p className="text-xs text-amber-600">Add tracking URL in Logistics edit first</p>
                        )}
                        <div className="flex flex-wrap gap-2">
                          {onNavigateToLogistics && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                onNavigateToLogistics(order.id);
                              }}
                            >
                              Edit tracking link
                            </Button>
                          )}
                          <Button
                            type="button"
                            className="bg-emerald-600 hover:bg-emerald-700 text-white"
                            onClick={handleSendTrackingStep}
                            disabled={!logistics?.trackingUrl}
                          >
                            Send Tracking Link
                          </Button>
                        </div>
                        {(order.sentToUser ?? []).filter((entry) => entry.type === "transport_link").length > 0 && (
                          <div>
                            <Label className="text-xs text-muted-foreground">Sent history</Label>
                            <div className="mt-2 rounded-lg border border-slate-200 dark:border-slate-700 divide-y divide-slate-200 dark:divide-slate-700">
                              {(order.sentToUser ?? [])
                                .filter((entry) => entry.type === "transport_link")
                                .map((entry, idx) => (
                                  <div key={`${entry.date}-${idx}`} className="p-3 text-xs">
                                    <p className="font-medium text-slate-900 dark:text-slate-100">{entry.label || "Tracking Link"}</p>
                                    <p className="text-muted-foreground mt-0.5">{entry.date} · {entry.channel}</p>
                                    {entry.detail && <p className="text-muted-foreground mt-0.5 break-all">{entry.detail}</p>}
                                  </div>
                                ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                    {s.label === "Order Completed" && (
                      <>
                        <CardDescription className="text-xs flex items-center gap-1.5">
                          <CheckCircle className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          Completion details. Order closed; use Activity & docs for history.
                        </CardDescription>
                        {confirmedTotalDueStrip && <div className="mb-3">{confirmedTotalDueStrip}</div>}
                        {type === "buy" && isBuyOrderExplicitlyCompleted && (
                          <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-900/20 p-3 text-sm text-emerald-800 dark:text-emerald-200 mb-2">
                            <CheckCircle className="h-4 w-4 shrink-0" />
                            Order status is Order Completed.
                          </div>
                        )}
                        {type === "buy" ? (
                          (() => {
                            const buyPaymentReceivedDone =
                              (order.flowSteps ?? []).find((st) => st.label === "Payment Received")?.completed === true ||
                              Boolean(String((order as any)?.paymentReceivedAt ?? "").trim());
                            const buyLogisticsConfirmedDone =
                              Boolean(String((order as any)?.logisticsConfirmedAt ?? "").trim()) ||
                              (order.flowSteps ?? []).find((st) => st.label === "Logistics Confirmed")?.completed === true;
                            const buyTrackingSentDone = trackingSentForFlow || trackingSent;
                            const completedAtRaw =
                              (order as any).completedAt ?? order.flowStepData?.orderCompleted?.completedAt;
                            const completedAtDisplay = safeFormatDate(completedAtRaw);
                            const statusLineClass = (done: boolean) =>
                              `font-medium text-sm ${done ? "text-emerald-600 dark:text-emerald-400" : "text-slate-600 dark:text-slate-400"}`;
                            return (
                              <>
                              <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                                <div>
                                  <Label className="text-xs text-muted-foreground">Status</Label>
                                  <p className="font-medium text-sm">{order.status}</p>
                                </div>
                                <div>
                                  <Label className="text-xs text-muted-foreground">Completed At</Label>
                                  <p className="font-medium text-sm">{completedAtDisplay}</p>
                                </div>
                                <div>
                                  <Label className="text-xs text-muted-foreground">Completed By</Label>
                                  <p className="font-medium text-sm">
                                    {String(
                                      (order as any).completedBy ??
                                        (order as any).confirmedByAdmin ??
                                        "Admin"
                                    ).trim() || "Admin"}
                                  </p>
                                </div>
                                <div>
                                  <Label className="text-xs text-muted-foreground">Final Amount</Label>
                                  <p className="font-semibold text-sm text-emerald-600 dark:text-emerald-400">
                                    {totalDueValue || "—"}
                                  </p>
                                </div>
                                <div>
                                  <Label className="text-xs text-muted-foreground">Payment Received</Label>
                                  <p className={statusLineClass(buyPaymentReceivedDone)}>
                                    {buyPaymentReceivedDone ? "Confirmed" : "Pending"}
                                  </p>
                                </div>
                                <div>
                                  <Label className="text-xs text-muted-foreground">Logistics Confirmed</Label>
                                  <p className={statusLineClass(buyLogisticsConfirmedDone)}>
                                    {buyLogisticsConfirmedDone ? "Confirmed" : "Pending"}
                                  </p>
                                </div>
                                <div>
                                  <Label className="text-xs text-muted-foreground">Tracking Sent</Label>
                                  <p className={statusLineClass(buyTrackingSentDone)}>
                                    {buyTrackingSentDone ? "Confirmed" : "Pending"}
                                  </p>
                                </div>
                              </div>
                              </>
                            );
                          })()
                        ) : (
                        <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                          <div>
                            <Label className="text-xs text-muted-foreground">Status</Label>
                            <p className="font-medium text-sm">{order.status}</p>
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Completed At</Label>
                            <p className="font-medium text-sm">{(order as any).completedAt ?? order.flowStepData?.orderCompleted?.completedAt ?? "Pending"}</p>
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Final Amount</Label>
                            <p className="font-semibold text-sm text-emerald-600 dark:text-emerald-400">
                              {totalDueValue || "—"}
                            </p>
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Payment Received</Label>
                            <p className="font-medium text-sm">{paymentReceivedAt ?? "—"}</p>
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Logistics Confirmed</Label>
                            <p className="font-medium text-sm">{logisticsConfirmedAt ? new Date(logisticsConfirmedAt).toLocaleString() : "—"}</p>
                          </div>
                          <div>
                            <Label className="text-xs text-muted-foreground">Tracking Sent</Label>
                            <p className="font-medium text-sm">{trackingSentAt ?? String((order as any)?.trackingSentAt ?? "—")}</p>
                          </div>
                        </div>
                        )}
                        {type === "buy" && isBuyOrderExplicitlyCompleted && (
                          <div className="mt-4 p-4 bg-gray-50 rounded-lg border border-gray-200 dark:bg-slate-900/40 dark:border-slate-700">
                            <p className="text-sm font-medium text-gray-700 dark:text-slate-200 mb-3">Shipment summary</p>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm mb-3">
                              <div>
                                <Label className="text-xs text-muted-foreground">Carrier</Label>
                                <p className="font-medium">{logistics?.carrierName || "—"}</p>
                              </div>
                              <div>
                                <Label className="text-xs text-muted-foreground">Tracking #</Label>
                                <p className="font-medium">{logistics?.trackingNumber || "—"}</p>
                              </div>
                              <div>
                                <Label className="text-xs text-muted-foreground">Tracking URL</Label>
                                <p className="font-medium break-all">{logistics?.trackingUrl || "Not saved"}</p>
                              </div>
                            </div>

                            {!logistics?.trackingUrl && (
                              <div className="flex items-center gap-2 text-amber-600 text-sm mb-3">
                                <AlertCircle className="w-4 h-4" />
                                No tracking URL saved. Go to Logistics tab to add it.
                              </div>
                            )}

                            {trackingSent ? (
                              <div className="flex items-center gap-2 text-green-600 text-sm">
                                <CheckCircle className="w-4 h-4" />
                                Tracking sent to user on {trackingSentAt}
                              </div>
                            ) : (
                              <button
                                onClick={handleSendTracking}
                                disabled={isSubmitting || !logistics?.trackingUrl || sendingTracking}
                                className="bg-green-600 text-white px-4 py-2 rounded-lg text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-green-700 transition"
                              >
                                {sendingTracking ? "Sending..." : "Send Tracking to User"}
                              </button>
                            )}
                          </div>
                        )}
                        {type === "buy" && !isBuyOrderExplicitlyCompleted && (
                          <div
                            className="flex justify-start pt-4 mt-4 border-t border-slate-200 dark:border-slate-700"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Button
                              type="button"
                              size="lg"
                              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                              disabled={isSubmitting}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleMarkBuyOrderCompleted();
                              }}
                            >
                              {isSubmitting ? "Updating status..." : "Mark Order Completed"}
                            </Button>
                          </div>
                        )}

                      </>
                    )}
                  </CardContent>
                </Card>
              );
            })}
            </div>
          </TabsContent>
          <TabsContent value="detail" className="mt-0 space-y-3">
            <div className="grid grid-cols-1 xl:grid-cols-5 gap-2">
              <div className="xl:col-span-3 space-y-3">
                <Card className="border border-slate-200 dark:border-slate-700 rounded-lg">
                  <div className="p-4">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Order info</div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="mb-3">
                        <p className="text-xs text-muted-foreground uppercase tracking-wide">Order ID</p>
                        <p className="text-sm font-medium text-slate-900 dark:text-white font-mono">{order.orderId || order.id}</p>
                      </div>
                      <div className="mb-3">
                        <p className="text-xs text-muted-foreground uppercase tracking-wide">Status</p>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{order.status}</p>
                      </div>
                      <div className="mb-3">
                        <p className="text-xs text-muted-foreground uppercase tracking-wide">Amount</p>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          {type === "buy"
                            ? !hidePriceAmounts(order)
                              ? totalDueValue || "—"
                              : "—"
                            : `${getBuyOrderPriceDisplay(order, state.minerals)} ${order.currency}`}
                        </p>
                      </div>
                      <div className="mb-3">
                        <p className="text-xs text-muted-foreground uppercase tracking-wide">Created</p>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{order.createdAt}</p>
                      </div>
                    </div>
                  </div>
                </Card>

                {type === "buy" && order.orderSummary && (
                  <Card className="border border-slate-200 dark:border-slate-700 rounded-lg">
                    <div className="p-4">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Order summary</div>
                      {!hidePriceAmounts(order) ? (
                        <div className="space-y-1 text-sm">
                          {orderSummaryFieldPresent(order.orderSummary.subtotal) && (
                            <div className="flex justify-between gap-4">
                              <span className="text-muted-foreground">
                                {order.orderSummary.subtotalLabel
                                  ? `Subtotal (${order.orderSummary.subtotalLabel})`
                                  : "Subtotal"}
                              </span>
                              <span className="font-medium text-slate-900 dark:text-slate-100">
                                {order.orderSummary.subtotal}{" "}
                                {order.orderSummary.currency ?? order.currency ?? "USD"}
                              </span>
                            </div>
                          )}
                          {orderSummaryFieldPresent((order.orderSummary as { insurance?: string | number }).insurance) && (
                            <div className="flex justify-between gap-4">
                              <span className="text-muted-foreground">Insurance</span>
                              <span className="font-medium text-slate-900 dark:text-slate-100">
                                {(order.orderSummary as { insurance?: string | number }).insurance}{" "}
                                {order.orderSummary.currency ?? order.currency ?? "USD"}
                              </span>
                            </div>
                          )}
                          {orderSummaryFieldPresent(order.orderSummary.shippingCost) && (
                            <div className="flex justify-between gap-4">
                              <span className="text-muted-foreground">Transport</span>
                              <span className="font-medium text-slate-900 dark:text-slate-100">
                                {order.orderSummary.shippingCost}{" "}
                                {order.orderSummary.currency ?? order.currency ?? "USD"}
                              </span>
                            </div>
                          )}
                          {orderSummaryFieldPresent(order.orderSummary.tax) && (
                            <div className="flex justify-between gap-4">
                              <span className="text-muted-foreground">Tax</span>
                              <span className="font-medium text-slate-900 dark:text-slate-100">
                                {order.orderSummary.tax}{" "}
                                {order.orderSummary.currency ?? order.currency ?? "USD"}
                              </span>
                            </div>
                          )}
                          {orderSummaryFieldPresent(order.orderSummary.platformFee) && (
                            <div className="flex justify-between gap-4">
                              <span className="text-muted-foreground">
                                Platform fee
                                {order.orderSummary.platformFeePercent != null
                                  ? ` (${order.orderSummary.platformFeePercent}%)`
                                  : ""}
                              </span>
                              <span className="font-medium text-slate-900 dark:text-slate-100">
                                {order.orderSummary.platformFee}{" "}
                                {order.orderSummary.currency ?? order.currency ?? "USD"}
                              </span>
                            </div>
                          )}
                          {totalDueValue && (
                            <div className="flex justify-between gap-4 pt-1 font-bold text-emerald-600 dark:text-emerald-400">
                              <span>Total</span>
                              <span>{totalDueValue}</span>
                            </div>
                          )}
                          {!orderSummaryFieldPresent(order.orderSummary.subtotal) &&
                            !orderSummaryFieldPresent((order.orderSummary as { insurance?: string | number }).insurance) &&
                            !orderSummaryFieldPresent(order.orderSummary.shippingCost) &&
                            !orderSummaryFieldPresent(order.orderSummary.tax) &&
                            !orderSummaryFieldPresent(order.orderSummary.platformFee) &&
                            !orderSummaryFieldPresent(order.orderSummary.total) && (
                              <p className="text-xs text-muted-foreground">No line items in order summary yet.</p>
                            )}
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">Amounts hidden.</p>
                      )}
                    </div>
                  </Card>
                )}

                <Card className="border border-slate-200 dark:border-slate-700 rounded-lg">
                  <div className="p-4">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                      <Gem className="h-4 w-4 inline-block mr-1 align-middle" /> Mineral & quantity
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      <div className="mb-3">
                        <p className="text-xs text-muted-foreground uppercase tracking-wide">Mineral</p>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{order.mineral}</p>
                      </div>
                      <div className="mb-3">
                        <p className="text-xs text-muted-foreground uppercase tracking-wide">Quantity</p>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          {order.qty} {order.unit}
                        </p>
                      </div>
                      <div className="mb-3">
                        <p className="text-xs text-muted-foreground uppercase tracking-wide">Description</p>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{order.description}</p>
                      </div>
                    </div>
                  </div>
                </Card>

                {type === "buy" && (order.shippingAddress ?? order.deliveryLocation ?? order.contactInfo ?? order.paymentMethod ?? order.estimatedDeliveryDate ?? order.orderSummary ?? order.sellerName ?? order.deliveryType ?? order.mineralForm ?? order.institutionalPermitNumber != null) && (
                  <Card className="border border-slate-200 dark:border-slate-700 rounded-lg">
                    <div className="p-4 space-y-2">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Buy order details</div>
                      {order.sellerName && (
                        <div className="mb-3">
                          <p className="text-xs text-muted-foreground uppercase tracking-wide">Seller</p>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">{order.sellerName}</p>
                        </div>
                      )}
                      {order.mineralForm && (
                        <div className="mb-3">
                          <p className="text-xs text-muted-foreground uppercase tracking-wide">Mineral form / type</p>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">{order.mineralForm}</p>
                        </div>
                      )}
                      {order.deliveryType && (
                        <div className="mb-3">
                          <p className="text-xs text-muted-foreground uppercase tracking-wide">Delivery type</p>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">{order.deliveryType}</p>
                        </div>
                      )}
                      {order.deliveryLocation ? (
                        <div className="mb-3">
                          <p className="text-xs text-muted-foreground uppercase tracking-wide">Delivery location</p>
                          <div className="text-sm">
                            {order.deliveryLocation.facilityName && <p className="text-sm font-medium text-slate-900 dark:text-white">{order.deliveryLocation.facilityName}</p>}
                            {order.deliveryLocation.streetAddress && <p className="text-sm font-medium text-slate-900 dark:text-white">{order.deliveryLocation.streetAddress}</p>}
                            <p className="text-sm font-medium text-slate-900 dark:text-white">
                              {[order.deliveryLocation.city, order.deliveryLocation.stateRegion, order.deliveryLocation.postalCode].filter(Boolean).join(", ")}
                              {order.deliveryLocation.country && ` ${order.deliveryLocation.country}`}
                            </p>
                            {order.deliveryLocation.contactPhone && <p className="text-sm font-medium text-slate-900 dark:text-white">Contact: {order.deliveryLocation.contactPhone}</p>}
                            {order.deliveryLocation.email && <p className="text-sm font-medium text-slate-900 dark:text-white">{order.deliveryLocation.email}</p>}
                          </div>
                        </div>
                      ) : order.shippingAddress ? (
                        <div className="mb-3">
                          <p className="text-xs text-muted-foreground uppercase tracking-wide">Ship to</p>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">{order.shippingAddress}</p>
                        </div>
                      ) : null}
                      {order.estimatedDeliveryDate && (
                        <div className="mb-3">
                          <p className="text-xs text-muted-foreground uppercase tracking-wide">Estimated delivery date</p>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">{order.estimatedDeliveryDate}</p>
                        </div>
                      )}
                      {order.contactInfo && (
                        <div className="mb-3">
                          <p className="text-xs text-muted-foreground uppercase tracking-wide">Contact info</p>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">{order.contactInfo.name}</p>
                          <UserEmailLink email={order.contactInfo.email} className="text-sm font-medium text-slate-900 dark:text-white" />
                          <p className="text-sm font-medium text-slate-900 dark:text-white">{order.contactInfo.phone}</p>
                          {order.contactInfo.companyName && (
                            <>
                              <p className="text-xs text-muted-foreground uppercase tracking-wide">Company</p>
                              <p className="text-sm font-medium text-slate-900 dark:text-white">{order.contactInfo.companyName}</p>
                            </>
                          )}
                          {order.contactInfo.taxIdEin && (
                            <>
                              <p className="text-xs text-muted-foreground uppercase tracking-wide">Tax ID / EIN</p>
                              <p className="text-sm font-medium text-slate-900 dark:text-white font-mono">{order.contactInfo.taxIdEin}</p>
                            </>
                          )}
                          {order.contactInfo.institutionalBuyerCategory && (
                            <>
                              <p className="text-xs text-muted-foreground uppercase tracking-wide">Institutional buyer category</p>
                              <p className="text-sm font-medium text-slate-900 dark:text-white">{order.contactInfo.institutionalBuyerCategory}</p>
                            </>
                          )}
                        </div>
                      )}
                      {order.institutionalPermitNumber != null && order.institutionalPermitNumber !== "" && (
                        <div className="mb-3">
                          <p className="text-xs text-muted-foreground uppercase tracking-wide">Institutional permit number</p>
                          <p className="text-sm font-medium text-slate-900 dark:text-white font-mono">{order.institutionalPermitNumber}</p>
                        </div>
                      )}
                      {order.paymentMethod && (
                        <div className="mb-3">
                          <p className="text-xs text-muted-foreground uppercase tracking-wide">Payment method</p>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">{order.paymentMethod}</p>
                        </div>
                      )}
                      {!order.orderSummary && order.flowStepData?.priceConfirmed && (
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                          <p className="text-xs text-muted-foreground uppercase tracking-wide">Price confirmed</p>
                          <div className="mt-1 space-y-1 text-sm">
                            {!hidePriceAmounts(order) ? (
                              <div className="flex justify-between font-bold text-emerald-600 dark:text-emerald-400">
                                <span>Total (Price confirmed)</span>
                                <span>
                                  {order.flowStepData.priceConfirmed.finalAmount}{" "}
                                  {order.flowStepData.priceConfirmed.currency}
                                </span>
                              </div>
                            ) : (
                              <div className="flex justify-between font-bold text-emerald-600 dark:text-emerald-400">
                                <span>Total (Price confirmed)</span>
                                <span>—</span>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </Card>
                )}

                <Card className="border border-slate-200 dark:border-slate-700 rounded-lg">
                  <div className="p-4">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Quick actions</div>
                    <div className="flex flex-wrap gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => { setOrderForStatus(order); setNewStatus(order.status); }}
                      >
                        <RefreshCw className="h-4 w-4 mr-2" />
                        Update status
                      </Button>
                      {order.status !== "Cancelled" && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                          onClick={() => setOrderForCancel(order)}
                        >
                          <Ban className="h-4 w-4 mr-2" />
                          Cancel order
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              </div>

              <div className="xl:col-span-2 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <Card className="border border-slate-200 dark:border-slate-700 rounded-lg">
                    <div className="p-4">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white mb-3">Customer</div>
                      <div className="mb-3">
                        <p className="text-xs text-muted-foreground uppercase tracking-wide">Name</p>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{getRegistryUserName(state.registryUsers, order.userId)}</p>
                      </div>
                      <div className="mb-3">
                        <p className="text-xs text-muted-foreground uppercase tracking-wide">ID</p>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{order.userId || "—"}</p>
                      </div>
                      {order.userId && onNavigateToUser && (
                        <Button variant="link" size="sm" className="h-auto p-0 text-emerald-600" onClick={() => onNavigateToUser(order.userId!)}>
                          <Users className="h-3.5 w-3.5 mr-1" />
                          View in User Management
                        </Button>
                      )}
                    </div>
                  </Card>

                  <Card className="border border-slate-200 dark:border-slate-700 rounded-lg">
                    <div className="p-4">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                        <MapPin className="h-4 w-4 inline-block mr-1 align-middle" /> Facility
                      </div>
                      <div className="mb-3">
                        <p className="text-xs text-muted-foreground uppercase tracking-wide">Facility name</p>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{order.facility?.name || "—"}</p>
                      </div>
                      <div className="mb-3">
                        <p className="text-xs text-muted-foreground uppercase tracking-wide">Address</p>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{order.facility?.address || "—"}</p>
                      </div>
                      <div className="mb-3">
                        <p className="text-xs text-muted-foreground uppercase tracking-wide">Contact</p>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{order.facility?.contact || "—"}</p>
                      </div>
                    </div>
                  </Card>
                </div>

                {getOrderIsInternational(order, state.registryUsers) && (
                  <Card className="border border-slate-200 dark:border-slate-700 rounded-lg">
                    <div className="p-4">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                        <Globe className="h-4 w-4 inline-block mr-1 align-middle text-violet-600" />
                        International order
                      </div>
                      <div className="mb-3">
                        <p className="text-xs text-muted-foreground uppercase tracking-wide">Buyer country</p>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{order.buyerCountry ?? state.registryUsers.find((u) => u.id === order.userId)?.country ?? "—"}</p>
                      </div>
                      <div className="mb-3">
                        <p className="text-xs text-muted-foreground uppercase tracking-wide">Facility / seller country</p>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{order.sellerCountry ?? order.facility?.country ?? "—"}</p>
                      </div>
                      <div className="mb-3">
                        <p className="text-xs text-muted-foreground uppercase tracking-wide">Order currency</p>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{order.currency}</p>
                      </div>
                    </div>
                  </Card>
                )}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="activity" className="mt-0 space-y-6">
            {(() => {
              const orderPhone = order.contactInfo?.phone ?? state.registryUsers.find((u) => u.id === order.userId)?.phone;
              const callHistoryForNumber = orderPhone ? getCallHistoryForPhone(state, orderPhone) : [];
              return orderPhone && callHistoryForNumber.length > 0 ? (
                <Card className="border-none shadow-sm">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Phone className="h-4 w-4 text-emerald-600" />
                      Call history for this number ({orderPhone})
                    </CardTitle>
                    <CardDescription>All contacts to this phone across orders.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2">
                      {callHistoryForNumber.map((ch) => (
                        <li key={ch.id} className="flex justify-between items-start gap-4 py-2 border-b border-slate-100 dark:border-slate-800 last:border-0 text-sm">
                          <div>
                            <p className="font-medium text-slate-900 dark:text-slate-100 capitalize">{ch.type}</p>
                            {ch.contextLabel && <p className="text-xs text-muted-foreground">{ch.contextLabel}</p>}
                            {ch.note && <p className="text-xs text-muted-foreground mt-0.5">{ch.note}</p>}
                          </div>
                          <div className="text-right shrink-0 text-xs text-muted-foreground">
                            {ch.admin} · {new Date(ch.at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ) : null;
            })()}

            <Card className="border-none shadow-sm">
              <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle className="text-base">Communication</CardTitle>
                  <CardDescription>Record when the team contacts the user (by email or mobile), price updates, and other actions. Entries also appear in the main Audit & Activity Log.</CardDescription>
                  {onNavigateToAuditLog && (
                    <button type="button" onClick={onNavigateToAuditLog} className="text-sm font-medium text-[#A855F7] hover:underline inline-flex items-center gap-1 mt-1">
                      View in Audit & Activity Log
                      <ExternalLink className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <Button size="sm" variant="outline" onClick={() => { setCommEvent(""); setCommNote(""); setCommAdmin("Admin"); setCommContactMethod(""); setAddCommOpen(true); }}>
                  <Plus className="h-4 w-4 mr-2" />
                  Add log entry
                </Button>
              </CardHeader>
              <CardContent>
                {order.commLog?.length ? (
                  <div className="space-y-0">
                    {order.commLog.map((c, i) => (
                      <div
                        key={i}
                        className="flex justify-between items-start gap-4 py-3 border-b border-slate-100 dark:border-slate-800 last:border-0"
                      >
                        <div>
                          <p className="font-medium text-sm text-slate-900 dark:text-slate-100">{c.event}</p>
                          {c.contactMethod && <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-0.5">Contacted via: {c.contactMethod}</p>}
                          {c.note && <p className="text-xs text-muted-foreground mt-0.5">{c.note}</p>}
                        </div>
                        <div className="text-right shrink-0 text-xs">
                          <p className="font-medium text-muted-foreground">{c.admin}</p>
                          <p className="text-muted-foreground">{c.date}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-8 text-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50">
                    <MessageSquare className="h-10 w-10 mx-auto text-slate-400 dark:text-slate-500 mb-3" />
                    <p className="text-sm text-muted-foreground mb-3">No communication log entries yet.</p>
                    <Button size="sm" variant="outline" onClick={() => { setCommEvent(""); setCommNote(""); setCommAdmin("Admin"); setCommContactMethod(""); setAddCommOpen(true); }}>
                      <Plus className="h-4 w-4 mr-2" />
                      Add log entry
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {type !== "buy" && (
            <Card id="testing-docs-card" className="border-none shadow-sm scroll-mt-4">
              <CardHeader className="pb-2 flex flex-row items-start justify-between gap-4">
                <div>
                  <CardTitle className="text-base">
                    Testing & docs
                  </CardTitle>
                  <CardDescription>
                    Upload related documents here. Add a requirement, then choose a file for each. File name is stored for reference.
                  </CardDescription>
                </div>
                <Button size="sm" variant="outline" onClick={() => { setNewTestingLabel(""); setAddTestingOpen(true); }}>
                  <Plus className="h-4 w-4 mr-2" />
                  Add requirement
                </Button>
              </CardHeader>
              <CardContent>
                {order.testingReqs?.length ? (
                  <div className="space-y-0">
                    {order.testingReqs.map((req, i) => (
                      <div
                        key={i}
                        className="flex flex-wrap items-center justify-between gap-2 py-3 border-b border-slate-100 dark:border-slate-800 last:border-0"
                      >
                        <span className="font-medium text-sm text-slate-900 dark:text-slate-100">{req.label}</span>
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge
                            variant="secondary"
                            className={
                              req.status === "Uploaded"
                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                                : "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                            }
                          >
                            {req.status}
                          </Badge>
                          {req.status === "Uploaded" && req.uploadedFileName && (
                            <span className="text-xs text-muted-foreground">({req.uploadedFileName})</span>
                          )}
                          <label className="cursor-pointer inline-flex items-center justify-center rounded-md text-sm font-medium border border-emerald-200 bg-transparent px-3 py-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 dark:border-emerald-800">
                            <input
                              type="file"
                              className="sr-only"
                              accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file || !order) return;
                                const updatedReqs = (order.testingReqs ?? []).map((r) =>
                                  r.label === req.label
                                    ? { ...r, status: "Uploaded" as const, uploadedFileName: file.name }
                                    : r
                                );
                                dispatch({ type: "UPDATE_ORDER", payload: { ...order, testingReqs: updatedReqs } });
                                apiUpdateOrder(order.id, { testingReqs: updatedReqs }).catch(() => toast.error("Failed to save"));
                                toast.success("Document uploaded", { description: `${req.label}: ${file.name}` });
                                e.target.value = "";
                              }}
                            />
                            <Upload className="h-3.5 w-3.5 mr-1.5 shrink-0" />
                            <span>{req.status === "Uploaded" ? "Replace file" : "Choose file"}</span>
                          </label>
                          {req.status === "Pending" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-slate-600 border-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900/20"
                              onClick={() => {
                                const updatedReqs = (order.testingReqs ?? []).map((r) =>
                                  r.label === req.label ? { ...r, status: "Uploaded" as const } : r
                                );
                                dispatch({ type: "UPDATE_ORDER", payload: { ...order, testingReqs: updatedReqs } });
                                apiUpdateOrder(order.id, { testingReqs: updatedReqs }).catch(() => toast.error("Failed to save"));
                                toast.success("Marked as uploaded", { description: req.label });
                              }}
                            >
                              Mark as uploaded
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-8 text-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50">
                    <FileText className="h-10 w-10 mx-auto text-slate-400 dark:text-slate-500 mb-3" />
                    <p className="text-sm text-muted-foreground mb-3">
                      No testing requirements yet. Add documents or checks for the seller to upload.
                    </p>
                    <Button size="sm" variant="outline" onClick={() => { setNewTestingLabel(""); setAddTestingOpen(true); }}>
                      <Plus className="h-4 w-4 mr-2" />
                      Add requirement
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
            )}

            <Card className="border-none shadow-sm">
              <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle className="text-base">Sent to user</CardTitle>
                  <CardDescription>Record what you send to the user — bank details link, QR code, logistics link. Use &quot;Record sent&quot; and choose the type. This is reflected in the app for the user. Linked to this order and its transaction and logistics.</CardDescription>
                </div>
                <Button size="sm" variant="outline" onClick={() => { setSentType("transport_link"); setSentLabel(""); setSentChannel("App"); setSentDetail(""); setAddSentOpen(true); }}>
                  <Plus className="h-4 w-4 mr-2" />
                  Record sent
                </Button>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap items-center gap-3 py-2 px-3 rounded-lg bg-slate-100 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 mb-4">
                  <span className="text-xs font-medium text-muted-foreground">Connected to:</span>
                  <span className="text-xs">Order <strong>{order.orderId || order.id}</strong></span>
                  <span className="text-xs text-muted-foreground">·</span>
                  <span className="text-xs">
                    Transaction: {relatedTx ? <strong className="text-emerald-600 dark:text-emerald-400">{relatedTx.id}</strong> : "None linked"}
                  </span>
                  {!relatedTx && order.sentToUser?.some((s) => s.type === "qr_or_bank") && (
                    <>
                      <span className="text-xs text-muted-foreground">·</span>
                      <Button
                        variant="link"
                        size="sm"
                        className="h-auto p-0 text-xs text-emerald-600"
                        onClick={() => {
                          setRecordPaymentAmount(totalDueValue || (order?.orderSummary?.total ?? order?.aiEstimatedAmount ?? ""));
                          setRecordPaymentCurrency(order?.orderSummary?.currency ?? order?.currency ?? "USD");
                          setRecordPaymentMethod("Bank Transfer");
                          setRecordPaymentNote("");
                          setRecordPaymentOpen(true);
                        }}
                      >
                        Record payment (user paid via QR)
                      </Button>
                    </>
                  )}
                  {onNavigateToLogistics && (
                    <>
                      <span className="text-xs text-muted-foreground">·</span>
                      <Button variant="link" size="sm" className="h-auto p-0 text-xs text-[#A855F7]" onClick={() => onNavigateToLogistics(order.id)}>
                        <Truck className="h-3.5 w-3 mr-1" />
                        {logistics ? "View logistics" : "Open Logistics"}
                      </Button>
                    </>
                  )}
                </div>
                {order.sentToUser?.length ? (
                  <div className="space-y-0">
                    {order.sentToUser.map((s, i) => (
                      <div
                        key={i}
                        className="py-3 border-b border-slate-100 dark:border-slate-800 last:border-0"
                      >
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="text-xs capitalize">
                            {SENT_TYPE_LABELS[s.type]}
                          </Badge>
                          <span className="font-medium text-sm text-slate-900 dark:text-slate-100">{s.label}</span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          {s.date} · {s.channel}
                        </p>
                        {s.detail && (
                          <p className="text-xs text-muted-foreground mt-0.5">{s.detail}</p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-8 text-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50">
                    <Send className="h-10 w-10 mx-auto text-slate-400 dark:text-slate-500 mb-3" />
                    <p className="text-sm text-muted-foreground mb-3">Nothing sent to user yet. Record when you send links or details.</p>
                    <Button size="sm" variant="outline" onClick={() => { setSentType("transport_link"); setSentLabel(""); setSentChannel("App"); setSentDetail(""); setAddSentOpen(true); }}>
                      <Plus className="h-4 w-4 mr-2" />
                      Record sent
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-none shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2"><Link2 className="h-4 w-4" /> Linked across dashboard</CardTitle>
                <CardDescription>This order connects to User Management, Orders & Settlements, Enquiry & Support, and Logistics.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <Users className="h-5 w-5 text-slate-500" />
                    <div>
                      <p className="font-medium text-sm text-slate-900 dark:text-slate-100">User</p>
                      <p className="text-xs text-muted-foreground">{order.userId ? `${getRegistryUserName(state.registryUsers, order.userId)} · ${order.userId}` : "Not linked"}</p>
                    </div>
                  </div>
                  {onNavigateToUser && order.userId && <Button variant="outline" size="sm" onClick={() => onNavigateToUser(order.userId)}>View in User Management</Button>}
                </div>
                <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <CreditCard className="h-5 w-5 text-slate-500" />
                    <div>
                      <p className="font-medium text-sm text-slate-900 dark:text-slate-100">Transaction</p>
                      <p className="text-xs text-muted-foreground">{relatedTx ? `${relatedTx.id} · ${(order as any)?.finalAmount ?? (order as any)?.priceBreakdown?.totalDue ?? relatedTx.finalAmount}` : "No settlement linked"}</p>
                    </div>
                  </div>
                  {onNavigateToOrders && <Button variant="outline" size="sm" onClick={() => onNavigateToOrders(relatedTx?.id)}>{relatedTx ? "View in Orders & Settlements" : "Open Orders & Settlements"}</Button>}
                </div>
                <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <HelpCircle className="h-5 w-5 text-slate-500" />
                    <div>
                      <p className="font-medium text-sm text-slate-900 dark:text-slate-100">Enquiries</p>
                      <p className="text-xs text-muted-foreground">{userEnquiries.length > 0 ? `${userEnquiries.length} ticket(s)` : "None"}</p>
                    </div>
                  </div>
                  {onNavigateToEnquiries && <Button variant="outline" size="sm" onClick={() => onNavigateToEnquiries(order.userId)}>Enquiry & Support</Button>}
                </div>
                <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <Truck className="h-5 w-5 text-slate-500" />
                    <div>
                      <p className="font-medium text-sm text-slate-900 dark:text-slate-100">Logistics</p>
                      <p className="text-xs text-muted-foreground">{logistics ? `${logistics.carrierName} · ${logistics.trackingNumber}` : "No record"}</p>
                    </div>
                  </div>
                  {onNavigateToLogistics && <Button variant="outline" size="sm" onClick={() => onNavigateToLogistics(order.id)}>{logistics ? "View Logistics" : "Open Logistics"}</Button>}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="logistics" className="mt-0 space-y-6">
            <Card className="border-none shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Truck className="h-4 w-4 text-emerald-600" />
                  Logistics & tracking
                </CardTitle>
                <CardDescription>Stored tracking link for this order. Send to the customer via app or email. Manage full details in Logistics.</CardDescription>
              </CardHeader>
              <CardContent>
                {!logistics ? (
                  <div className="py-6 text-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50">
                    <Truck className="h-10 w-10 mx-auto text-slate-400 dark:text-slate-500 mb-3" />
                    <p className="text-sm text-muted-foreground mb-3">No logistics record for this order.</p>
                    {onNavigateToLogistics && (
                      <Button variant="outline" size="sm" onClick={() => onNavigateToLogistics(order.id)}>
                        Open Logistics to add details
                      </Button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="space-y-4 mb-4">
                      {type === "buy" && (
                        <div className="grid gap-3 sm:grid-cols-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                          {buyShipmentMatch && String(buyShipmentMatch.status ?? "").trim() !== "" && (
                            <div>
                              <p className="text-xs text-muted-foreground">Status</p>
                              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{buyShipmentMatch.status}</p>
                            </div>
                          )}
                          {(Boolean(logistics.shippingAmount?.trim()) || Boolean(logistics.shippingCurrency?.trim())) && (
                            <div>
                              <p className="text-xs text-muted-foreground">Estimated amount</p>
                              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                {[logistics.shippingAmount?.trim(), logistics.shippingCurrency?.trim()].filter(Boolean).join(" ") || "—"}
                              </p>
                            </div>
                          )}
                          {(logistics.includeInsurance === true ||
                            logistics.includeInsurance === false ||
                            Boolean(logistics.insuranceProvider?.trim()) ||
                            Boolean(logistics.insurancePolicyNumber?.trim()) ||
                            logistics.insuredValue != null) && (
                            <div className="sm:col-span-2">
                              <p className="text-xs text-muted-foreground">Insurance</p>
                              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                {logistics.includeInsurance === true
                                  ? [
                                      "Yes",
                                      logistics.insuranceProvider?.trim(),
                                      logistics.insurancePolicyNumber?.trim(),
                                      logistics.insuredValue != null ? String(logistics.insuredValue) : "",
                                    ]
                                      .filter(Boolean)
                                      .join(" · ") || "Yes"
                                  : logistics.includeInsurance === false
                                    ? "No"
                                    : [
                                        logistics.insuranceProvider?.trim(),
                                        logistics.insurancePolicyNumber?.trim(),
                                        logistics.insuredValue != null ? String(logistics.insuredValue) : "",
                                      ]
                                        .filter(Boolean)
                                        .join(" · ") || "—"}
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                      {(Boolean(logistics.carrierName?.trim()) || Boolean(logistics.trackingNumber?.trim())) && (
                        <div className="grid gap-3 sm:grid-cols-2">
                          {logistics.carrierName?.trim() ? (
                            <div>
                              <p className="text-xs text-muted-foreground">Carrier</p>
                              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{logistics.carrierName}</p>
                            </div>
                          ) : null}
                          {logistics.trackingNumber?.trim() ? (
                            <div>
                              <p className="text-xs text-muted-foreground">Tracking number</p>
                              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{logistics.trackingNumber}</p>
                            </div>
                          ) : null}
                        </div>
                      )}
                      {logistics.trackingUrl?.trim() ? (
                        <div className="space-y-2">
                          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Tracking link</p>
                          <a
                            href={logistics.trackingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-sm text-emerald-600 dark:text-emerald-400 hover:underline break-all"
                          >
                            {logistics.trackingUrl}
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                          </a>
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">No tracking URL stored yet. Add one in Logistics.</p>
                      )}
                      {logistics.sentVia && logistics.sentVia.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          <span className="text-xs text-muted-foreground">Sent via:</span>
                          {logistics.sentVia.includes("app") && (
                            <Badge variant="secondary" className="text-xs bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">App</Badge>
                          )}
                          {logistics.sentVia.includes("email") && (
                            <Badge variant="secondary" className="text-xs bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">Email</Badge>
                          )}
                        </div>
                      )}
                    </div>
                    {logistics.trackingUrl?.trim() ? (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
                          disabled={!order.userId || sendingLogisticsChannel !== null}
                          onClick={() => order?.userId && handleSendLogisticsToUser(order.id, order.userId, logistics.trackingUrl, "app")}
                        >
                          {sendingLogisticsChannel === "app" ? "Sending…" : "Send logistics link (app)"}
                          <Send className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-2 border-slate-200 dark:border-slate-700"
                          disabled={!order.userId || sendingLogisticsChannel !== null}
                          onClick={() => order?.userId && handleSendLogisticsToUser(order.id, order.userId, logistics.trackingUrl, "email")}
                        >
                          {sendingLogisticsChannel === "email" ? "Sending…" : "Send logistics link (email)"}
                          <Send className="h-4 w-4" />
                        </Button>
                      </div>
                    ) : null}
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="transaction" className="mt-0 space-y-6">
            {allFinancialStepsCompleted && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-900/20 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
                All steps completed.
              </div>
            )}
            <Card className="border-none shadow-sm">
              <CardHeader
                className="pb-2 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-900/30 rounded-t-lg transition-colors"
                onClick={() => toggleTxSection("flowChecklist")}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">Flow checklist</CardTitle>
                    <CardDescription>Display-only status for payment and logistics completion milestones.</CardDescription>
                  </div>
                  {expandedTxSections.flowChecklist ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <div className={`overflow-hidden transition-all duration-300 ${expandedTxSections.flowChecklist ? "max-h-[1200px] pt-3 border-t border-slate-200 dark:border-slate-700" : "max-h-0"}`}>
                <div className="flex flex-col md:flex-row md:flex-wrap gap-2">
                  {[
                    { label: "Price Confirmed", done: hasSavedPriceBreakdownForChecklist },
                    { label: "Payment Link Sent", done: paymentLinkSentForFlow },
                    { label: "Payment Received", done: paymentReceivedFromOrder },
                    { label: "Receipt Uploaded", done: hasPaymentReceipt },
                    { label: "Logistics Confirmed", done: isLogisticsConfirmed },
                    { label: "Tracking Sent", done: trackingSentForFlow },
                    { label: "Order Completed", done: order.status === "Completed" || order.status === "Order Completed" || (order.flowSteps ?? []).find((s: any) => s.label === "Order Completed")?.completed === true },
                  ].map((step) => (
                    <div
                      key={step.label}
                      className={`rounded-lg border px-3 py-2 text-sm md:flex-1 md:min-w-[160px] ${step.done ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-900/20" : "border-slate-200 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-900/30"}`}
                    >
                      <div className="flex items-center gap-2">
                        <CheckCircle className={`h-4 w-4 ${step.done ? "text-emerald-600" : "text-slate-400"}`} />
                        <span className={`font-medium ${step.done ? "text-emerald-700 dark:text-emerald-300" : "text-slate-600 dark:text-slate-300"}`}>
                          {step.done ? "Completed" : "Pending"}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{step.label}</p>
                    </div>
                  ))}
                </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-none shadow-sm">
              <CardHeader
                className="pb-2 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-900/30 rounded-t-lg transition-colors"
                onClick={() => toggleTxSection("orderReference")}
              >
                <div className="flex items-center justify-between gap-3">
                  <CardTitle className="text-base">Order reference</CardTitle>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-xs">{order.status}</Badge>
                    {expandedTxSections.orderReference ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <div className={`overflow-hidden transition-all duration-300 ${expandedTxSections.orderReference ? "max-h-[500px] pt-3 border-t border-slate-200 dark:border-slate-700" : "max-h-0"}`}>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <Label className="text-xs text-muted-foreground">Order ID</Label>
                    <p className="font-mono font-medium text-slate-900 dark:text-slate-100">{order.orderId || order.id}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Order type</Label>
                    <p className="font-medium">{type === "buy" ? "Buy" : "Sell"}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Status</Label>
                    <p className="font-medium">{order.status}</p>
                  </div>
                </div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-none shadow-sm">
              <CardHeader
                className="pb-2 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-900/30 rounded-t-lg transition-colors"
                onClick={() => toggleTxSection("priceBreakdown")}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">Price breakdown</CardTitle>
                    <CardDescription>Uses the same saved values from Order progress → Price Confirmed.</CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-xs">Total: {totalDueValue || "—"}</Badge>
                    {expandedTxSections.priceBreakdown ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <div className={`overflow-hidden transition-all duration-300 ${expandedTxSections.priceBreakdown ? "max-h-[700px] pt-3 border-t border-slate-200 dark:border-slate-700" : "max-h-0"}`}>
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span className="font-medium">{financeSubtotalDisplay}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Secure Transport</span><span className="font-medium">{financeTransportDisplay}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Insurance</span><span className="font-medium">{financeInsuranceDisplay}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Tax</span><span className="font-medium">{financeTaxDisplay}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Platform fee ($)</span><span className="font-medium">{financePlatformFeeDisplay}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Platform fee (%)</span><span className="font-medium">{financePlatformFeePercentDisplay}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Currency</span><span className="font-medium">{financeBreakdown.currency || "USD"}</span></div>
                  <div className="flex justify-between font-bold text-emerald-600 dark:text-emerald-400 pt-1">
                    <span>Total Due</span>
                    <span>{totalDueValue || "—"}</span>
                  </div>
                </div>
                </div>
              </CardContent>
            </Card>

            <Card className={`border-none shadow-sm ${needsPaymentLinkAction && !isOrderCompleted ? "ring-1 ring-amber-300 dark:ring-amber-700" : ""}`}>
              <CardHeader
                className="pb-2 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-900/30 rounded-t-lg transition-colors"
                onClick={() => toggleTxSection("paymentInitiated")}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">Payment initiated</CardTitle>
                    <CardDescription>Payment link details and sent history.</CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className={paymentLinkSent ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}>
                      {paymentLinkSent ? "Link Sent" : "Not Sent"}
                    </Badge>
                    {expandedTxSections.paymentInitiated ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <div className={`overflow-hidden transition-all duration-300 ${expandedTxSections.paymentInitiated ? "max-h-[1400px] pt-3 border-t border-slate-200 dark:border-slate-700" : "max-h-0"}`}>
                <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <Label className="text-xs text-muted-foreground">Payment link type</Label>
                    <p className="font-medium text-sm">{firstPaymentSend?.label || "—"}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Channel sent</Label>
                    <p className="font-medium text-sm">{latestPaymentSend?.channel || "—"}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Link status</Label>
                    <Badge className={paymentLinkSent ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}>
                      {paymentLinkSent ? "Link Sent" : "Not Sent"}
                    </Badge>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Sent by</Label>
                    <p className="font-medium text-sm">{currentAdminName}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Sent at</Label>
                    <p className="font-medium text-sm">{firstPaymentSend?.date || "—"}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Last resent at</Label>
                    <p className="font-medium text-sm">{paymentSentHistory.length > 1 ? latestPaymentSend?.date : "—"}</p>
                  </div>
                </div>
                <div>
                  <Button
                    type="button"
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={() => {
                      setSentType("qr_or_bank");
                      setSentLabel("");
                      setSentChannel("App");
                      setSentDetail("");
                      setAddSentOpen(true);
                    }}
                  >
                    <Send className="h-4 w-4 mr-2" />
                    Send Payment Link
                  </Button>
                </div>
                {order.sentToUser?.length ? (
                  <div>
                    <Label className="text-xs text-muted-foreground">Sent history</Label>
                    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30 divide-y divide-slate-200 dark:divide-slate-700 mt-2">
                      {order.sentToUser.map((s, i) => (
                        <div key={i} className="p-3">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="text-xs capitalize">{SENT_TYPE_LABELS[s.type]}</Badge>
                            <span className="font-medium text-sm text-slate-900 dark:text-slate-100">{s.label}</span>
                          </div>
                          <p className="text-xs text-muted-foreground mt-1">{s.date} · {s.channel}</p>
                          {s.detail && <p className="text-xs text-muted-foreground mt-0.5">{s.detail}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No payment link has been sent yet.</p>
                )}
                </div>
                </div>
              </CardContent>
            </Card>

            <Card className={`border-none shadow-sm ${(!isOrderCompleted && (needsPaymentReceivedAction || isAmountMismatch)) ? "ring-1 ring-amber-300 dark:ring-amber-700" : ""}`}>
              <CardHeader
                className="pb-2 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-900/30 rounded-t-lg transition-colors"
                onClick={() => toggleTxSection("paymentReceived")}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">Payment received</CardTitle>
                    <CardDescription>Confirm and persist received payment details.</CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className={paymentReceivedStatusClass}>{paymentReceivedStatusDisplay}</Badge>
                    {expandedTxSections.paymentReceived ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <div className={`overflow-hidden transition-all duration-300 ${expandedTxSections.paymentReceived ? "max-h-[1400px] pt-3 border-t border-slate-200 dark:border-slate-700" : "max-h-0"}`}>
                <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs text-muted-foreground">Total Due</Label>
                    <p className="font-semibold text-sm text-emerald-600 dark:text-emerald-400">
                      {totalDueValue || "—"}
                    </p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Payment method</Label>
                    {isEditingPaymentReceived ? (
                      <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                        <SelectTrigger className="h-9 mt-1"><SelectValue placeholder="Select payment method" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                          <SelectItem value="Wire Transfer">Wire Transfer</SelectItem>
                          <SelectItem value="Cash">Cash</SelectItem>
                          <SelectItem value="Cheque">Cheque</SelectItem>
                          <SelectItem value="Other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <p className="font-medium text-sm">{String(relatedTx?.method ?? "—")}</p>
                    )}
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Final amount</Label>
                    <p className="font-medium text-sm">{totalDueValue || String(relatedTx?.finalAmount ?? "—")}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Payment status</Label>
                    <Badge className={paymentReceivedStatusClass}>{paymentReceivedStatusDisplay}</Badge>
                  </div>
                  {isEditingPaymentReceived && (
                    <div>
                      <Label className="text-xs text-muted-foreground">Paid amount</Label>
                      <Input value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} placeholder="e.g. 51700" className="mt-1" />
                    </div>
                  )}
                  {isEditingPaymentReceived && (
                    <div>
                      <Label className="text-xs text-muted-foreground">Paid currency</Label>
                      <Input value={paidCurrency} onChange={(e) => setPaidCurrency(e.target.value)} placeholder="USD" className="mt-1" />
                    </div>
                  )}
                  <div>
                    <Label className="text-xs text-muted-foreground">Payer reference / UTR / hash</Label>
                    {isEditingPaymentReceived ? (
                      <Input value={payerReference} onChange={(e) => setPayerReference(e.target.value)} placeholder="Optional reference" className="mt-1" />
                    ) : (
                      <p className="font-medium text-sm">{String((order as any)?.payerReference ?? payerReference ?? "—")}</p>
                    )}
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Confirmed by</Label>
                    <p className="font-medium text-sm">{String((order as any)?.confirmedByAdmin ?? confirmedByAdmin ?? "—")}</p>
                  </div>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Confirmation note</Label>
                  {isEditingPaymentReceived ? (
                    <Textarea value={confirmationNote} onChange={(e) => setConfirmationNote(e.target.value)} placeholder="Optional note" className="mt-1 resize-none" rows={3} />
                  ) : (
                    <p className="text-sm text-muted-foreground">{String((order as any)?.confirmationNote ?? confirmationNote ?? "—")}</p>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs text-muted-foreground">Confirmed at</Label>
                    <p className="font-medium text-sm">{confirmedAt || String((order as any)?.confirmedAt ?? "") || paymentReceivedAt || "—"}</p>
                  </div>
                </div>
                {hasPaidAmount && paidAmountNumeric !== null && totalDueNumeric !== null && (
                  <div className={`rounded-md border p-3 text-sm ${isAmountMismatch ? "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-300" : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-300"}`}>
                    {isAmountMismatch
                      ? `Amount mismatch - expected ${totalDueValue || "—"}, received ${paidAmount}`
                      : "Amount matches"}
                  </div>
                )}
                <div className="flex items-center gap-2">
                  {isEditingPaymentReceived ? (
                    <Button
                      type="button"
                      className="bg-emerald-600 hover:bg-emerald-700 text-white"
                      disabled={savingPaymentReceived}
                      onClick={handleSavePaymentReceivedDetails}
                    >
                      {savingPaymentReceived ? "Saving..." : "Mark as Received"}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setIsEditingPaymentReceived(true);
                        toast.info("Payment details edited. Please re-confirm to save updates.");
                      }}
                    >
                      Edit
                    </Button>
                  )}
                </div>
                </div>
                </div>
              </CardContent>
            </Card>

            <Card className={`border-none shadow-sm ${(!isOrderCompleted && needsReceiptUploadAction) ? "ring-1 ring-amber-300 dark:ring-amber-700" : ""}`}>
              <CardHeader
                className="pb-2 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-900/30 rounded-t-lg transition-colors"
                onClick={() => toggleTxSection("settlementDocs")}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">Settlement & docs</CardTitle>
                    <CardDescription>Settlement status and payment documents.</CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className={settlementBadgeClass}>{settlementStatusLabel}</Badge>
                    {expandedTxSections.settlementDocs ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <div className={`overflow-hidden transition-all duration-300 ${expandedTxSections.settlementDocs ? "max-h-[2200px] pt-3 border-t border-slate-200 dark:border-slate-700" : "max-h-0"}`}>
                <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <Label className="text-xs text-muted-foreground">Settlement status</Label>
                    <Badge className={settlementBadgeClass}>{settlementStatusLabel}</Badge>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Transaction ID</Label>
                    <p className="font-mono font-medium text-emerald-600 dark:text-emerald-400">{relatedTx?.id || "—"}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Invoice</Label>
                    <p className="font-medium text-sm">{relatedTx?.invoiceId || "—"}</p>
                  </div>
                </div>
                {relatedTx ? (
                  <div>
                    <Label className="text-xs text-muted-foreground">Payment receipt (PDF)</Label>
                    <p className="text-xs text-muted-foreground mt-0.5 mb-2">Upload the PDF of payment details from the third-party link (e.g. after user pays via QR). Dashboard users can view it here.</p>
                    {relatedTx.paymentReceiptKey ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                          {relatedTx.paymentReceiptFileName || "Payment receipt.pdf"}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={paymentReceiptViewing}
                          onClick={async () => {
                            if (!relatedTx.paymentReceiptKey) return;
                            setPaymentReceiptViewing(true);
                            try {
                              const { url } = await presignUpload(relatedTx.paymentReceiptKey, "admin");
                              window.open(url, "_blank", "noopener,noreferrer");
                            } catch {
                              toast.error("Could not open PDF");
                            } finally {
                              setPaymentReceiptViewing(false);
                            }
                          }}
                        >
                          <FileText className="h-4 w-4 mr-2" />
                          {paymentReceiptViewing ? "Opening…" : "View PDF"}
                        </Button>
                        <input
                          type="file"
                          accept=".pdf,application/pdf"
                          className="hidden"
                          id="payment-receipt-upload"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file || !relatedTx) return;
                            setPaymentReceiptUploading(true);
                            try {
                              const { key } = await uploadFile(file, {
                                module: "admin",
                                category: "payment-receipts",
                                subfolder: relatedTx.id,
                                scope: "admin",
                              });
                              await apiUpdateTransaction(relatedTx.id, { paymentReceiptKey: key, paymentReceiptFileName: file.name });
                              dispatch({ type: "UPDATE_TRANSACTION", payload: { ...relatedTx, paymentReceiptKey: key, paymentReceiptFileName: file.name } });
                              toast.success("Payment receipt uploaded", { description: "Dashboard users can view the PDF in Financial & transaction." });
                            } catch {
                              toast.error("Upload failed");
                            } finally {
                              setPaymentReceiptUploading(false);
                              e.target.value = "";
                            }
                          }}
                        />
                        <Label htmlFor="payment-receipt-upload" className="cursor-pointer">
                          <Button type="button" variant="ghost" size="sm" asChild disabled={paymentReceiptUploading}>
                            <span>{paymentReceiptUploading ? "Uploading…" : "Replace PDF"}</span>
                          </Button>
                        </Label>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="file"
                          accept=".pdf,application/pdf"
                          className="block w-full text-sm text-muted-foreground file:mr-2 file:rounded-lg file:border-0 file:bg-emerald-100 file:px-3 file:py-1.5 file:text-emerald-700 file:text-sm"
                          id="payment-receipt-upload-empty"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file || !relatedTx) return;
                            setPaymentReceiptUploading(true);
                            try {
                              const { key } = await uploadFile(file, {
                                module: "admin",
                                category: "payment-receipts",
                                subfolder: relatedTx.id,
                                scope: "admin",
                              });
                              await apiUpdateTransaction(relatedTx.id, { paymentReceiptKey: key, paymentReceiptFileName: file.name });
                              dispatch({ type: "UPDATE_TRANSACTION", payload: { ...relatedTx, paymentReceiptKey: key, paymentReceiptFileName: file.name } });
                              toast.success("Payment receipt uploaded", { description: "Dashboard users can view the PDF in Financial & transaction." });
                            } catch {
                              toast.error("Upload failed");
                            } finally {
                              setPaymentReceiptUploading(false);
                              e.target.value = "";
                            }
                          }}
                        />
                        {paymentReceiptUploading && <span className="text-xs text-muted-foreground">Uploading…</span>}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="py-6 text-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50">
                    <CreditCard className="h-10 w-10 mx-auto text-slate-400 dark:text-slate-500 mb-3" />
                    <p className="text-sm text-muted-foreground mb-3">No settlement linked to this order yet. Record payment when the user pays via QR or bank details.</p>
                    <Button
                      size="sm"
                      className="bg-emerald-600 hover:bg-emerald-700"
                      onClick={() => {
                        setRecordPaymentAmount(totalDueValue || (order?.orderSummary?.total ?? order?.aiEstimatedAmount ?? ""));
                        setRecordPaymentCurrency(order?.orderSummary?.currency ?? order?.currency ?? "USD");
                        setRecordPaymentMethod("Bank Transfer");
                        setRecordPaymentNote("");
                        setRecordPaymentOpen(true);
                      }}
                    >
                      <CreditCard className="h-4 w-4 mr-2" />
                      Record payment (from QR)
                    </Button>
                  </div>
                )}
                <div>
                  <Label className="text-xs text-muted-foreground">Transaction history</Label>
                  <div className="mt-2 rounded-lg border border-slate-200 dark:border-slate-700 divide-y divide-slate-200 dark:divide-slate-700">
                    {transactionHistory.map((event, idx) => (
                      <div key={`${event.label}-${idx}`} className="p-3 text-sm">
                        <div className="flex items-center justify-between gap-3">
                          <p className="font-medium text-slate-900 dark:text-slate-100">{event.label}</p>
                          <p className="text-xs text-muted-foreground">{event.at || "—"}</p>
                        </div>
                        {event.detail && <p className="text-xs text-muted-foreground mt-1">{event.detail}</p>}
                      </div>
                    ))}
                    {(relatedTx?.paymentReceiptKey || relatedTx?.invoiceId) && (
                      <div className="p-3 text-sm">
                        <p className="font-medium text-slate-900 dark:text-slate-100">Documents</p>
                        <div className="mt-1 flex items-center gap-3">
                          {relatedTx?.paymentReceiptKey && (
                            <button
                              type="button"
                              className="text-xs text-emerald-600 hover:underline"
                              onClick={async () => {
                                try {
                                  const { url } = await presignUpload(relatedTx.paymentReceiptKey!, "admin");
                                  window.open(url, "_blank", "noopener,noreferrer");
                                } catch {
                                  toast.error("Could not open payment receipt");
                                }
                              }}
                            >
                              Download payment receipt
                            </button>
                          )}
                          {relatedTx?.invoiceId && (
                            <span className="text-xs text-muted-foreground">Invoice: {relatedTx.invoiceId}</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                {onNavigateToOrders && (
                  <Button variant="outline" size="sm" className="text-emerald-600 border-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-900/20" onClick={() => onNavigateToOrders(relatedTx?.id)}>
                    <ExternalLink className="h-4 w-4 mr-2" />
                    {relatedTx ? "View in Orders & Settlements" : "Open Orders & Settlements"}
                  </Button>
                )}
                </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </div>
      </Tabs>

      {/* Update Status Dialog */}
      <Dialog open={!!orderForStatus} onOpenChange={(open) => { if (!open) { setOrderForStatus(null); setStatusUpdateNote(""); setStatusUpdateConversation(""); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Update order status</DialogTitle>
            <DialogDescription>
              Change the status for {orderForStatus?.orderId || orderForStatus?.id}. This will sync across the dashboard and app. A call history entry will be created so it appears in Call history.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>New status</Label>
              <Select value={newStatus} onValueChange={setNewStatus}>
                <SelectTrigger className="mt-2">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  {(type === "buy" ? BUY_ORDER_STATUSES : ORDER_STATUSES).map((s) => {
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
              <Label htmlFor="status-note">Details for call history (optional)</Label>
              <Input id="status-note" value={statusUpdateNote} onChange={(e) => setStatusUpdateNote(e.target.value)} placeholder="e.g. Customer confirmed delivery date" className="mt-2" />
            </div>
            <div>
              <Label htmlFor="status-conversation">Conversation scenario for call history (optional)</Label>
              <Textarea id="status-conversation" value={statusUpdateConversation} onChange={(e) => setStatusUpdateConversation(e.target.value)} placeholder="Chat-like summary of the conversation" rows={3} className="resize-none mt-2" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setOrderForStatus(null); setStatusUpdateNote(""); setStatusUpdateConversation(""); }}>
              Cancel
            </Button>
            <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={() => handleSaveStatus()}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Price Confirmed — enter final amount */}
      {!hidePriceAmounts() && <Dialog open={stepDialog === "priceConfirmed"} onOpenChange={(open) => !open && setStepDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Price confirmed</DialogTitle>
            <DialogDescription>
              {type === "buy" && buyPriceSyncActive && priceBreakdownMath
                ? "Final amount matches Order progress → Price Confirmed (catalog unit × quantity + fees). Save breakdown there first if amounts changed."
                : "Enter the final agreed amount for this order. The pipeline will move to this step."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label htmlFor="final-amount">Final amount (required)</Label>
              <Input
                id="final-amount"
                value={
                  type === "buy" && buyPriceSyncActive && priceBreakdownMath
                    ? priceBreakdownMath.totalFormatted
                    : priceConfirmedFinalAmount
                }
                onChange={(e) => setPriceConfirmedFinalAmount(e.target.value)}
                readOnly={type === "buy" && buyPriceSyncActive && Boolean(priceBreakdownMath)}
                placeholder={
                  order ? `e.g. ${getBuyOrderPriceDisplay(order, state.minerals)}` : "e.g. $1,118,500"
                }
              />
              {order && <p className="text-xs text-muted-foreground mt-1">Currency: {order.currency}</p>}
            </div>
            <div>
              <Label htmlFor="price-note">Note (optional)</Label>
              <Textarea id="price-note" value={priceConfirmedNote} onChange={(e) => setPriceConfirmedNote(e.target.value)} placeholder="e.g. After negotiation" rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStepDialog(null)}>Cancel</Button>
            <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={handlePriceConfirmedSubmit}>
              Confirm & move to Price Confirmed
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>}

      {/* Payment Initiated */}
      <Dialog open={stepDialog === "paymentInitiated"} onOpenChange={(open) => !open && setStepDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Payment initiated</DialogTitle>
            <DialogDescription>Record payment method and reference. The pipeline will move to this step.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>Payment method</Label>
              <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                  <SelectItem value="Wise">Wise</SelectItem>
                  <SelectItem value="Blockchain Settlement">Blockchain Settlement</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="payment-ref">Reference (optional)</Label>
              <Input id="payment-ref" value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} placeholder="e.g. TX-REF-123" />
            </div>
            <div>
              <Label htmlFor="payment-note">Note (optional)</Label>
              <Textarea id="payment-note" value={paymentNote} onChange={(e) => setPaymentNote(e.target.value)} rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStepDialog(null)}>Cancel</Button>
            <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={handlePaymentInitiatedSubmit}>
              Confirm & move to Payment Initiated
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Order Completed */}
      <Dialog open={stepDialog === "orderCompleted"} onOpenChange={(open) => !open && setStepDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Order completed</DialogTitle>
            <DialogDescription>Mark this order as completed. The pipeline will close this step.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label htmlFor="completed-note">Note (optional)</Label>
              <Textarea id="completed-note" value={orderCompletedNote} onChange={(e) => setOrderCompletedNote(e.target.value)} placeholder="e.g. Delivered and signed" rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStepDialog(null)}>Cancel</Button>
            <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={handleOrderCompletedSubmit}>
              Confirm & complete order
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Order Alert */}
      <AlertDialog open={!!orderForCancel} onOpenChange={(open) => !open && setOrderForCancel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel order?</AlertDialogTitle>
            <AlertDialogDescription>
              This will cancel order {orderForCancel?.id}. The change will reflect in the app and
              dashboard.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={handleCancelOrder}
            >
              Cancel Order
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Add communication log entry */}
      <Dialog open={addCommOpen} onOpenChange={setAddCommOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add communication log entry</DialogTitle>
            <DialogDescription>Record when the team contacts the user (email or mobile) or other events. It will appear in the Communication tab.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label htmlFor="comm-event">Event</Label>
              <Input id="comm-event" value={commEvent} onChange={(e) => setCommEvent(e.target.value)} placeholder="e.g. Team contacted user" />
            </div>
            <div>
              <Label>Contacted via (optional)</Label>
              <Select value={commContactMethod || "none"} onValueChange={(v) => setCommContactMethod(v === "none" ? "" : (v as "Email" | "Mobile"))}>
                <SelectTrigger><SelectValue placeholder="Email or Mobile" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">—</SelectItem>
                  <SelectItem value="Email">Email</SelectItem>
                  <SelectItem value="Mobile">Mobile</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground mt-1">Use when recording that the team contacted the user.</p>
            </div>
            <div>
              <Label htmlFor="comm-note">Note (optional)</Label>
              <Textarea id="comm-note" value={commNote} onChange={(e) => setCommNote(e.target.value)} placeholder="Details..." rows={2} />
            </div>
            <div>
              <Label htmlFor="comm-admin">Admin</Label>
              <Input id="comm-admin" value={commAdmin} onChange={(e) => setCommAdmin(e.target.value)} placeholder="Admin" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddCommOpen(false)}>Cancel</Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700"
              onClick={async () => {
                if (!commEvent.trim() || !order) return;
                const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
                const newEntry = {
                  event: commEvent.trim(),
                  admin: commAdmin.trim() || "Admin",
                  date,
                  note: commNote.trim() || undefined,
                  ...(commContactMethod ? { contactMethod: commContactMethod } : {}),
                };
                const updated = { ...order, commLog: [...(order.commLog ?? []), newEntry] };
                dispatch({ type: "UPDATE_ORDER", payload: updated });
                apiUpdateOrder(order.id, { commLog: updated.commLog }).catch(() => toast.error("Failed to save"));
                const desc = [commEvent.trim(), commContactMethod || null, commNote.trim() || null].filter(Boolean).join(" · ");
                const appActivity: AppActivity = {
                  id: `comm-${Date.now()}`,
                  userId: "1",
                  type: "order_communication",
                  description: desc,
                  at: new Date().toISOString(),
                  metadata: { orderId: order.id, orderType: type },
                };
                dispatch({ type: "ADD_APP_ACTIVITY", payload: appActivity });
                if (commContactMethod === "Mobile" || commContactMethod === "Email") {
                  const phone = order.contactInfo?.phone ?? state.registryUsers.find((u) => u.id === order.userId)?.phone;
                  if (phone?.trim()) {
                    try {
                      const res = await createCallHistory({
                        phoneNumber: phone.trim(),
                        orderId: order.id,
                        userId: order.userId,
                        contextLabel: `${order.orderId || order.id} (${order.contactInfo?.name ?? getRegistryUserName(state.registryUsers, order.userId) ?? "—"})`,
                        note: commNote.trim() || commEvent.trim(),
                        admin: commAdmin.trim() || "Admin",
                        contactMethod: commContactMethod,
                        type: commContactMethod === "Mobile" ? "call" : "email",
                      });
                      dispatch({ type: "ADD_CALL_HISTORY", payload: { ...res, normalizedPhone: res.normalizedPhone } });
                    } catch {
                      const chEntry: CallHistoryEntry = {
                        id: `ch-${Date.now()}`,
                        phoneNumber: phone.trim(),
                        normalizedPhone: normalizePhone(phone),
                        orderId: order.id,
                        userId: order.userId,
                        contextLabel: `${order.orderId || order.id} (${order.contactInfo?.name ?? getRegistryUserName(state.registryUsers, order.userId) ?? "—"})`,
                        at: new Date().toISOString(),
                        note: commNote.trim() || commEvent.trim(),
                        admin: commAdmin.trim() || "Admin",
                        contactMethod: commContactMethod,
                        type: commContactMethod === "Mobile" ? "call" : "email",
                      };
                      dispatch({ type: "ADD_CALL_HISTORY", payload: chEntry });
                    }
                  }
                }
                toast.success("Log entry added");
                setAddCommOpen(false);
                setCommEvent("");
                setCommNote("");
                setCommContactMethod("");
              }}
            >
              Add
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Record sent to user */}
      <Dialog open={addSentOpen} onOpenChange={setAddSentOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record sent to user</DialogTitle>
            <DialogDescription>What you record here is shown in the app to the user. Bank details link: use type &quot;Bank details / QR or code&quot; and put the link in Label or Detail. QR code: same type; put QR image link or code in Detail.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>Type</Label>
              <Select value={sentType} onValueChange={(v) => setSentType(v as SentToUser["type"])}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SENT_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>{SENT_TYPE_LABELS[t]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {sentType === "qr_or_bank" && (
                <p className="text-xs text-muted-foreground mt-1.5">Use for bank details link or QR code. Put the link or code in Label / Detail below. App will show this to the user.</p>
              )}
            </div>
            <div>
              <Label htmlFor="sent-label">Label</Label>
              <Input id="sent-label" value={sentLabel} onChange={(e) => setSentLabel(e.target.value)} placeholder={sentType === "qr_or_bank" ? "e.g. Bank details link or QR code" : sentType === "transport_link" ? "e.g. Logistics / tracking link" : "e.g. Description"} />
            </div>
            <div>
              <Label htmlFor="sent-channel">Channel</Label>
              <Select
                value={SENT_CHANNELS.includes(sentChannel as typeof SENT_CHANNELS[number]) ? sentChannel : "App"}
                onValueChange={(v) => setSentChannel(v)}
              >
                <SelectTrigger id="sent-channel"><SelectValue placeholder="Channel" /></SelectTrigger>
                <SelectContent>
                  {SENT_CHANNELS.map((ch) => (
                    <SelectItem key={ch} value={ch}>{ch}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground mt-1.5">How the user receives this (in-app, by email, or SMS). Shown in the app.</p>
            </div>
            <div>
              <Label htmlFor="sent-detail">Detail (optional)</Label>
              <Textarea id="sent-detail" value={sentDetail} onChange={(e) => setSentDetail(e.target.value)} placeholder="Additional info" rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddSentOpen(false)}>Cancel</Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700"
              onClick={() => {
                if (!sentLabel.trim() || !order) return;
                const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
                const newSent: SentToUser = { type: sentType, label: sentLabel.trim(), date, channel: sentChannel.trim() || "App", detail: sentDetail.trim() || undefined };
                const updated = { ...order, sentToUser: [...(order.sentToUser ?? []), newSent] };
                dispatch({ type: "UPDATE_ORDER", payload: updated });
                apiUpdateOrder(order.id, { sentToUser: updated.sentToUser }).catch(() => toast.error("Failed to save"));
                toast.success("Recorded sent to user", { description: "User will see this in the app in real time." });
                setAddSentOpen(false);
                setSentLabel("");
                setSentDetail("");
              }}
            >
              Record
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Record payment (from QR) – create transaction linked to this order */}
      <Dialog
        open={recordPaymentOpen}
        onOpenChange={(open) => {
          if (!open) setRecordPaymentOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record payment (from QR)</DialogTitle>
            <DialogDescription>
              User paid via the QR link or bank details you sent. This creates a transaction linked to this order and it will appear under Financial & transaction.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label htmlFor="record-payment-amount">Amount paid</Label>
              <Input
                id="record-payment-amount"
                value={recordPaymentAmount}
                onChange={(e) => setRecordPaymentAmount(e.target.value)}
                placeholder="e.g. $51,700 or 51,700 USD"
                className="font-mono"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="record-payment-currency">Currency</Label>
                <Input
                  id="record-payment-currency"
                  value={recordPaymentCurrency}
                  onChange={(e) => setRecordPaymentCurrency(e.target.value)}
                  placeholder="USD"
                />
              </div>
              <div>
                <Label>Method</Label>
                <Select value={recordPaymentMethod} onValueChange={setRecordPaymentMethod}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                    <SelectItem value="Wise">Wise</SelectItem>
                    <SelectItem value="Blockchain Settlement">Blockchain Settlement</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="record-payment-note">Settlement note / reference (optional)</Label>
              <Input
                id="record-payment-note"
                value={recordPaymentNote}
                onChange={(e) => setRecordPaymentNote(e.target.value)}
                placeholder="e.g. UTR / transaction ID from bank"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRecordPaymentOpen(false)}>Cancel</Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700"
              disabled={recordPaymentSaving || !recordPaymentAmount.trim() || !order}
              onClick={async () => {
                if (!order?.id || !recordPaymentAmount.trim()) return;
                setRecordPaymentSaving(true);
                try {
                  const created = await apiCreateTransaction({
                    orderId: order.id,
                    userId: order.userId,
                    orderType: order.type,
                    mineral: order.mineral,
                    aiEstimate: order.aiEstimatedAmount ?? "$0",
                    finalAmount: recordPaymentAmount.trim(),
                    total: recordPaymentAmount.trim(),
                    netAmount: recordPaymentAmount.trim(),
                    currency: recordPaymentCurrency.trim() || "USD",
                    method: recordPaymentMethod,
                    status: "Completed",
                    settlementNote: recordPaymentNote.trim() || "",
                    date: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
                    time: new Date().toTimeString().slice(0, 5),
                  });
                  const storeTx = apiTransactionToStore(created);
                  dispatch({ type: "ADD_TRANSACTION", payload: storeTx });
                  toast.success("Payment recorded", { description: "Transaction is now linked to this order and visible under Financial & transaction." });
                  setRecordPaymentOpen(false);
                } catch {
                  toast.error("Failed to record payment");
                } finally {
                  setRecordPaymentSaving(false);
                }
              }}
            >
              {recordPaymentSaving ? "Saving…" : "Record payment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add testing requirement / document type from seller */}
      <Dialog open={addTestingOpen} onOpenChange={setAddTestingOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {type === "buy" ? "Add document type" : "Add testing requirement"}
            </DialogTitle>
            <DialogDescription>
              {type === "buy"
                ? "Add a document type to track. Documents come from the seller or other parties (lab, verifier, etc.). Mark as received when you have it — buyer does not upload."
                : "Add a document or check for the seller to upload. Mark as uploaded when received."}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Label htmlFor="testing-label">
              {type === "buy" ? "Document type" : "Requirement name"}
            </Label>
            <Input
              id="testing-label"
              value={newTestingLabel}
              onChange={(e) => setNewTestingLabel(e.target.value)}
              placeholder={type === "buy" ? "e.g. Assay Certificate, Lab report, Bill of Lading" : "e.g. Assay Certificate, Export Compliance"}
              className="mt-2"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddTestingOpen(false)}>Cancel</Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700"
              onClick={() => {
                if (!newTestingLabel.trim() || !order) return;
                const newReq = { label: newTestingLabel.trim(), status: "Pending" as const };
                const updated = { ...order, testingReqs: [...(order.testingReqs ?? []), newReq] };
                dispatch({ type: "UPDATE_ORDER", payload: updated });
                apiUpdateOrder(order.id, { testingReqs: updated.testingReqs }).catch(() => toast.error("Failed to save"));
                toast.success(type === "buy" ? "Document type added" : "Requirement added", { description: newReq.label });
                setAddTestingOpen(false);
                setNewTestingLabel("");
              }}
            >
              Add
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
