import React, { useMemo, useState, useCallback, useEffect, useRef } from "react";
import { Button } from "../../ui/button";
import { Badge } from "../../ui/badge";
import { Input } from "../../ui/input";
import { Label } from "../../ui/label";
import { Textarea } from "../../ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../../ui/alert-dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../../ui/tooltip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../ui/select";
import type { CallHistoryEntry, LogisticsDetails, Order, Transaction } from "../../../store/dashboardStore";
import type { DashboardAction, DashboardState } from "../../../store/dashboardStore";
import {
  useDashboardStore,
  apiTransactionToStore,
  normalizePhone,
  shipmentToLogisticsDetails,
  apiCallHistoryToStore,
  apiOrderToStore,
} from "../../../store/dashboardStore";
import type { ApiOrder } from "../../../lib/dashboardApi";
import {
  updateOrder as apiUpdateOrder,
  fetchShipments,
  createShipment,
  updateShipment,
  createTestingOrder,
  createCallHistory,
  createTransaction,
  updateTransaction as apiUpdateTransaction,
  updateCallHistory,
  updateTestingOrder,
  uploadTestingReportFile,
  sendNotificationToUser,
} from "../../../lib/dashboardApi";
import { deliverUserMessage, describeDeliveryResult } from "../../../lib/userChannelDelivery";
import { StatusBadge } from "../../ui/status-badge";
import { toast } from "sonner";
import { useTestingLabs } from "../../../hooks/useTestingLabs";
import { getToken } from "../../../lib/api";
import { hidePriceAmounts as globalHidePriceAmounts } from "../../../lib/pricingFlags";
import { formatSellPaymentDisplay, resolveSellPaymentAmount } from "../../../lib/sellOrderPayment";
import { hydrateSellOrderContext } from "../../../lib/sellOrderHydration";
import { Upload, Phone, Mail, FileText, MessageSquare } from "lucide-react";

/** 6-step sell flow labels (stepper + flowSteps helper). */
const SELL_FLOW_LABELS = [
  "Order Submitted",
  "Team Contact",
  "Testing",
  "Payment",
  "Collection & Logistics",
  "Completed",
] as const;

const hidePriceAmounts = () => globalHidePriceAmounts();

function resolveSellLogisticsFromOrder(order: Order): LogisticsDetails | null {
  const o = order as Order & {
    carrierName?: string;
    logisticsCarrier?: string;
    trackingNumber?: string;
    logisticsTracking?: string;
    trackingUrl?: string;
    logisticsTrackingUrl?: string;
  };
  const carrierName = String(o.carrierName ?? o.logisticsCarrier ?? "").trim();
  const trackingNumber = String(o.trackingNumber ?? o.logisticsTracking ?? "").trim();
  const trackingUrl = String(o.trackingUrl ?? o.logisticsTrackingUrl ?? "").trim();
  if (!carrierName && !trackingNumber) return null;
  return {
    orderId: order.id,
    carrierName,
    trackingNumber,
    trackingUrl,
    qrPayload: trackingUrl || trackingNumber,
    contactPhone: "",
    contactEmail: "",
    notes: "",
    shippingAmount: "",
    shippingCurrency: order.currency || "USD",
    updatedAt: "",
  };
}

function adminName(state: DashboardState & { adminUsers?: { id: string; name?: string }[] }): string {
  try {
    const t = getToken();
    if (!t) return "Admin";
    const p = JSON.parse(atob(t.split(".")[1]));
    const adminId = String(p.adminId || p.id || p.sub || "");
    const resolvedName =
      state.registryUsers?.find((u) => u.id === adminId)?.name ??
      state.adminUsers?.find((u) => u.id === adminId)?.name ??
      undefined;
    return resolvedName || String(p.name || p.email || "Admin");
  } catch {
    return "Admin";
  }
}

function sellFlowStepsForStatus(status: string) {
  const map: Record<string, number> = {
    Submitted: 0,
    "Order Submitted": 0,
    "Awaiting Team Contact": 1,
    "Dashboard Contacted": 1,
    "Sample Test Required": 2,
    "Testing Scheduled": 2,
    "Testing Confirmed": 2,
    "Price Confirmed": 3,
    "Payment Initiated": 4,
    "Logistics In Progress": 4,
    Completed: 5,
    "Order Completed": 5,
    Cancelled: 0,
  };
  const activeIndex = map[status] ?? 0;
  return SELL_FLOW_LABELS.map((label, i) => ({
    label,
    completed: i < activeIndex,
    active: i === activeIndex,
  }));
}

/** 1–6 global stepper index for sell orders. */
function sellGlobalStepFromStatus(status: string): number {
  const map: Record<string, number> = {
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
  return map[status] ?? 1;
}

function safeApiErrorMessage(err: unknown, fallback: string): string {
  const anyErr = err as { message?: unknown; error?: unknown; response?: { data?: { error?: unknown; message?: unknown } } };
  const msg =
    (typeof anyErr?.response?.data?.error === "string" && anyErr.response.data.error) ||
    (typeof anyErr?.response?.data?.message === "string" && anyErr.response.data.message) ||
    (typeof anyErr?.error === "string" && anyErr.error) ||
    (typeof anyErr?.message === "string" && anyErr.message) ||
    "";
  return msg.trim() || fallback;
}

function formatDateTimeDisplay(isoOrLocal: string): string {
  if (!isoOrLocal) return "—";
  const d = new Date(isoOrLocal);
  if (Number.isNaN(d.getTime())) return String(isoOrLocal);
  return d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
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

function mergeLogisticsNotes(eta: string, rest: string): string {
  const parts: string[] = [];
  if (eta.trim()) parts.push(`Estimated delivery: ${eta.trim()}`);
  if (rest.trim()) parts.push(rest.trim());
  return parts.join("\n");
}

function findTimelineTimestamp(timeline: unknown[] | undefined, predicate: (step: string) => boolean): string {
  if (!Array.isArray(timeline)) return "";
  for (const e of timeline) {
    const step = String((e as { step?: unknown })?.step ?? "");
    if (predicate(step)) {
      return String((e as { timestamp?: string; at?: string })?.timestamp ?? (e as { at?: string })?.at ?? "");
    }
  }
  return "";
}

function sellOrderOid(order: Order): string {
  return String((order as { _id?: string })._id || order.id);
}

function inferSellPaymentType(
  order: Order,
  relatedTx?: Transaction | null,
): "LC" | "BankTransfer" {
  if (order.paymentType === "LC" || order.paymentType === "BankTransfer") {
    return order.paymentType;
  }
  const pd = (relatedTx?.paymentDetails ?? {}) as { paymentType?: string };
  if (pd.paymentType === "LC" || pd.paymentType === "BankTransfer") {
    return pd.paymentType;
  }
  if (order.lcNumber?.trim() || order.issuingBank?.trim()) return "LC";
  const ox = order as Order & { transferAccountNumber?: string; swift?: string };
  if (order.transferBankName?.trim() || ox.swift?.trim() || ox.transferAccountNumber?.trim()) {
    return "BankTransfer";
  }
  if (order.lcAmount != null && Number(order.lcAmount) > 0) return "LC";
  if (order.transferAmount != null && Number(order.transferAmount) > 0) return "BankTransfer";
  return "LC";
}

const SELL_POST_CONFIRM_STATUSES = new Set([
  "Sample Test Required",
  "Testing Scheduled",
  "Testing Confirmed",
  "Price Confirmed",
  "Payment Initiated",
  "Logistics In Progress",
  "Order Completed",
  "Completed",
  "Cancelled",
]);

export interface SellFlow6Props {
  order: Order;
  onStepComplete: (nextStep: number) => void;
  onTrack?: (order: Order) => void;
  dispatch?: (action: DashboardAction) => void;
  orderType?: "Buy" | "Sell";
  /** After sell status / step changes, parent can sync Stepper6 */
  onSellGlobalStepChange?: (globalStep: number) => void;
  /** Open Call History filtered to this order (same as Buy → Log Call / Log Email / Add Note). */
  onNavigateToCallHistory?: (args: { orderId: string }) => void;
  /** @deprecated Use onNavigateToCallHistory — kept for older parents. */
  onOpenCallHistory?: () => void;
  /** Open Enquiry & Support chat with this seller (Buy → Go to Chat). */
  onNavigateToEnquiries?: (userId?: string, orderId?: string) => void;
  onNavigateToPartnersThirdParty?: (orderId: string) => void;
  onOpenLogisticsEdit?: (orderId: string) => void;
  onOpenPaymentTab?: () => void;
  onNavigateToFinancial?: (orderId: string) => void;
  onNavigateToFinancialReporting?: () => void;
}

export function SellFlow6({
  order,
  onStepComplete,
  dispatch,
  orderType = "Sell",
  onSellGlobalStepChange,
  onNavigateToCallHistory,
  onOpenCallHistory,
  onNavigateToEnquiries,
  onNavigateToPartnersThirdParty,
  onOpenLogisticsEdit,
  onOpenPaymentTab,
  onNavigateToFinancial,
  onNavigateToFinancialReporting,
}: SellFlow6Props) {
  const { state } = useDashboardStore();
  const adminState = state as DashboardState & { adminUsers?: { id: string; name?: string }[] };
  const { labs } = useTestingLabs();
  const [loading, setLoading] = useState(false);
  const [selectedLab, setSelectedLab] = useState(order.testingLab ?? "");
  const [paymentType, setPaymentType] = useState(order.paymentType ?? ("LC" as "LC" | "BankTransfer"));
  const [lcNumber, setLcNumber] = useState(order.lcNumber ?? "");
  const [issuingBank, setIssuingBank] = useState(order.issuingBank ?? "");
  const [lcAmount, setLcAmount] = useState(order.lcAmount != null ? String(order.lcAmount) : "");
  const [lcExpiry, setLcExpiry] = useState(order.lcExpiry ?? "");
  const [lcTerms, setLcTerms] = useState(order.lcTerms ?? "");
  const [transferBankName, setTransferBankName] = useState(order.transferBankName ?? "");
  const [transferRef, setTransferRef] = useState(order.transferRef ?? "");
  const [transferAmount, setTransferAmount] = useState(order.transferAmount != null ? String(order.transferAmount) : "");
  const [transferDate, setTransferDate] = useState(order.transferDate ?? "");
  const [paymentNotes, setPaymentNotes] = useState(order.paymentNotes ?? "");
  const [reportFile, setReportFile] = useState(null as File | null);

  // Step 4/6 — Testing team (inline)
  const [testingFormOpen, setTestingFormOpen] = useState(false);
  const [testingSaving, setTestingSaving] = useState(false);
  const [testingSending, setTestingSending] = useState(null as null | "app" | "email");
  const [testingConfirming, setTestingConfirming] = useState(false);
  const [testingCompany, setTestingCompany] = useState("");
  const [testingCompanyOther, setTestingCompanyOther] = useState("");
  const [testingAgent, setTestingAgent] = useState("");
  const [testingVisitDate, setTestingVisitDate] = useState("");
  const [testingTestType, setTestingTestType] = useState("");
  const [testingVisitLocation, setTestingVisitLocation] = useState("");
  const [testingInternalNotes, setTestingInternalNotes] = useState("");
  const [testingCost, setTestingCost] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [testingPayStatus, setTestingPayStatus] = useState("");
  const [teamMember, setTeamMember] = useState("");
  const [testingErrors, setTestingErrors] = useState({} as Record<string, string>);

  // Step 6/6 — Logistics (inline)
  const [logisticsSaving, setLogisticsSaving] = useState(false);
  const [logisticsCarrierName, setLogisticsCarrierName] = useState("");
  const [logisticsTrackingNumber, setLogisticsTrackingNumber] = useState("");
  const [logisticsTrackingUrl, setLogisticsTrackingUrl] = useState("");
  const [logisticsContact, setLogisticsContact] = useState("");
  const [logisticsShippingAmount, setLogisticsShippingAmount] = useState("");
  const [logisticsNotes, setLogisticsNotes] = useState("");
  const [logisticsErrors, setLogisticsErrors] = useState({} as Record<string, string>);
  const [editingContact, setEditingContact] = useState(false);
  const [editingTesting, setEditingTesting] = useState(false);
  const [editingPayment, setEditingPayment] = useState(false);
  const [editingLogistics, setEditingLogistics] = useState(false);
  const [contactMethodEdit, setContactMethodEdit] = useState<"Call" | "Email" | "Chat">("Call");
  const [contactNotesEdit, setContactNotesEdit] = useState("");
  const [isContactHistoryExpanded, setIsContactHistoryExpanded] = useState(false);
  const [collectedAtEdit, setCollectedAtEdit] = useState("");
  const [lastEdited, setLastEdited] = useState<{
    contact?: string;
    testing?: string;
    payment?: string;
    logistics?: string;
    mineral?: string;
  }>({});

  /** Sell flow — initiate payment (simplified form) */
  const [sellPayType, setSellPayType] = useState<"" | "LC" | "BankTransfer">("");
  const [sellPayAmount, setSellPayAmount] = useState("");
  const [sellPayReference, setSellPayReference] = useState("");
  const [sellPayIssuedDate, setSellPayIssuedDate] = useState("");
  const [sellPayNotes, setSellPayNotes] = useState("");
  const [sellPayCurrency, setSellPayCurrency] = useState(order.currency ?? "USD");
  const [sellTransferAccount, setSellTransferAccount] = useState("");
  const [sellTransferSwift, setSellTransferSwift] = useState("");
  const [paymentTypeChangeDialogOpen, setPaymentTypeChangeDialogOpen] = useState(false);
  const [pendingPaymentTypeChange, setPendingPaymentTypeChange] = useState<"" | "LC" | "BankTransfer">("");
  const [step5ReleaseConfirmOpen, setStep5ReleaseConfirmOpen] = useState(false);
  const [step5Saving, setStep5Saving] = useState(false);
  const orderUpdatedBaselineRef = useRef<string | null>(null);

  /** Step 5 — mineral collection */
  const [mineralCollectionDate, setMineralCollectionDate] = useState("");
  const [mineralCollectedBy, setMineralCollectedBy] = useState("");
  const [mineralCollectionLocation, setMineralCollectionLocation] = useState("");
  const [mineralCollectionNotes, setMineralCollectionNotes] = useState("");
  const [transportCost, setTransportCost] = useState("");
  const [insuranceAmount, setInsuranceAmount] = useState("");
  const [platformFee, setPlatformFee] = useState("");
  const [editingMineral, setEditingMineral] = useState(false);
  const [editingStep5, setEditingStep5] = useState(false);

  /** Step 6 — ETA (merged into shipment notes for API) */
  const [logisticsEstimatedDelivery, setLogisticsEstimatedDelivery] = useState("");

  const rawStep = order.currentStep ?? (orderType === "Buy" ? 4 : 1);
  const currentStep = orderType === "Buy" ? Math.min(Math.max(rawStep - 3, 1), 3) : rawStep;
  const amount = order.aiEstimatedAmount ?? "—";

  const testingDetail = useMemo(() => {
    const fromActiveTests = (state.activeTestingOrders ?? []).find((t: any) => (
      t.orderId === order.id || t.orderId === order.orderId || t.sellOrderId === order.id
    )) as any;
    if (fromActiveTests) {
      return {
        ...fromActiveTests,
        testingCompany: fromActiveTests.tpCompany ?? fromActiveTests.testingCompany ?? fromActiveTests.labName,
        agentName: fromActiveTests.tpAgent ?? fromActiveTests.agentName,
        visitDateTime: fromActiveTests.tpVisitDate ?? fromActiveTests.visitDate,
        testType: fromActiveTests.tpTestType ?? fromActiveTests.testType,
        testResultStatus: fromActiveTests.resultStatus ?? fromActiveTests.testResultStatus,
        certificationStatus:
          (typeof fromActiveTests.tpDeriveCertificationStatus === "string"
            ? fromActiveTests.tpDeriveCertificationStatus
            : undefined) ?? fromActiveTests.certificationStatus,
      };
    }

    const fromStore =
      state.testingDetails?.[order.id] ??
      (order.orderId ? state.testingDetails?.[order.orderId] : undefined) ??
      Object.values(state.testingDetails ?? {}).find(
        (t) => t.orderId === order.id || t.orderId === order.orderId,
      );
    if (fromStore) return fromStore;

    const orderAny = order as any;
    const embedded =
      orderAny.testingDetails ??
      orderAny.testing ??
      orderAny.thirdPartyTesting;
    if (embedded) return embedded;

    const matchedOrder = state.sellOrders?.find(
      (o) => o.id === order.id || o.orderId === order.orderId,
    ) as any;
    return matchedOrder?.testingDetails ?? null;
  }, [state.activeTestingOrders, state.testingDetails, state.sellOrders, order.id, order.orderId]);
  const registryUserForCollection = useMemo(
    () => state.registryUsers.find((u) => u.id === order.userId),
    [state.registryUsers, order.userId],
  );
  const logistics = state.logisticsDetails[order.id];
  const orderLogisticsKey = String((order as { _id?: string })._id || order.id);
  const logisticsForComplete = useMemo(() => {
    const fromStore =
      state.logisticsDetails[orderLogisticsKey] ??
      state.logisticsDetails[order.id] ??
      (order.orderId ? state.logisticsDetails[order.orderId] : undefined);
    if (fromStore && (fromStore.carrierName || fromStore.trackingNumber)) return fromStore;
    return resolveSellLogisticsFromOrder(order) ?? fromStore ?? null;
  }, [state.logisticsDetails, order, orderLogisticsKey, order.id, order.orderId]);
  const step5OrderMeta = order as Order & {
    location?: string;
    sellerLocation?: string;
  };
  const step5TestingMeta = testingDetail as
    | {
        testingCompany?: string;
        labName?: string;
      }
    | undefined;
  const step5CollectionAddressAutofill = String(
    step5OrderMeta.location ??
      step5OrderMeta.sellerLocation ??
      ((registryUserForCollection as { address?: string } | undefined)?.address ?? ""),
  ).trim();
  const step5CollectedByAutofill = String(step5TestingMeta?.testingCompany ?? step5TestingMeta?.labName ?? "").trim();
  const step5ConfirmCompany = step5TestingMeta?.testingCompany ?? "testing company";
  const testingInternal = (testingDetail?.internal ?? {}) as Record<string, unknown>;
  const testingMeta = (testingDetail ?? {}) as Record<string, unknown>;
  const testingInternalDisplay = {
    company: String(testingInternal.company ?? testingMeta.testingCompany ?? testingMeta.labName ?? ""),
    agent: String(testingInternal.agent ?? testingMeta.agentName ?? ""),
    visitDate: String(testingInternal.visitDate ?? testingMeta.visitDateTime ?? ""),
    testType: String(testingInternal.testType ?? testingMeta.testType ?? ""),
  };

  const sellRelatedTx = useMemo(() => {
    const oid = sellOrderOid(order);
    const list = state.transactions.filter((t) => {
      const txOrderId = String(t.orderId ?? "");
      return txOrderId === String(order.id) || txOrderId === oid;
    });
    return list.sort((a, b) => {
      const at = Date.parse(String(a.createdAt ?? a.date ?? ""));
      const bt = Date.parse(String(b.createdAt ?? b.date ?? ""));
      if (Number.isNaN(at) && Number.isNaN(bt)) return 0;
      if (Number.isNaN(at)) return 1;
      if (Number.isNaN(bt)) return -1;
      return bt - at;
    })[0] ?? null;
  }, [order.id, state.transactions, order]);

  useEffect(() => {
    orderUpdatedBaselineRef.current = null;
  }, [order.id]);

  useEffect(() => {
    const u = String((order as Order & { updatedAt?: string }).updatedAt ?? order.createdAt ?? "");
    if (orderUpdatedBaselineRef.current === null) {
      orderUpdatedBaselineRef.current = u;
    }
  }, [order, order.id]);

  useEffect(() => {
    setSellPayCurrency(order.currency ?? "USD");
    setSellTransferSwift((order as Order & { swift?: string }).swift ?? "");
    setLogisticsEstimatedDelivery("");
    const ext = order as Order & {
      transferAccountNumber?: string;
      paymentCurrency?: string;
    };
    const pd = (sellRelatedTx?.paymentDetails || {}) as {
      paymentType?: string;
      lcNumber?: string;
      issuingBank?: string;
      lcAmount?: number;
      lcExpiry?: string;
      transferBankName?: string;
      transferRef?: string;
      transferAmount?: number;
      transferDate?: string;
      initiatedAt?: string;
      maskedAccount?: string;
      swiftBic?: string;
    };
    const hasPayment =
      order.paymentIssuedAt ||
      order.paymentType ||
      order.lcNumber ||
      order.transferRef ||
      sellRelatedTx?.status === "Payment Initiated";
    if (hasPayment) {
      const pt = inferSellPaymentType(order, sellRelatedTx);
      setSellPayType(pt);
      setSellPayAmount(() => {
        const n = order.lcAmount ?? pd.lcAmount ?? order.transferAmount ?? pd.transferAmount;
        return n != null && n !== ("" as unknown) ? String(n) : "";
      });
      setSellPayReference(String(order.transferRef ?? pd.transferRef ?? ""));
      setIssuingBank(String(order.issuingBank ?? pd.issuingBank ?? ""));
      setLcExpiry(String(order.lcExpiry ?? pd.lcExpiry ?? ""));
      setLcNumber(String(order.lcNumber ?? pd.lcNumber ?? ""));
      setTransferBankName(String(order.transferBankName ?? pd.transferBankName ?? ""));
      setTransferRef(String(order.transferRef ?? pd.transferRef ?? ""));
      setSellTransferAccount(String(ext.transferAccountNumber ?? pd.maskedAccount ?? ""));
      setSellTransferSwift(String((order as Order & { swift?: string }).swift ?? pd.swiftBic ?? ""));
      setSellPayCurrency((order as Order & { paymentCurrency?: string }).paymentCurrency ?? order.currency ?? "USD");
      const issued = order.paymentIssuedAt ? String(order.paymentIssuedAt) : pd.initiatedAt ? String(pd.initiatedAt) : "";
      setSellPayIssuedDate(issued.length >= 10 ? issued.slice(0, 10) : "");
      setSellPayNotes(order.paymentNotes ?? "");
    } else {
      setSellPayType("");
      setSellPayAmount("");
      setSellPayReference("");
      setSellPayIssuedDate("");
      setSellPayNotes("");
      setSellTransferAccount("");
    }
  }, [
    order.id,
    order.currency,
    order.paymentIssuedAt,
    order.paymentType,
    order.lcNumber,
    order.lcAmount,
    order.lcExpiry,
    order.issuingBank,
    order.transferBankName,
    order.transferRef,
    order.transferAmount,
    order.paymentNotes,
    sellRelatedTx?.id,
    sellRelatedTx?.paymentDetails,
    sellRelatedTx?.status,
  ]);

  useEffect(() => {
    const o = order as Order & {
      mineralCollectedBy?: string;
      collectionCollectedBy?: string;
      collectionLocation?: string;
      collectionNotes?: string;
    };
    if (order.mineralCollectedAt) {
      const raw = String(order.mineralCollectedAt);
      setMineralCollectionDate(raw.length >= 10 ? raw.slice(0, 10) : "");
    }
    setMineralCollectedBy(o.mineralCollectedBy ?? o.collectionCollectedBy ?? step5CollectedByAutofill);
    setMineralCollectionLocation(o.collectionLocation ?? step5CollectionAddressAutofill);
    setMineralCollectionNotes(o.collectionNotes ?? "");
  }, [
    order.id,
    order.mineralCollectedAt,
    order.mineralCollected,
    (order as Order & { mineralCollectedBy?: string }).mineralCollectedBy,
    (order as Order & { collectionCollectedBy?: string }).collectionCollectedBy,
    (order as Order & { collectionLocation?: string }).collectionLocation,
    (order as Order & { collectionNotes?: string }).collectionNotes,
    step5CollectedByAutofill,
    step5CollectionAddressAutofill,
  ]);
  useEffect(() => {
    setTransportCost(order.transportCost != null ? String(order.transportCost) : "");
    setInsuranceAmount(order.insuranceAmount != null ? String(order.insuranceAmount) : "");
    setPlatformFee(order.platformFee != null ? String(order.platformFee) : "");
  }, [order.id, order.transportCost, order.insuranceAmount, order.platformFee]);

  useEffect(() => {
    if (logisticsForComplete?.carrierName || logisticsForComplete?.trackingNumber) return;
    let cancelled = false;
    void fetchShipments({ orderId: order.id })
      .then((list) => {
        if (cancelled || !Array.isArray(list) || list.length === 0) return;
        const details = shipmentToLogisticsDetails(list[0]);
        if (!details.carrierName && !details.trackingNumber) return;
        dispatch?.({
          type: "SET_LOGISTICS_DETAILS",
          payload: { ...details, orderId: orderLogisticsKey },
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [order.id, orderLogisticsKey, logisticsForComplete?.carrierName, logisticsForComplete?.trackingNumber, dispatch]);

  const ui = useMemo(() => {
    const inputBase =
      "mt-1 h-10 w-full rounded-[8px] border border-[#e5e7eb] bg-[#f9fafb] px-3 text-[13px] font-medium text-[#111827] placeholder:text-[#9ca3af] focus:border-[#16a34a] focus:outline-none focus:ring-2 focus:ring-[rgba(22,163,74,0.1)]";
    const textareaBase =
      "mt-1 w-full rounded-[8px] border border-[#e5e7eb] bg-[#f9fafb] px-3 py-2 text-[13px] font-medium text-[#111827] placeholder:text-[#9ca3af] focus:border-[#16a34a] focus:outline-none focus:ring-2 focus:ring-[rgba(22,163,74,0.1)]";
    const btnBase = "h-10 rounded-[8px] text-[13px] font-semibold transition-all active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[#16a34a]/30";
    const btnPrimary = `${btnBase} border border-slate-300 bg-transparent text-slate-700 hover:bg-slate-50 active:bg-slate-100`;
    /** Strong emerald CTA — same height as Cancel (`h-9` + outline row) for aligned footers */
    const btnSaveEmerald =
      "h-9 shrink-0 rounded-[8px] border border-slate-300 bg-transparent px-4 text-[13px] font-semibold text-slate-700 hover:bg-slate-50 active:bg-slate-100 disabled:pointer-events-none disabled:opacity-60";
    const btnOutline = `${btnBase} border border-slate-300 bg-transparent text-slate-700 hover:bg-slate-50 active:bg-slate-100`;
    const btnGreenLight = `${btnBase} border border-slate-300 bg-transparent text-slate-700 hover:bg-slate-50 active:bg-slate-100`;
    const btnBlueLight = `${btnBase} border border-slate-300 bg-transparent text-slate-700 hover:bg-slate-50 active:bg-slate-100`;
    const badgeBase = "inline-flex items-center gap-2 rounded-[20px] px-2.5 py-1 text-[11px] font-semibold";
    const dotBase = "h-[5px] w-[5px] rounded-full";
    return {
      inputBase,
      textareaBase,
      btnPrimary,
      btnSaveEmerald,
      btnOutline,
      btnGreenLight,
      btnBlueLight,
      badge: {
        green: `${badgeBase} bg-[#dcfce7] text-[#16a34a]`,
        blue: `${badgeBase} bg-[#eff6ff] text-[#2563eb]`,
        amber: `${badgeBase} bg-[#fefce8] text-[#d97706]`,
      },
      dot: {
        green: `${dotBase} bg-[#16a34a]`,
        blue: `${dotBase} bg-[#2563eb]`,
        amber: `${dotBase} bg-[#d97706]`,
      },
    };
  }, []);

  const testingSentVia = testingDetail?.sentVia ?? [];
  const testingHasRecord = !!testingDetail;
  const testingIsConfirmed = testingDetail?.isConfirmed === true;
  const testingHasAnySent = (testingSentVia?.length ?? 0) > 0;
  const testingState: "A" | "B" | "C" | "D" = !testingHasRecord
    ? "A"
    : !testingHasAnySent
      ? "B"
      : !testingIsConfirmed
        ? "C"
        : "D";

  const logisticsHasRecord =
    !!logisticsForComplete &&
    (Boolean(String(logisticsForComplete.carrierName ?? "").trim()) ||
      Boolean(String(logisticsForComplete.trackingNumber ?? "").trim()));

  const notifyPayment = useCallback(async () => {
    if (!order.userId) {
      toast.message("No user on order", { description: "Customer notification skipped." });
      return;
    }
    try {
      await sendNotificationToUser(order.userId, {
        title: "Payment initiated",
        body: `Your sell order ${order.orderId || order.id}: payment has been recorded.`,
        data: { orderId: order.id, type: "sell_payment" },
      });
      toast.success("Customer notified (app)");
    } catch {
      toast.error("Could not send app notification");
    }
  }, [order.id, order.orderId, order.userId]);

  /** ─── Buy flow (unchanged semantics, no artificial delay) ─── */
  if (orderType === "Buy") {
    const handleStep1 = async () => {
      if (!selectedLab) return;
      setLoading(true);
      try {
        dispatch?.({ type: "SET_ORDER_TESTING", payload: { orderId: order.id, type: "Buy", testingLab: selectedLab } });
        const nextStep = 5;
        dispatch?.({ type: "SET_ORDER_CURRENT_STEP", payload: { orderId: order.id, type: "Buy", step: nextStep } });
        await apiUpdateOrder(order.id, { testingLab: selectedLab, currentStep: nextStep });
        toast.success(`${selectedLab} assigned`);
        onStepComplete(5);
      } catch {
        toast.error("Failed to save");
      } finally {
        setLoading(false);
      }
    };
    const handleStep2 = async () => {
      setLoading(true);
      try {
        const lcNum = lcNumber.trim() || `LC-${order.id.slice(-4)}`;
        dispatch?.({ type: "SET_ORDER_LC", payload: { orderId: order.id, type: "Buy", lcNumber: lcNum } });
        const nextStep = 6;
        dispatch?.({ type: "SET_ORDER_CURRENT_STEP", payload: { orderId: order.id, type: "Buy", step: nextStep } });
        await apiUpdateOrder(order.id, { lcNumber: lcNum, currentStep: nextStep });
        toast.success(`LC ${lcNum} issued`);
        onStepComplete(6);
      } catch {
        toast.error("Failed to save");
      } finally {
        setLoading(false);
      }
    };
    const handleStep3 = async () => {
      setLoading(true);
      try {
        const finalStep = 6;
        dispatch?.({ type: "SET_ORDER_CURRENT_STEP", payload: { orderId: order.id, type: "Buy", step: finalStep } });
        dispatch?.({
          type: "UPDATE_ORDER",
          payload: { ...order, escrowStatus: "Released", status: "Order Completed", currentStep: finalStep },
        });
        await apiUpdateOrder(order.id, { escrowStatus: "Released", status: "Order Completed", currentStep: finalStep });
        toast.success(`${amount} released`);
        onStepComplete(6);
      } catch {
        toast.error("Failed to save");
      } finally {
        setLoading(false);
      }
    };
    const globalStepNum = currentStep + 3;
    return (
      <div className="space-y-4 text-sm">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/50 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
            Step {globalStepNum}/6
          </span>
        </div>
        {currentStep === 1 && (
          <div className="space-y-4 rounded-lg border p-4">
            <Select value={selectedLab} onValueChange={setSelectedLab}>
              <SelectTrigger className="w-full h-10">
                <SelectValue placeholder="Select lab" />
              </SelectTrigger>
              <SelectContent>
                {labs.map((lab) => (
                  <SelectItem key={lab.value} value={lab.value}>
                    {lab.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={handleStep1} className="w-full h-12" disabled={!selectedLab || loading}>
              {loading ? "Saving…" : "4. Assign Testing Lab"}
            </Button>
          </div>
        )}
        {currentStep === 2 && (
          <Button onClick={handleStep2} className="w-full h-12" disabled={loading}>
            {loading ? "…" : "5. Issue LC"}
          </Button>
        )}
        {currentStep === 3 && (
          <Button onClick={handleStep3} className="w-full h-12" disabled={loading}>
            {loading ? "…" : `6. Release ${amount}`}
          </Button>
        )}
      </div>
    );
  }

  /** ─── Sell flow ─── */
  const st = order.status;
  const globalStep = sellGlobalStepFromStatus(st);
  const registryUser = state.registryUsers.find((u) => u.id === order.userId);
  const sellerPhone = order.contactInfo?.phone ?? registryUser?.phone ?? "";
  const sellerName = order.contactInfo?.name ?? registryUser?.name ?? "Seller";
  const sellOrderMongoId = String((order as { _id?: string })._id || order.id);

  const openCallHistoryForOrder = (e?: React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    if (onNavigateToCallHistory) {
      onNavigateToCallHistory({ orderId: sellOrderMongoId });
    } else {
      onOpenCallHistory?.();
    }
  };

  const orderCallHistory = useMemo(() => {
    const ids = new Set([sellOrderMongoId, order.id, order.orderId].filter(Boolean).map(String));
    return state.callHistory
      .filter((e) => e.orderId && ids.has(String(e.orderId)))
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  }, [state.callHistory, sellOrderMongoId, order.id, order.orderId]);

  const reloadSellOrderContext = useCallback(() => {
    if (!dispatch) return;
    void hydrateSellOrderContext({ id: sellOrderMongoId, orderId: order.orderId }, dispatch);
  }, [dispatch, sellOrderMongoId, order.orderId]);

  useEffect(() => {
    reloadSellOrderContext();
  }, [reloadSellOrderContext]);

  useEffect(() => {
    const onFocus = () => reloadSellOrderContext();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [reloadSellOrderContext]);

  const appendTimeline = (step: string, note: string) => {
    const prev = Array.isArray(order.timeline) ? [...order.timeline] : [];
    if (prev.some((e) => String((e as { step?: unknown } | null | undefined)?.step) === step)) return prev;
    const entry = {
      step,
      status: "completed",
      note,
      timestamp: new Date().toISOString(),
      updatedBy: adminName(adminState),
    };
    return [...prev, entry];
  };

  const patchOrder = async (patch: Record<string, unknown>) => {
    const oid = (order as { _id?: string })._id || order.id;
    const raw = await apiUpdateOrder(oid, patch);
    if (raw && dispatch) {
      const storeOrder = apiOrderToStore(raw as ApiOrder);
      dispatch({
        type: "UPDATE_ORDER",
        payload: { ...storeOrder, type: order.type } as Order,
      });
    }
    return raw;
  };

  const syncCallHistoryEntry = (entryId: string, updates: Partial<CallHistoryEntry>) => {
    dispatch?.({
      type: "SET_CALL_HISTORY",
      payload: state.callHistory.map((entry) => (entry.id === entryId ? { ...entry, ...updates } : entry)),
    });
  };

  const ensureSellContactHistory = async (status: "pending" | "verified") => {
    const phone = sellerPhone.trim();
    if (!phone) {
      throw new Error("Seller phone number is required before updating the contact step");
    }

    const orderIds = new Set([sellOrderMongoId, order.id, order.orderId].filter(Boolean).map(String));
    const admin = adminName(adminState);
    const contextLabel = `${order.orderId || sellOrderMongoId} (${sellerName})`;
    const matchingEntries = state.callHistory
      .filter((entry) => entry.orderId && orderIds.has(String(entry.orderId)))
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
    const latestEntry = matchingEntries[0];

    if (latestEntry) {
      if (status === "verified" && latestEntry.status !== "verified") {
        const teamMembers = Array.from(new Set([...(latestEntry.teamMembers ?? []), admin]));
        const updated = await updateCallHistory(latestEntry.id, {
          status: "verified",
          admin,
          teamMembers,
          note: latestEntry.note ?? "Seller contact confirmed from sell flow",
        });
        syncCallHistoryEntry(latestEntry.id, {
          note: updated.note,
          admin: updated.admin,
          teamMembers: updated.teamMembers,
          conversationScenario: updated.conversationScenario,
          callRecordingUrl: updated.callRecordingUrl,
          status: updated.status,
          conversationHistory: updated.conversationHistory,
        });
      }
      return;
    }

    if (status === "verified") {
      throw new Error("Create a call history entry for this order before confirming contact");
    }

    const baseEntry = {
      phoneNumber: phone,
      orderId: sellOrderMongoId,
      userId: order.userId,
      userName: sellerName,
      contextLabel,
      note: "Seller contacted from sell flow",
      admin,
      teamMembers: [admin],
      contactMethod: "Mobile" as const,
      type: "call" as const,
    };

    const created = await createCallHistory(baseEntry);
    const entry: CallHistoryEntry = {
      ...created,
      normalizedPhone: created.normalizedPhone || normalizePhone(phone),
    };
    dispatch?.({ type: "ADD_CALL_HISTORY", payload: entry });
  };

  const handleSaveTestingDetails = async () => {
    const companyPicked = testingCompany === "Other..." ? testingCompanyOther.trim() : testingCompany.trim();
    const agent = testingAgent.trim();
    const visitDate = testingVisitDate.trim();
    const testType = testingTestType.trim();
    const oid = sellOrderOid(order);
    const nextErrors: Record<string, string> = {};
    if (!companyPicked) nextErrors.company = "Required";
    if (!agent) nextErrors.agent = "Required";
    if (!visitDate) nextErrors.visitDate = "Required";
    if (!testType) nextErrors.testType = "Required";
    setTestingErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setTestingSaving(true);
    try {
      const created = await createTestingOrder({
        orderId: oid,
        userId: order.userId,
        company: companyPicked,
        agent,
        visitDate,
        testType,
        testCost: testingCost.trim() ? parseFloat(testingCost) || undefined : undefined,
        invoice: invoiceNumber.trim() || undefined,
        payStatus: testingPayStatus || undefined,
        teamMember: teamMember.trim() || undefined,
        customerLocation: testingVisitLocation.trim(),
        internalNotes: testingInternalNotes.trim(),
        workflow: "third_party_seller_testing",
      });

      const record = {
        orderId: oid,
        activeTestId: created.id,
        resultSentVia: [] as string[],
        internal: {
          company: companyPicked,
          agent,
          teamMember: "",
          testType,
          visitDate,
          testCost: "",
          invoice: "",
          payStatus: "Pending",
          amtPaid: "",
          payDate: "",
          notes: testingInternalNotes.trim(),
          fileName: "",
        },
        customer: {
          company: companyPicked,
          agent,
          visitDate,
          testType,
          location: testingVisitLocation.trim(),
          message: "",
        },
        isVerified: false,
        sentVia: [],
        savedAt: new Date().toISOString(),
      };

      const timeline = [...(Array.isArray(order.timeline) ? order.timeline : []), { step: "Testing Assigned", status: "in_progress", timestamp: new Date().toISOString() }];
      await patchOrder({
        status: "Testing Scheduled",
        testingLab: companyPicked,
        timeline,
      });

      dispatch?.({ type: "SET_TESTING_DETAILS", payload: { orderId: oid, record } });
      dispatch?.({ type: "UPDATE_ORDER_STATUS", payload: { orderId: oid, status: "Testing Scheduled", timeline } });
      void reloadSellOrderContext();
      toast.success("Testing team details saved", { className: "border-l-[3px] border-l-[#16a34a]" });
      setTestingFormOpen(false);
    } catch (err) {
      toast.error(safeApiErrorMessage(err, "Failed to save testing details"), { className: "border-l-[3px] border-l-red-500" });
    } finally {
      setTestingSaving(false);
    }
  };

  const handleSendTesting = async (channel: "app" | "email") => {
    if (!testingDetail) return;
    if (!order.userId) {
      toast.error("No user on order");
      return;
    }
    setTestingSending(channel);
    try {
      const company = testingDetail.internal.company || "the testing lab";
      const agent = testingDetail.internal.agent || "—";
      const visitDate = testingDetail.internal.visitDate || "—";
      const delivery = await deliverUserMessage({
        userId: order.userId,
        channel,
        title: "Testing Visit Scheduled",
        body: `A testing team from ${company} will visit you on ${visitDate}. Agent: ${agent}`,
        data: { type: "testing_visit", orderId: order.id },
      });

      const nextSentVia = Array.from(new Set([...(testingDetail.sentVia ?? []), channel]));
      await updateTestingOrder(testingDetail.activeTestId, {
        sentVia: nextSentVia,
        sentAt: new Date().toISOString(),
      });

      dispatch?.({
        type: "UPDATE_TESTING_SENT",
        payload: { orderId: order.id, sentVia: nextSentVia, channel },
      });
      const toastMsg = describeDeliveryResult(channel, delivery);
      if (toastMsg.variant === "success") {
        toast.success(toastMsg.title, { description: toastMsg.description, className: "border-l-[3px] border-l-[#16a34a]" });
      } else {
        toast.error(toastMsg.title, { description: toastMsg.description, className: "border-l-[3px] border-l-red-500" });
      }
    } catch (err) {
      toast.error(safeApiErrorMessage(err, "Failed to notify seller"), { className: "border-l-[3px] border-l-red-500" });
    } finally {
      setTestingSending(null);
    }
  };

  const handleConfirmTestingInline = async () => {
    if (!testingDetail) return;
    setTestingConfirming(true);
    try {
      const now = new Date().toISOString();
      let reportFileName = reportFile?.name ?? "";
      let reportUrl: string | undefined;
      if (reportFile) {
        const up = (await uploadTestingReportFile(testingDetail.activeTestId, reportFile)) as {
          reportFileName?: string;
          reportUrl?: string;
        };
        reportFileName = up.reportFileName || reportFile.name;
        reportUrl = typeof up.reportUrl === "string" ? up.reportUrl : undefined;
      }
      await updateTestingOrder(testingDetail.activeTestId, {
        isConfirmed: true,
        confirmedAt: now,
        reportFileName: reportFileName || undefined,
        reportUrl: reportUrl ?? undefined,
      });

      const timeline = [...(Array.isArray(order.timeline) ? order.timeline : []), { step: "Testing Confirmed", status: "completed", timestamp: now }];
      await patchOrder({
        status: "Testing Confirmed",
        timeline,
      });

      dispatch?.({
        type: "UPDATE_TESTING_CONFIRMED",
        payload: { orderId: order.id, confirmedAt: now, ...(reportFileName ? { reportFileName: reportFileName } : {}) },
      });
      dispatch?.({ type: "UPDATE_ORDER_STATUS", payload: { orderId: order.id, status: "Testing Confirmed", timeline } });
      setLastEdited((p) => ({ ...p, testing: new Date().toLocaleString() }));
      toast.success("Testing confirmed", { className: "border-l-[3px] border-l-[#16a34a]" });
      setReportFile(null);
    } catch (err) {
      toast.error(safeApiErrorMessage(err, "Failed to confirm testing"), { className: "border-l-[3px] border-l-red-500" });
    } finally {
      setTestingConfirming(false);
    }
  };

  const performSellOrderComplete = async () => {
    const oid = String((order as { _id?: string })._id || order.id);
    const completedAt = new Date().toISOString();
    const collectionFields = {
      mineralCollectedBy: mineralCollectedBy.trim() || undefined,
      collectionCollectedBy: mineralCollectedBy.trim() || undefined,
      collectionLocation: mineralCollectionLocation.trim() || undefined,
      collectionNotes: mineralCollectionNotes.trim() || undefined,
    };
    const logisticsAndFinancialFields = {
      logisticsCarrier: logisticsCarrierName.trim() || undefined,
      carrierName: logisticsCarrierName.trim() || undefined,
      logisticsTracking: logisticsTrackingNumber.trim() || undefined,
      trackingNumber: logisticsTrackingNumber.trim() || undefined,
      logisticsTrackingUrl: logisticsTrackingUrl.trim() || undefined,
      trackingUrl: logisticsTrackingUrl.trim() || undefined,
      logisticsEstimatedDelivery: logisticsEstimatedDelivery || undefined,
      collectionLocation: mineralCollectionLocation.trim() || undefined,
      mineralCollectedBy: mineralCollectedBy.trim() || undefined,
      collectionNotes: mineralCollectionNotes.trim() || undefined,
      transportCost: transportCost ? Number(transportCost) : undefined,
      insuranceAmount: insuranceAmount ? Number(insuranceAmount) : undefined,
      platformFee: platformFee ? Number(platformFee) : undefined,
    };
    const timeline = [
      ...((Array.isArray(order.timeline) ? (order.timeline as unknown[]) : []) || []),
      {
        step: "Completed",
        status: "completed",
        timestamp: new Date().toISOString(),
      },
    ];
    const flowSteps = sellFlowStepsForStatus("Order Completed");
    const finalPay = resolveSellPaymentAmount(order, sellPayAmount, sellRelatedTx);
    const payCur =
      order.paymentCurrency?.trim() ||
      sellPayCurrency?.trim() ||
      order.currency?.trim() ||
      "USD";
    const completionPatchPayload = {
      status: "Order Completed",
      currentStep: 6,
      completedAt,
      timeline,
      paymentReleasedAt: completedAt,
      flowSteps,
      ...(finalPay ? { finalAmount: finalPay, confirmedPrice: `${finalPay} ${payCur}`.trim() } : {}),
      ...collectionFields,
      ...logisticsAndFinancialFields,
    } as Record<string, unknown>;
    await apiUpdateOrder(oid, completionPatchPayload);
    dispatch?.({
      type: "UPDATE_ORDER_STATUS",
      payload: {
        orderId: oid,
        status: "Order Completed",
        currentStep: 6,
        completedAt,
        timeline,
      },
    });
    const completeOrderPayload = {
      ...(order as Order),
      status: "Order Completed",
      currentStep: 6,
      completedAt,
      timeline,
      paymentReleasedAt: completedAt,
      flowSteps,
      ...collectionFields,
      ...logisticsAndFinancialFields,
    } as Order;
    dispatch?.({
      type: "UPDATE_ORDER",
      payload: completeOrderPayload,
    });
    toast.success("Order marked complete");
    onSellGlobalStepChange?.(6);
  };

  const handleSaveLogisticsDetails = async () => {
    const carrierName = logisticsCarrierName.trim();
    const trackingNumber = logisticsTrackingNumber.trim();
    const trackingUrl = logisticsTrackingUrl.trim();
    if (!carrierName) {
      toast.error("Please enter carrier name");
      return;
    }
    if (!trackingNumber) {
      toast.error("Please enter tracking number");
      return;
    }
    if (trackingUrl && !/^https?:\/\//i.test(trackingUrl)) {
      toast.error("Please enter a valid tracking URL starting with http:// or https://");
      return;
    }
    setLogisticsErrors({});

    setLogisticsSaving(true);
    try {
      const shippingAmountNum = logisticsShippingAmount.trim() ? Number(logisticsShippingAmount) : undefined;
      const notesCombined = mergeLogisticsNotes(logisticsEstimatedDelivery, logisticsNotes);
      await createShipment({
        orderId: order.id,
        carrier: carrierName,
        trackingNumber,
        trackingUrl: trackingUrl || undefined,
        contact: logisticsContact.trim(),
        shippingAmount: shippingAmountNum,
        notes: notesCombined,
      });

      const savedAt = new Date().toISOString();
      const timeline = [...(Array.isArray(order.timeline) ? order.timeline : []), { step: "Logistics Assigned", status: "in_progress", timestamp: savedAt }];
      await patchOrder({
        status: "Logistics In Progress",
        currentStep: 3,
        timeline,
      });

      dispatch?.({
        type: "SET_LOGISTICS_DETAILS",
        payload: {
          orderId: order.id,
          carrierName,
          trackingNumber,
          trackingUrl: trackingUrl || "",
          qrPayload: trackingUrl || "",
          contactPhone: logisticsContact.trim(),
          contactEmail: "",
          notes: notesCombined,
          shippingAmount: logisticsShippingAmount.trim() || undefined,
          updatedAt: savedAt,
        },
      });
      dispatch?.({ type: "UPDATE_ORDER_STATUS", payload: { orderId: order.id, status: "Logistics In Progress", currentStep: 3, timeline } });
      const at = new Date().toLocaleString();
      setLastEdited((p) => ({ ...p, logistics: at }));
      toast.success("Logistics details saved internally", { className: "border-l-[3px] border-l-[#16a34a]" });
    } catch (err) {
      toast.error(safeApiErrorMessage(err, "Failed to save logistics details"), { className: "border-l-[3px] border-l-red-500" });
    } finally {
      setLogisticsSaving(false);
    }
  };

  const handleMarkContacted = async () => {
    setLoading(true);
    try {
      await ensureSellContactHistory("pending");
      const oid = sellOrderOid(order);
      const timeline = appendTimeline("Sell: Team contacted seller", "Marked as contacted");
      const flowSteps = sellFlowStepsForStatus("Awaiting Team Contact");
      await patchOrder({
        status: "Awaiting Team Contact",
        flowSteps,
        timeline,
        currentStep: 1,
      });
      dispatch?.({
        type: "UPDATE_ORDER_STATUS",
        payload: {
          orderId: oid,
          status: "Awaiting Team Contact",
        },
      });
      onSellGlobalStepChange?.(2);
      toast.success("Team contact recorded");
    } catch (err) {
      toast.error(safeApiErrorMessage(err, "Failed to create call history"));
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmContact = async () => {
    setLoading(true);
    try {
      await ensureSellContactHistory("verified");
      const now = new Date().toISOString();
      const oid = sellOrderOid(order);
      const timeline = appendTimeline("Sell: Contact verified", "Sample test phase");
      const flowSteps = sellFlowStepsForStatus("Sample Test Required");
      await patchOrder({
        status: "Sample Test Required",
        contactVerified: true,
        contactVerifiedAt: now,
        flowSteps,
        timeline,
        currentStep: 1,
      });
      dispatch?.({
        type: "UPDATE_ORDER_STATUS",
        payload: {
          orderId: oid,
          status: "Sample Test Required",
          contactVerified: true,
          contactVerifiedAt: now,
        },
      });
      dispatch?.({
        type: "UPDATE_ORDER",
        payload: {
          ...order,
          status: "Sample Test Required",
          contactVerified: true,
          contactVerifiedAt: now,
          flowSteps,
          timeline,
          currentStep: 1,
        },
      });
      onSellGlobalStepChange?.(3);
      toast.success("Contact confirmed — proceed with testing");
    } catch (err) {
      toast.error(safeApiErrorMessage(err, "Failed to verify call history"));
    } finally {
      setLoading(false);
    }
  };

  const handleAssignLab = async () => {
    if (!selectedLab) return;
    setLoading(true);
    try {
      dispatch?.({ type: "SET_ORDER_TESTING", payload: { orderId: order.id, type: "Sell", testingLab: selectedLab } });
      await patchOrder({ testingLab: selectedLab });
      toast.success(`${selectedLab} saved`);
    } catch {
      toast.error("Failed to save lab");
    } finally {
      setLoading(false);
    }
  };

  type SavePaymentOverrides = Partial<{
    paymentType: "LC" | "BankTransfer";
    lcNumber: string;
    issuingBank: string;
    lcAmount: string;
    lcExpiry: string;
    transferRef: string;
    transferBankName: string;
    transferAmount: string;
    paymentNotes: string;
    paymentIssuedAt: string;
    transferDate: string;
    currency: string;
    swift: string;
    transferAccountNumber: string;
  }>;

  const handleSavePayment = async (overrides?: SavePaymentOverrides) => {
    const selectedPaymentType = overrides?.paymentType ?? paymentType;
    const lcNum = overrides?.lcNumber ?? lcNumber;
    const issBank = overrides?.issuingBank ?? issuingBank;
    const lcAmtStr = overrides?.lcAmount ?? lcAmount;
    const lcExpComb = overrides?.lcExpiry ?? lcExpiry;
    const trRef = overrides?.transferRef ?? transferRef;
    const trBank = overrides?.transferBankName ?? transferBankName;
    const trAmtStr = overrides?.transferAmount ?? transferAmount;
    const payNotesComb = overrides?.paymentNotes ?? paymentNotes;
    const trDateComb = overrides?.transferDate ?? transferDate;
    const payCurrency = overrides?.currency ?? sellPayCurrency ?? order.currency ?? "USD";
    const swiftComb = overrides?.swift ?? sellTransferSwift ?? (order as Order & { swift?: string }).swift ?? "";
    const acctComb = overrides?.transferAccountNumber ?? sellTransferAccount ?? "";
    const lcAmt = lcAmtStr ? parseFloat(String(lcAmtStr).replace(/[^0-9.-]/g, "")) : undefined;
    const trAmt = trAmtStr ? parseFloat(String(trAmtStr).replace(/[^0-9.-]/g, "")) : undefined;
    if (selectedPaymentType === "LC") {
      if (!lcNum.trim() || !issBank.trim()) {
        toast.error("LC number and issuing bank required");
        return;
      }
      if (lcAmt == null || Number.isNaN(lcAmt)) {
        toast.error("LC amount required");
        return;
      }
    } else {
      if (!trRef.trim() || !trBank.trim()) {
        toast.error("Transfer reference and bank name required");
        return;
      }
      if (!acctComb.trim()) {
        toast.error("Account number is required for bank transfer");
        return;
      }
      if (!swiftComb.trim()) {
        toast.error("SWIFT code is required for bank transfer");
        return;
      }
      if (trAmt == null || Number.isNaN(trAmt)) {
        toast.error("Transfer amount required");
        return;
      }
    }
    setLoading(true);
    const oid = sellOrderOid(order);
    const now = overrides?.paymentIssuedAt ?? new Date().toISOString();
    try {
      const paymentPatch =
        selectedPaymentType === "LC"
          ? {
              paymentType: "LC" as const,
              lcNumber: lcNum.trim(),
              issuingBank: issBank.trim(),
              lcAmount: lcAmt,
              lcExpiry: lcExpComb.trim() || undefined,
              lcTerms: lcTerms.trim() || undefined,
              transferRef: trRef.trim() || undefined,
              paymentNotes: payNotesComb.trim() || undefined,
              paymentIssuedAt: now,
              status: "Payment Initiated",
              currency: payCurrency,
              paymentCurrency: payCurrency,
            }
          : {
              paymentType: "BankTransfer" as const,
              transferBankName: trBank.trim(),
              transferRef: trRef.trim(),
              transferAmount: trAmt,
              transferDate: trDateComb.trim() || undefined,
              paymentNotes: payNotesComb.trim() || undefined,
              paymentIssuedAt: now,
              status: "Payment Initiated",
              swift: swiftComb.trim(),
              transferAccountNumber: acctComb.trim(),
              currency: payCurrency,
              paymentCurrency: payCurrency,
            };
      const timeline = appendTimeline(
        selectedPaymentType === "LC" ? "Sell: LC issued" : "Sell: Bank transfer recorded",
        selectedPaymentType === "LC" ? lcNum : trRef,
      );
      const flowSteps = sellFlowStepsForStatus("Payment Initiated");
      await patchOrder({ ...(paymentPatch as Record<string, unknown>), flowSteps, timeline, currentStep: 3 });

      dispatch?.({
        type: "UPDATE_ORDER_PAYMENT",
        payload: {
          orderId: oid,
          paymentType: selectedPaymentType,
          paymentData: {
            lcNumber: lcNum.trim(),
            issuingBank: issBank.trim(),
            lcAmount: lcAmt,
            lcExpiry: lcExpComb.trim() || undefined,
            lcTerms: lcTerms.trim() || undefined,
            transferBankName: trBank.trim(),
            transferRef: trRef.trim(),
            transferAmount: trAmt,
            transferDate: trDateComb.trim() || undefined,
            paymentNotes: payNotesComb.trim() || undefined,
            paymentIssuedAt: now,
            flowSteps,
            timeline,
            status: "Payment Initiated",
            currentStep: 3,
            currency: payCurrency,
            swift: selectedPaymentType === "BankTransfer" ? swiftComb.trim() : undefined,
            transferAccountNumber: selectedPaymentType === "BankTransfer" ? acctComb.trim() : undefined,
          },
        },
      } as DashboardAction);
      dispatch?.({
        type: "UPDATE_ORDER_STATUS",
        payload: {
          orderId: oid,
          status: "Payment Initiated",
          currentStep: 2,
          paymentIssuedAt: now,
          timeline,
        },
      });

      try {
        const formattedAmount = `$${Number((selectedPaymentType === "LC" ? lcAmt : trAmt) ?? 0).toLocaleString()}`;
        const txBody = {
          orderId: oid,
          userId: order.userId,
          type: "Sell",
          orderType: "Sell",
          status: "Payment Initiated",
          paymentType: selectedPaymentType,
          amount: selectedPaymentType === "LC" ? lcAmt : trAmt,
          reference: selectedPaymentType === "LC" ? lcNum.trim() : trRef.trim(),
          issuingBank: selectedPaymentType === "LC" ? issBank.trim() : trBank.trim(),
          initiatedAt: now,
          mineral: order.mineral,
          aiEstimate: order.aiEstimatedAmount ?? "$0",
          finalAmount: formattedAmount,
          netAmount: formattedAmount,
          serviceFee: "$0",
          currency: payCurrency,
          method: selectedPaymentType === "LC" ? "Bank Transfer" : "Bank Transfer",
          paymentDetails: {
            paymentType: selectedPaymentType,
            lcNumber: lcNum.trim(),
            issuingBank: issBank.trim(),
            lcAmount: lcAmt,
            lcExpiry: lcExpComb.trim() || undefined,
            lcTerms: lcTerms.trim() || undefined,
            transferBankName: trBank.trim(),
            transferRef: trRef.trim(),
            transferAmount: trAmt,
            transferDate: trDateComb.trim() || undefined,
            initiatedAt: now,
            currency: payCurrency,
            swiftBic: selectedPaymentType === "BankTransfer" ? swiftComb.trim() : undefined,
            maskedAccount: selectedPaymentType === "BankTransfer" ? acctComb.trim() : undefined,
          },
          settlementNote: "Sell payment initiated",
        };
        const created = await createTransaction(txBody);
        const normalizedTx = {
          ...created,
          status: "Payment Initiated",
        };
        try {
          await apiUpdateTransaction(created.id, {
            status: "Payment Initiated",
          });
        } catch {
          // Keep UI consistent even if backend patch fails.
        }
        dispatch?.({ type: "ADD_TRANSACTION", payload: apiTransactionToStore(normalizedTx) });
      } catch {
        toast.warning("Payment saved but transaction record failed — retry from the Transaction tab");
      }

      onSellGlobalStepChange?.(5);
      await notifyPayment();
      const at = new Date().toLocaleString();
      setLastEdited((p) => ({ ...p, payment: at }));
      toast.success("Payment saved");
    } catch {
      toast.error("Failed to save payment");
    } finally {
      setLoading(false);
    }
  };

  const handleFillDummyData = () => {
    setSellPayType("LC");
    setLcNumber("LC-2026-MB-001");
    setIssuingBank("HDFC Bank");
    setLcExpiry("2026-06-30");
    setSellPayAmount("1500");
    setSellPayCurrency("USD");
    setSellPayReference("REF-MB-2026-001");
    setSellPayNotes("LC payment for Silver Grain 25g - MB test order");
    setSellPayIssuedDate("2026-05-13");
    toast.success("Step 4 payment data filled");
  };

  const handleInitiatePayment = async () => {
    if (!sellPayType) {
      toast.error("Please select payment type");
      return;
    }
    if (!sellPayAmount.trim()) {
      toast.error("Please enter payment amount");
      return;
    }
    if (sellPayType === "LC") {
      if (!lcNumber.trim() || !issuingBank.trim()) {
        toast.error("LC number and issuing bank are required");
        return;
      }
      if (!lcExpiry.trim()) {
        toast.error("LC expiry date is required");
        return;
      }
    } else {
      if (!transferBankName.trim()) {
        toast.error("Bank name is required");
        return;
      }
      if (!sellTransferAccount.trim()) {
        toast.error("Account number is required");
        return;
      }
      if (!sellTransferSwift.trim()) {
        toast.error("SWIFT code is required");
        return;
      }
    }
    const issued =
      sellPayIssuedDate.trim() !== ""
        ? new Date(`${sellPayIssuedDate.trim()}T12:00:00`).toISOString()
        : new Date().toISOString();
    const ref = sellPayReference.trim();
    const notes = sellPayNotes.trim();
    const cur = sellPayCurrency.trim() || order.currency || "USD";
    if (sellPayType === "LC") {
      await handleSavePayment({
        paymentType: "LC",
        lcNumber: lcNumber.trim(),
        issuingBank: issuingBank.trim(),
        lcAmount: sellPayAmount.trim(),
        lcExpiry: lcExpiry.trim(),
        transferRef: ref || undefined,
        paymentNotes: notes,
        paymentIssuedAt: issued,
        transferDate: sellPayIssuedDate.trim() || undefined,
        currency: cur,
      });
    } else {
      await handleSavePayment({
        paymentType: "BankTransfer",
        transferRef: ref || "—",
        transferBankName: transferBankName.trim(),
        transferAmount: sellPayAmount.trim(),
        paymentNotes: notes,
        paymentIssuedAt: issued,
        transferDate: sellPayIssuedDate.trim() || undefined,
        currency: cur,
        swift: sellTransferSwift.trim(),
        transferAccountNumber: sellTransferAccount.trim(),
      });
    }
  };

  const handleMarkMineralCollected = async () => {
    if (!mineralCollectionDate.trim()) {
      toast.error("Please enter collection date");
      return;
    }
    setLoading(true);
    try {
      const collectedIso = new Date(`${mineralCollectionDate.trim()}T12:00:00`).toISOString();
      const timeline = appendTimeline("Sell: Mineral collected", mineralCollectionNotes.trim() || "");
      const ext = {
        mineralCollectedBy: mineralCollectedBy.trim() || undefined,
        collectionCollectedBy: mineralCollectedBy.trim() || undefined,
        collectionLocation: mineralCollectionLocation.trim() || undefined,
        collectionNotes: mineralCollectionNotes.trim() || undefined,
      };
      await patchOrder({
        mineralCollected: true,
        mineralCollectedAt: collectedIso,
        timeline,
        ...ext,
      });
      dispatch?.({
        type: "UPDATE_ORDER_MINERAL_COLLECTED",
        payload: { orderId: order.id, mineralCollected: true, mineralCollectedAt: collectedIso },
      });
      const tl = appendTimeline("Sell: Mineral collected", mineralCollectionNotes.trim() || "");
      const markCollectedPayload = {
        ...order,
        mineralCollected: true,
        mineralCollectedAt: collectedIso,
        timeline: tl,
        ...ext,
      } as Order;
      dispatch?.({
        type: "UPDATE_ORDER",
        payload: markCollectedPayload,
      });
      const at = new Date().toLocaleString();
      setLastEdited((p) => ({ ...p, mineral: at }));
      setEditingMineral(false);
      toast.success("Mineral collected recorded");
    } catch {
      toast.error("Failed to save");
    } finally {
      setLoading(false);
    }
  };

  const handleStep5CombinedRelease = async () => {
    const dateStr = mineralCollectionDate.trim();
    if (!dateStr) {
      toast.error("Please enter collection date");
      return;
    }
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    const coll = new Date(`${dateStr}T12:00:00`);
    if (Number.isNaN(coll.getTime())) {
      toast.error("Please enter collection date");
      return;
    }
    if (coll.getTime() > endOfToday.getTime()) {
      toast.error("Collection date cannot be in the future");
      return;
    }
    const carrierName = logisticsCarrierName.trim();
    const trackingNumber = logisticsTrackingNumber.trim();
    const trackingUrl = logisticsTrackingUrl.trim();
    if (!carrierName) {
      toast.error("Please enter carrier name");
      return;
    }
    if (!trackingNumber) {
      toast.error("Please enter tracking number");
      return;
    }
    if (trackingUrl && !/^https?:\/\//i.test(trackingUrl)) {
      toast.error("Please enter a valid tracking URL starting with http:// or https://");
      return;
    }
    setStep5Saving(true);
    const collectedIso = coll.toISOString();
    const ext = {
      mineralCollectedBy: mineralCollectedBy.trim() || undefined,
      collectionCollectedBy: mineralCollectedBy.trim() || undefined,
      collectionLocation: mineralCollectionLocation.trim() || undefined,
      collectionNotes: mineralCollectionNotes.trim() || undefined,
    };
    const timelineColl = appendTimeline("Sell: Mineral collected", mineralCollectionNotes.trim() || "");
    try {
      await patchOrder({
        mineralCollected: true,
        mineralCollectedAt: collectedIso,
        timeline: timelineColl,
        transportCost: transportCost ? Number(transportCost) : undefined,
        insuranceAmount: insuranceAmount ? Number(insuranceAmount) : undefined,
        platformFee: platformFee ? Number(platformFee) : undefined,
        logisticsCarrier: carrierName,
        carrierName,
        logisticsTracking: trackingNumber,
        trackingNumber,
        logisticsTrackingUrl: trackingUrl || undefined,
        trackingUrl: trackingUrl || undefined,
        ...ext,
      });
      dispatch?.({
        type: "UPDATE_ORDER_MINERAL_COLLECTED",
        payload: { orderId: order.id, mineralCollected: true, mineralCollectedAt: collectedIso },
      });
      const step5CollectionPayload = {
        ...order,
        mineralCollected: true,
        mineralCollectedAt: collectedIso,
        timeline: timelineColl,
        ...ext,
      } as Order;
      dispatch?.({
        type: "UPDATE_ORDER",
        payload: step5CollectionPayload,
      });
    } catch {
      toast.error("Failed to save collection details. Please try again.");
      setStep5Saving(false);
      return;
    }
    try {
      const notesCombined = mergeLogisticsNotes(logisticsEstimatedDelivery, logisticsNotes);
      const shippingAmountNum = logisticsShippingAmount.trim() ? Number(logisticsShippingAmount) : undefined;
      await createShipment({
        orderId: order.id,
        carrier: carrierName,
        trackingNumber,
        trackingUrl: trackingUrl || undefined,
        contact: logisticsContact.trim(),
        shippingAmount: shippingAmountNum,
        notes: notesCombined,
      });
      const savedAt = new Date().toISOString();
      const timelineLog = [
        ...(Array.isArray(order.timeline) ? order.timeline : []),
        { step: "Logistics Assigned", status: "in_progress", timestamp: savedAt },
      ];
      await patchOrder({
        status: "Logistics In Progress",
        currentStep: 3,
        timeline: timelineLog,
      });
      dispatch?.({
        type: "SET_LOGISTICS_DETAILS",
        payload: {
          orderId: order.id,
          carrierName,
          trackingNumber,
          trackingUrl: trackingUrl || "",
          qrPayload: trackingUrl || "",
          contactPhone: logisticsContact.trim(),
          contactEmail: "",
          notes: notesCombined,
          shippingAmount: logisticsShippingAmount.trim() || undefined,
          updatedAt: savedAt,
        },
      });
      dispatch?.({
        type: "UPDATE_ORDER_STATUS",
        payload: { orderId: order.id, status: "Logistics In Progress", currentStep: 3, timeline: timelineLog },
      });
    } catch {
      toast.error("Collection saved but logistics failed. Please re-enter logistics details.");
      setStep5Saving(false);
      return;
    }
    const tx = sellRelatedTx;
    if (tx) {
      try {
        await apiUpdateTransaction(tx.id, { status: "Released" } as Record<string, unknown>);
        dispatch?.({
          type: "UPDATE_TRANSACTION",
          payload: { ...tx, status: "Released" as unknown as Transaction["status"] },
        });
      } catch {
        toast.error("Collection and logistics saved but transaction update failed.");
        setStep5Saving(false);
        return;
      }
    }
    try {
      await performSellOrderComplete();
    } catch {
      toast.error("Failed to finalize order — please try again");
      setStep5Saving(false);
      return;
    }
    const at = new Date().toLocaleString();
    setLastEdited((p) => ({ ...p, mineral: at, logistics: at }));
    setEditingMineral(false);
    setEditingLogistics(false);
    dispatch?.({
      type: "UPDATE_ORDER",
      payload: {
        id: order.id,
        logisticsCarrier: logisticsCarrierName.trim() || undefined,
        carrierName: logisticsCarrierName.trim() || undefined,
        logisticsTracking: logisticsTrackingNumber.trim() || undefined,
        trackingNumber: logisticsTrackingNumber.trim() || undefined,
        logisticsTrackingUrl: logisticsTrackingUrl.trim() || undefined,
        trackingUrl: logisticsTrackingUrl.trim() || undefined,
        logisticsEstimatedDelivery: logisticsEstimatedDelivery || undefined,
        collectionLocation: mineralCollectionLocation.trim() || undefined,
        mineralCollectedBy: mineralCollectedBy.trim() || undefined,
        collectionNotes: mineralCollectionNotes.trim() || undefined,
        transportCost: transportCost ? Number(transportCost) : undefined,
        insuranceAmount: insuranceAmount ? Number(insuranceAmount) : undefined,
        platformFee: platformFee ? Number(platformFee) : undefined,
      } as any,
    });
    setEditingStep5(false);
    setStep5ReleaseConfirmOpen(false);
    toast.success("Payment released and order completed");
    setStep5Saving(false);
  };

  const handleConfirmTestingStep = () => {
    if (!testingDetail) {
      toast.error("Please assign testing team first via Open Testing Page");
      return;
    }
    void handleConfirmTestingInline();
  };

  const beginEditContact = () => {
    const o = order as Order & { contactMethod?: "Call" | "Email" | "Chat"; contactNotes?: string };
    setContactMethodEdit(o.contactMethod ?? "Call");
    setContactNotesEdit(o.contactNotes ?? "");
    setEditingContact(true);
  };

  const saveContactEdit = async () => {
    if (!contactMethodEdit) {
      toast.error("Contact method is required");
      return;
    }
    if (!contactNotesEdit.trim()) {
      toast.error("Contact notes are required");
      return;
    }
    try {
      await patchOrder({ contactMethod: contactMethodEdit, contactNotes: contactNotesEdit.trim() });
      dispatch?.({
        type: "UPDATE_ORDER",
        payload: { ...(order as Order), contactMethod: contactMethodEdit, contactNotes: contactNotesEdit.trim() } as Order,
      });
      const editedAt = new Date().toLocaleString();
      setLastEdited((p) => ({ ...p, contact: editedAt }));
      setEditingContact(false);
      toast.success("Contact details updated");
    } catch (err) {
      toast.error(safeApiErrorMessage(err, "Failed to update contact details"));
    }
  };

  const logSellContactEvent = async (event: string, contactMethod?: "Mobile" | "Email", note?: string) => {
    const phone = sellerPhone.trim();
    if (!phone) {
      toast.error("Seller phone number is required to log contact");
      return;
    }
    const admin = adminName(adminState);
    const method: "Mobile" | "Email" = contactMethod === "Email" ? "Email" : "Mobile";
    const entryType: "call" | "email" = method === "Email" ? "email" : "call";
    try {
      const created = await createCallHistory({
        phoneNumber: phone,
        orderId: sellOrderMongoId,
        userId: order.userId,
        userName: sellerName,
        contextLabel: `${order.orderId || sellOrderMongoId} (${sellerName})`,
        note: note?.trim() || event,
        admin,
        teamMembers: [admin],
        contactMethod: method,
        type: entryType,
        status: "pending",
      });
      const entry: CallHistoryEntry = {
        ...apiCallHistoryToStore(created),
        normalizedPhone: created.normalizedPhone || normalizePhone(phone),
      };
      dispatch?.({ type: "ADD_CALL_HISTORY", payload: entry });
      toast.success(`${event} saved to contact history`);
    } catch (err) {
      toast.error(safeApiErrorMessage(err, "Failed to log contact attempt"));
    }
  };

  const beginEditTesting = () => {
    const internal = (testingDetail?.internal ?? {}) as Record<string, unknown>;
    setTestingCompany(String(internal.company ?? ""));
    setTestingCompanyOther("");
    setTestingAgent(String(internal.agent ?? ""));
    setTestingVisitDate(String(internal.visitDate ?? ""));
    setTestingTestType(String(internal.testType ?? ""));
    setTestingCost(String(internal.testingCost ?? internal.testCost ?? ""));
    setInvoiceNumber(String(internal.invoiceNumber ?? internal.invoice ?? ""));
    setTestingPayStatus(String(internal.testingPayStatus ?? internal.payStatus ?? ""));
    setTestingVisitLocation(String(testingDetail?.customer?.location ?? ""));
    setTestingInternalNotes(String(internal.internalNotes ?? internal.notes ?? ""));
    setTeamMember(String(internal.teamMember ?? ""));
    setTestingErrors({});
    setTestingFormOpen(true);
    setEditingTesting(true);
  };

  const saveTestingEdit = async () => {
    if (!testingDetail?.activeTestId) {
      toast.error("No testing record found");
      return;
    }
    if (!testingCompany.trim() || !testingAgent.trim() || !testingVisitDate.trim() || !testingTestType.trim()) {
      toast.error("Company, agent, visit date, and test type are required");
      return;
    }
    try {
      await updateTestingOrder(testingDetail.activeTestId, {
        company: testingCompany.trim(),
        agent: testingAgent.trim(),
        visitDate: testingVisitDate.trim(),
        testType: testingTestType.trim(),
        testingCost: testingCost.trim() ? Number(testingCost) : undefined,
        invoiceNumber: invoiceNumber.trim() || undefined,
        testingPayStatus: testingPayStatus || undefined,
        visitLocation: testingVisitLocation.trim() || undefined,
        internalNotes: testingInternalNotes.trim() || undefined,
        teamMember: teamMember.trim() || undefined,
      });
      const updatedRecord = {
        ...((testingDetail as unknown) as Record<string, unknown>),
        internal: {
          ...(testingDetail.internal as Record<string, unknown>),
          company: testingCompany.trim(),
          agent: testingAgent.trim(),
          visitDate: testingVisitDate.trim(),
          testType: testingTestType.trim(),
          testingCost: testingCost.trim(),
          invoiceNumber: invoiceNumber.trim(),
          testingPayStatus,
          teamMember: teamMember.trim(),
          notes: testingInternalNotes.trim(),
        },
        customer: {
          ...(testingDetail.customer as Record<string, unknown>),
          location: testingVisitLocation.trim(),
        },
      };
      dispatch?.({
        type: "SET_TESTING_DETAILS",
        payload: { orderId: sellOrderOid(order), record: (updatedRecord as unknown) as Record<string, unknown> } as never,
      });
      const editedAt = new Date().toLocaleString();
      setLastEdited((p) => ({ ...p, testing: editedAt }));
      setEditingTesting(false);
      toast.success("Testing details updated");
    } catch (err) {
      toast.error(safeApiErrorMessage(err, "Failed to update testing details"));
    }
  };

  const beginEditPayment = () => {
    const pt = inferSellPaymentType(order, sellRelatedTx);
    const ox = order as Order & { transferAccountNumber?: string; paymentCurrency?: string };
    const pd = (sellRelatedTx?.paymentDetails ?? {}) as {
      lcAmount?: number;
      transferAmount?: number;
      transferRef?: string;
    };
    setSellPayType(pt);
    setSellPayAmount(
      pt === "LC"
        ? String(order.lcAmount ?? pd.lcAmount ?? "")
        : String(order.transferAmount ?? pd.transferAmount ?? ""),
    );
    setSellPayReference(String(order.transferRef ?? pd.transferRef ?? ""));
    setSellTransferAccount(ox.transferAccountNumber ?? "");
    setSellTransferSwift((order as Order & { swift?: string }).swift ?? "");
    setSellPayCurrency(ox.paymentCurrency ?? order.currency ?? "USD");
    const issued = order.paymentIssuedAt ? String(order.paymentIssuedAt) : "";
    setSellPayIssuedDate(issued.length >= 10 ? issued.slice(0, 10) : "");
    setSellPayNotes(order.paymentNotes ?? "");
    setPaymentType(pt);
    setLcNumber(order.lcNumber ?? "");
    setIssuingBank(order.issuingBank ?? "");
    setLcAmount(order.lcAmount != null ? String(order.lcAmount) : "");
    setLcExpiry(order.lcExpiry ?? "");
    setLcTerms(order.lcTerms ?? "");
    setTransferBankName(order.transferBankName ?? "");
    setTransferRef(order.transferRef ?? "");
    setTransferAmount(order.transferAmount != null ? String(order.transferAmount) : "");
    setTransferDate(order.transferDate ?? "");
    setPaymentNotes(order.paymentNotes ?? "");
    setEditingPayment(true);
  };

  const savePaymentEdit = async () => {
    if (!sellPayType) {
      toast.error("Please select payment type");
      return;
    }
    if (!sellPayAmount.trim()) {
      toast.error("Please enter payment amount");
      return;
    }
    if (sellPayType === "LC") {
      if (!lcNumber.trim() || !issuingBank.trim() || !lcExpiry.trim()) {
        toast.error("LC number, issuing bank, and expiry are required");
        return;
      }
    } else {
      if (!transferBankName.trim() || !sellTransferAccount.trim() || !sellTransferSwift.trim()) {
        toast.error("Bank name, account number, and SWIFT are required");
        return;
      }
    }
    const ref = sellPayReference.trim();
    const notes = sellPayNotes.trim();
    const issuedRaw = sellPayIssuedDate.trim();
    const amt = Number(String(sellPayAmount).replace(/[^0-9.-]/g, ""));
    if (Number.isNaN(amt)) {
      toast.error("Please enter a valid payment amount");
      return;
    }
    try {
      const paymentIssuedAt =
        issuedRaw !== "" ? new Date(`${issuedRaw}T12:00:00`).toISOString() : order.paymentIssuedAt || new Date().toISOString();
      const cur = sellPayCurrency.trim() || order.currency || "USD";
      const formattedAmount = `$${amt.toLocaleString()}`;
      const patch =
        sellPayType === "LC"
          ? {
              paymentType: "LC" as const,
              lcNumber: lcNumber.trim(),
              issuingBank: issuingBank.trim(),
              lcAmount: amt,
              transferAmount: null,
              lcExpiry: lcExpiry.trim() || undefined,
              lcTerms: lcTerms.trim() || undefined,
              paymentNotes: notes || undefined,
              paymentIssuedAt,
              currency: cur,
              paymentCurrency: cur,
              transferRef: ref || undefined,
            }
          : {
              paymentType: "BankTransfer" as const,
              transferBankName: transferBankName.trim(),
              transferRef: ref || "—",
              transferAmount: amt,
              lcAmount: null,
              transferDate: issuedRaw || order.transferDate?.trim() || undefined,
              paymentNotes: notes || undefined,
              paymentIssuedAt,
              currency: cur,
              paymentCurrency: cur,
              swift: sellTransferSwift.trim(),
              transferAccountNumber: sellTransferAccount.trim(),
            };
      await patchOrder(patch as Record<string, unknown>);
      dispatch?.({
        type: "UPDATE_ORDER_PAYMENT",
        payload: {
          orderId: sellOrderOid(order),
          payment: {
            ...patch,
            paymentType: sellPayType,
            paymentIssuedAt,
          },
        },
      });
      if (sellRelatedTx?.id) {
        const prevPd = (sellRelatedTx.paymentDetails ?? {}) as Record<string, unknown>;
        const paymentDetails =
          sellPayType === "LC"
            ? {
                ...prevPd,
                paymentType: "LC",
                lcNumber: lcNumber.trim(),
                issuingBank: issuingBank.trim(),
                lcAmount: amt,
                lcExpiry: lcExpiry.trim() || undefined,
                lcTerms: lcTerms.trim() || undefined,
                currency: cur,
              }
            : {
                ...prevPd,
                paymentType: "BankTransfer",
                transferBankName: transferBankName.trim(),
                transferRef: ref || "—",
                transferAmount: amt,
                transferDate: issuedRaw || undefined,
                swiftBic: sellTransferSwift.trim(),
                maskedAccount: sellTransferAccount.trim(),
                currency: cur,
              };
        try {
          const updatedTx = await apiUpdateTransaction(sellRelatedTx.id, {
            finalAmount: formattedAmount,
            currency: cur,
            paymentDetails,
          } as Record<string, unknown>);
          if (updatedTx && dispatch) {
            dispatch({
              type: "UPDATE_TRANSACTION",
              payload: apiTransactionToStore(updatedTx),
            });
          }
        } catch {
          /* order patch is source of truth */
        }
      }
      setPaymentType(sellPayType);
      setLcAmount(sellPayType === "LC" ? String(amt) : "");
      setTransferAmount(sellPayType === "BankTransfer" ? String(amt) : "");
      setSellPayAmount(String(amt));
      const editedAt = new Date().toLocaleString();
      setLastEdited((p) => ({ ...p, payment: editedAt }));
      setEditingPayment(false);
      toast.success("Payment details updated");
    } catch (err) {
      toast.error(safeApiErrorMessage(err, "Failed to update payment details"));
    }
  };

  const beginEditLogistics = () => {
    const o = order as Order & {
      mineralCollectedBy?: string;
      collectionCollectedBy?: string;
      collectionLocation?: string;
      collectionNotes?: string;
    };
    if (order.mineralCollectedAt) {
      const raw = String(order.mineralCollectedAt);
      setMineralCollectionDate(raw.length >= 10 ? raw.slice(0, 10) : "");
    }
    setMineralCollectedBy(o.mineralCollectedBy ?? o.collectionCollectedBy ?? step5CollectedByAutofill);
    setMineralCollectionLocation(o.collectionLocation ?? step5CollectionAddressAutofill);
    setMineralCollectionNotes(o.collectionNotes ?? "");
    setTransportCost(order.transportCost != null ? String(order.transportCost) : "");
    setInsuranceAmount(order.insuranceAmount != null ? String(order.insuranceAmount) : "");
    setPlatformFee(order.platformFee != null ? String(order.platformFee) : "");
    setLogisticsCarrierName(logisticsForComplete?.carrierName ?? "");
    setLogisticsTrackingNumber(logisticsForComplete?.trackingNumber ?? "");
    setLogisticsTrackingUrl(logisticsForComplete?.trackingUrl ?? "");
    setLogisticsContact(logisticsForComplete?.contactPhone ?? "");
    setLogisticsShippingAmount(logisticsForComplete?.shippingAmount ?? "");
    const parsed = parseEtaFromNotes(logisticsForComplete?.notes ?? "");
    setLogisticsEstimatedDelivery(parsed.eta);
    setLogisticsNotes(parsed.rest);
    setCollectedAtEdit(order.mineralCollectedAt ? String(order.mineralCollectedAt) : "");
    setLogisticsErrors({});
    setEditingLogistics(true);
  };

  const beginEditStep5 = () => {
    beginEditLogistics();
    setEditingStep5(true);
  };

  const saveLogisticsEdit = async () => {
    if (!logisticsCarrierName.trim() || !logisticsTrackingNumber.trim()) {
      toast.error("Carrier and tracking number are required");
      return;
    }
    if (logisticsTrackingUrl.trim() && !/^https?:\/\//i.test(logisticsTrackingUrl.trim())) {
      toast.error("Please enter a valid tracking URL starting with http:// or https://");
      return;
    }
    setLogisticsSaving(true);
    try {
      const notesMerged = mergeLogisticsNotes(logisticsEstimatedDelivery, logisticsNotes);
      const collectionFields = {
        logisticsCarrier: logisticsCarrierName.trim() || undefined,
        carrierName: logisticsCarrierName.trim() || undefined,
        logisticsTracking: logisticsTrackingNumber.trim() || undefined,
        trackingNumber: logisticsTrackingNumber.trim() || undefined,
        logisticsTrackingUrl: logisticsTrackingUrl.trim() || undefined,
        trackingUrl: logisticsTrackingUrl.trim() || undefined,
        logisticsEstimatedDelivery: logisticsEstimatedDelivery || undefined,
        mineralCollected: true,
        mineralCollectedAt:
          mineralCollectionDate.trim() ||
          (order.mineralCollectedAt ? String(order.mineralCollectedAt) : new Date().toISOString()),
        mineralCollectedBy: mineralCollectedBy.trim() || undefined,
        collectionCollectedBy: mineralCollectedBy.trim() || undefined,
        collectionLocation: mineralCollectionLocation.trim() || undefined,
        collectionNotes: mineralCollectionNotes.trim() || undefined,
        transportCost: transportCost ? Number(transportCost) : undefined,
        insuranceAmount: insuranceAmount ? Number(insuranceAmount) : undefined,
        platformFee: platformFee ? Number(platformFee) : undefined,
      };
      const shipmentBody = {
        orderId: order.id,
        carrier: logisticsCarrierName.trim(),
        trackingNumber: logisticsTrackingNumber.trim(),
        trackingUrl: logisticsTrackingUrl.trim() || undefined,
        contact: logisticsContact.trim(),
        shippingAmount: logisticsShippingAmount.trim() ? Number(logisticsShippingAmount) : undefined,
        notes: notesMerged,
      };
      const existingShipments = await fetchShipments({ orderId: order.id });
      const existing = Array.isArray(existingShipments) ? existingShipments[0] : undefined;
      if (existing?.id) {
        await updateShipment(existing.id, shipmentBody);
      } else {
        await createShipment(shipmentBody);
      }
      dispatch?.({
        type: "SET_LOGISTICS_DETAILS",
        payload: {
          orderId: order.id,
          carrierName: logisticsCarrierName.trim(),
          trackingNumber: logisticsTrackingNumber.trim(),
          trackingUrl: logisticsTrackingUrl.trim(),
          qrPayload: logisticsTrackingUrl.trim(),
          contactPhone: logisticsContact.trim(),
          contactEmail: "",
          notes: notesMerged,
          shippingAmount: logisticsShippingAmount.trim() || undefined,
          updatedAt: new Date().toISOString(),
        },
      });
      const orderPatch = {
        ...collectionFields,
        ...(collectedAtEdit.trim()
          ? { mineralCollectedAt: collectedAtEdit.trim(), mineralCollected: true }
          : {}),
        ...(mineralCollectionDate.trim() && !collectedAtEdit.trim()
          ? { mineralCollectedAt: new Date(`${mineralCollectionDate}T12:00:00`).toISOString() }
          : {}),
      };
      await patchOrder(orderPatch as Record<string, unknown>);
      const editedAt = new Date().toLocaleString();
      setLastEdited((p) => ({ ...p, logistics: editedAt, mineral: editedAt }));
      setEditingLogistics(false);
      setEditingStep5(false);
      toast.success("Logistics details updated");
    } catch (err) {
      toast.error(safeApiErrorMessage(err, "Failed to update logistics details"));
    } finally {
      setLogisticsSaving(false);
    }
  };

  const stepLabel = `Step ${globalStep}/6`;
  type StepCardVariant = "done" | "active" | "pending";

  const stepCardClass = (variant: StepCardVariant) =>
    variant === "pending"
      ? "bg-white rounded-lg border border-slate-200 shadow-sm mb-4 p-4 opacity-[0.8]"
      : "bg-white rounded-lg border border-slate-200 shadow-sm mb-4 p-4";

  const stepIndicatorClass = (variant: StepCardVariant) =>
    variant === "done"
      ? "w-7 h-7 rounded-full flex items-center justify-center text-sm font-semibold flex-shrink-0 bg-emerald-600 text-white"
      : variant === "active"
        ? "w-7 h-7 rounded-full flex items-center justify-center text-sm font-semibold flex-shrink-0 border border-slate-300 bg-white text-slate-700"
        : "w-7 h-7 rounded-full flex items-center justify-center text-sm font-semibold flex-shrink-0 border border-slate-300 bg-white text-slate-500";

  const stepTitleClass = (variant: StepCardVariant) =>
    variant === "pending" ? "font-semibold text-slate-500 text-sm" : "font-semibold text-slate-900 text-sm";

  const stepTextClass = (variant: StepCardVariant) => (variant === "pending" ? "text-[12px] text-[#9ca3af]" : "text-[12px] text-[#6b7280]");

  const renderConnector = (done: boolean) => (
    <div className="flex justify-center">
      <div className={`h-6 w-[2px] rounded-full ${done ? "bg-[#86efac]" : "bg-[#e5e7eb]"}`} />
    </div>
  );

  const submittedTs =
    findTimelineTimestamp(order.timeline as unknown[] | undefined, (s) => s.toLowerCase().includes("contact") || s.toLowerCase().includes("submitted")) || "";
  const contactConfirmedTs =
    findTimelineTimestamp(order.timeline as unknown[] | undefined, (s) => s.toLowerCase().includes("contact confirmed") || s.toLowerCase().includes("confirm")) || "";
  const mineralCollectedTs =
    order.mineralCollectedAt ||
    findTimelineTimestamp(order.timeline as unknown[] | undefined, (s) => s.toLowerCase().includes("mineral collected")) ||
    "";
  const collectionOrderMeta = order as Order & {
    mineralCollectedBy?: string;
    collectionCollectedBy?: string;
    collectionLocation?: string;
  };
  const collectedByDisplay = (
    collectionOrderMeta.mineralCollectedBy ??
    collectionOrderMeta.collectionCollectedBy ??
    mineralCollectedBy.trim()
  ) || "—";
  const collectionLocationDisplay = (
    collectionOrderMeta.collectionLocation ??
    mineralCollectionLocation.trim()
  ) || "—";
  const financialCurrency = /^[A-Za-z]{3}$/.test(String(order.currency ?? "").trim())
    ? String(order.currency).trim().toUpperCase()
    : "USD";
  const formatOptionalAmount = (value: unknown) => {
    const n = Number(value ?? 0);
    return Number.isFinite(n) && n > 0 ? `${n} ${financialCurrency}` : "—";
  };
  const transportCostDisplay = formatOptionalAmount((order as any).transportCost ?? transportCost);
  const insuranceAmountDisplay = formatOptionalAmount((order as any).insuranceAmount ?? insuranceAmount);
  const platformFeeDisplay = formatOptionalAmount((order as any).platformFee ?? platformFee);
  const paymentDoneForDisplay = ["Payment Initiated", "Logistics In Progress", "Order Completed", "Completed"].includes(st);
  const effectivePaymentType = inferSellPaymentType(order, sellRelatedTx);
  const paymentTypeLabel =
    effectivePaymentType === "LC" ? "LC" : effectivePaymentType === "BankTransfer" ? "Bank Transfer" : "";
  const showPaymentAmountsOnCard = paymentDoneForDisplay || !globalHidePriceAmounts(order);
  const resolvedPaymentAmount = resolveSellPaymentAmount(order, sellPayAmount, sellRelatedTx);
  const readOnlyAmount = formatSellPaymentDisplay(order, {
    sellPayAmountFallback: sellPayAmount,
    relatedTx: sellRelatedTx,
    hideAmounts: !showPaymentAmountsOnCard,
  });
  const readOnlySwift =
    order.swift?.trim() ||
    (sellRelatedTx?.paymentDetails as { swiftBic?: string } | undefined)?.swiftBic?.trim() ||
    sellTransferSwift.trim() ||
    "";

  const readOnlyCurrency =
    (order.paymentCurrency?.match(/^[A-Z]{2,4}$/i) ? order.paymentCurrency.toUpperCase() : null) ??
    (sellPayCurrency?.match(/^[A-Z]{2,4}$/i) ? sellPayCurrency.toUpperCase() : null) ??
    ((order.currency as string)?.match(/^[A-Z]{2,4}$/i) ? String(order.currency).toUpperCase() : null) ??
    "USD";
  const isCompletedStatus = st === "Completed" || st === "Order Completed";
  const step6Complete =
    currentStep >= 6 ||
    order.status === "Order Completed" ||
    order.status === "Completed" ||
    !!(order as { completedAt?: unknown }).completedAt;
  const isCancelledStatus = st === "Cancelled";
  const editingWarning = "Editing completed step — changes will update the record";
  const step1Active = st === "Submitted" || st === "Order Submitted";
  const step1Done = !step1Active;
  const step2Active = st === "Awaiting Team Contact" || st === "Dashboard Contacted";
  const step2Done = SELL_POST_CONFIRM_STATUSES.has(st);
  const testingActive = st === "Sample Test Required" || st === "Testing Scheduled" || st === "Testing Confirmed";
  const testingDone = ["Testing Confirmed", "Price Confirmed", "Payment Initiated", "Logistics In Progress", "Order Completed", "Completed"].includes(st);
  const paymentActive = st === "Testing Confirmed" || st === "Price Confirmed";
  const paymentDone = ["Payment Initiated", "Logistics In Progress", "Order Completed", "Completed"].includes(st);
  const paymentInitiated = paymentDone;
  const mineralCollectedActive = (st === "Payment Initiated" || st === "Logistics In Progress") && order.mineralCollected !== true;
  const logisticsActive = st === "Payment Initiated" || st === "Logistics In Progress";
  const tdMeta = testingDetail as { testResultStatus?: string; certificationStatus?: string } | undefined;
  const testResultFail = String(tdMeta?.testResultStatus ?? "").toLowerCase() === "fail";
  const testPassOrIssued =
    String(tdMeta?.testResultStatus ?? "").toLowerCase() === "pass" ||
    String(tdMeta?.certificationStatus ?? "") === "Issued";
  const legacyStatuses = [
    "Submitted",
    "Order Submitted",
    "Awaiting Team Contact",
    "Dashboard Contacted",
    "Sample Test Required",
    "Testing Scheduled",
    "Testing Confirmed",
    "Price Confirmed",
    "Payment Initiated",
    "Logistics In Progress",
    "Completed",
    "Order Completed",
    "Cancelled",
  ];

  const step2ContactComplete = step2Done;
  const step3TestingLocked = !step2ContactComplete;
  const step4PaymentLocked = !testingDone || testResultFail;
  const txReleased =
    !!sellRelatedTx && (String(sellRelatedTx.status) === "Released" || sellRelatedTx.status === "Completed");
  const step5CombinedDone =
    isCompletedStatus ||
    (order.mineralCollected === true &&
      logisticsHasRecord &&
      Boolean(String(logisticsForComplete?.carrierName ?? "").trim()) &&
      Boolean(String(logisticsForComplete?.trackingNumber ?? "").trim()) &&
      txReleased);
  const step5TestingGate = testingDone || st === "Testing Confirmed" || !!testingDetail;
  const step5UnlockEligible = paymentInitiated && step5TestingGate && !testResultFail;
  const step5LockedReason = (() => {
    if (testResultFail) return "fail";
    if (!step5TestingGate) return "testing";
    if (!paymentInitiated) return "payment";
    return null;
  })();
  const step6CompleteLocked = !step5CombinedDone && !isCompletedStatus;
  const logisticsStepComplete =
    logisticsHasRecord &&
    Boolean(String(logisticsForComplete?.carrierName ?? "").trim()) &&
    Boolean(String(logisticsForComplete?.trackingNumber ?? "").trim());
  const step7OrderLocked = step6CompleteLocked;

  const orderUpdatedRemote =
    orderUpdatedBaselineRef.current != null &&
    String((order as Order & { updatedAt?: string }).updatedAt ?? order.createdAt ?? "") !== "" &&
    String((order as Order & { updatedAt?: string }).updatedAt ?? order.createdAt ?? "") !== orderUpdatedBaselineRef.current;

  const renderStepBadge = (opts: { locked: boolean; done: boolean; active: boolean; blocked?: boolean }) => {
    if (opts.blocked) {
      return (
        <Badge variant="secondary" className="text-xs border-red-200 bg-red-100 text-red-800">
          Blocked ❌
        </Badge>
      );
    }
    if (opts.locked) {
      return (
        <Badge variant="secondary" className="text-xs border-slate-200 bg-slate-100 text-slate-500">
          Locked 🔒
        </Badge>
      );
    }
    if (opts.done) {
      return (
        <Badge variant="secondary" className="text-xs border-emerald-200 bg-emerald-100 text-emerald-800">
          Completed ✅
        </Badge>
      );
    }
    if (opts.active) {
      return (
        <Badge variant="secondary" className="text-xs border-blue-200 bg-blue-100 text-blue-800">
          In progress
        </Badge>
      );
    }
    return (
      <Badge variant="secondary" className="text-xs border-slate-200 bg-slate-100 text-slate-500">
        Pending
      </Badge>
    );
  };

  return (
    <TooltipProvider>
    <div className="space-y-4 text-sm text-slate-900 dark:text-slate-100">
      {isCancelledStatus ? (
        <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-100">
          Order Cancelled
        </div>
      ) : null}
      {isCompletedStatus ? (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100">
          Order Completed on{" "}
          {order.completedAt
            ? new Date(String(order.completedAt)).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })
            : "—"}
        </div>
      ) : null}
      {orderUpdatedRemote ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
          This order was updated recently. Refresh to see latest data before editing.
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/50 px-2.5 py-1 text-xs font-semibold">
          {stepLabel}
        </span>
        <StatusBadge orderType="Sell" status={st} className="!rounded-[20px] !text-[11px] !font-semibold !normal-case !px-2.5 !py-1 !border-0" />
      </div>

      <div className="space-y-3">
        <div className={stepCardClass(step1Done ? "done" : "active")}>
          <div className="flex items-start gap-3">
            <span className={stepIndicatorClass(step1Done ? "done" : "active")}>{step1Done ? "✓" : "1"}</span>
            <div className="min-w-0 flex-1">
              {!step1Done && (
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className={stepTitleClass(step1Done ? "done" : "active")}>Order submitted</h3>
                  {renderStepBadge({ locked: false, done: step1Done, active: !step1Done })}
                </div>
              )}
              <div className="pt-3 space-y-3">
              {step1Done ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h3 className={stepTitleClass("done")}>Order submitted</h3>
                    {renderStepBadge({ locked: false, done: true, active: false })}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-3">
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Order ID</p>
                      <p className="text-sm font-medium text-slate-900">{order.orderId ?? order.id}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Seller name</p>
                      <p className="text-sm font-medium text-slate-900">
                        {registryUser?.name ?? (order as Order & { sellerName?: string }).sellerName ?? "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Phone</p>
                      <p className="text-sm font-medium text-slate-900">{order.contactInfo?.phone ?? registryUser?.phone ?? "—"}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Email</p>
                      <p className="text-sm font-medium text-slate-900">{order.contactInfo?.email ?? registryUser?.email ?? "—"}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Mineral</p>
                      <p className="text-sm font-medium text-slate-900">{order.mineral ?? "—"}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Quantity &amp; Unit</p>
                      <p className="text-sm font-medium text-slate-900">
                        {(order as Order & { qty?: string | number }).qty ?? "—"}{" "}
                        {(order as Order & { unit?: string }).unit ?? ""}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Mineral type</p>
                      <p className="text-sm font-medium text-slate-900">{order.mineralType ?? "—"}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Target institutional buyer</p>
                      <p className="text-sm font-medium text-slate-900">{order.buyerCategory ?? "—"}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Origin location</p>
                      <p className="text-sm font-medium text-slate-900">
                        {order.originLocation?.trim() ? order.originLocation : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Extraction date</p>
                      <p className="text-sm font-medium text-slate-900">
                        {order.extractionDate
                          ? formatDateTimeDisplay(String(order.extractionDate))
                          : order.extractionYear?.trim()
                            ? order.extractionYear
                            : "—"}
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-xs text-muted-foreground uppercase tracking-wide mb-2">Photo</p>
                      {order.sellPhotos && order.sellPhotos.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {order.sellPhotos.map((url, photoIdx) => (
                            <a
                              key={url + "-" + photoIdx}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block rounded-lg border border-slate-200 overflow-hidden dark:border-slate-600"
                            >
                              <img src={url} alt="Mineral submission" className="h-24 w-24 object-cover" />
                            </a>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">—</p>
                      )}
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-xs text-muted-foreground uppercase tracking-wide">Submitted date</p>
                      <p className="text-sm font-medium text-slate-900">
                        {order.createdAtIso
                          ? formatDateTimeDisplay(String(order.createdAtIso))
                          : order.createdAt
                            ? formatDateTimeDisplay(String(order.createdAt))
                            : "—"}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-sm text-[#111827]">Mark when your team has contacted the seller.</p>
                  <Button className="h-9 border border-slate-300 bg-transparent text-slate-700 hover:bg-slate-50" onClick={handleMarkContacted} disabled={loading}>
                    Mark as Contacted
                  </Button>
                </>
              )}
              </div>
            </div>
          </div>
        </div>

        {renderConnector(step1Done)}

        <div className={stepCardClass(step2Done ? "done" : step2Active ? "active" : "pending")}>
          <div className="flex items-start gap-3">
            <span className={stepIndicatorClass(step2Done ? "done" : step2Active ? "active" : "pending")}>
              {step2Done ? "✓" : "2"}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className={stepTitleClass(step2Done ? "done" : step2Active ? "active" : "pending")}>
                  {step2Done ? "Contact confirmed" : "Awaiting Team Contact"}
                </h3>
                {renderStepBadge({ locked: !step2Done && !step2Active, done: step2Done, active: step2Active && !step2Done })}
              </div>
              <div className="pt-3 space-y-3">
              {(onNavigateToCallHistory || onOpenCallHistory) && (
                <div>
                  <Button type="button" variant="outline" size="sm" className="h-8 text-[12px] border border-slate-300 bg-transparent text-slate-700 hover:bg-slate-50 transition-all active:scale-[0.98]" onClick={openCallHistoryForOrder}>
                    Open Call History
                  </Button>
                </div>
              )}
              <>
                <div className="space-y-3">
                  <p className="text-xs text-muted-foreground">Contact the seller and log all attempts below.</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs text-muted-foreground uppercase tracking-wide">Name</Label>
                      <p className="text-sm font-medium text-slate-900">{registryUser?.name ?? (order as Order & { sellerName?: string }).sellerName ?? "—"}</p>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground uppercase tracking-wide">Phone</Label>
                      <p className="text-sm font-medium text-slate-900">{registryUser?.phone ?? "—"}</p>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground uppercase tracking-wide">Email</Label>
                      <p className="text-sm font-medium text-slate-900">{registryUser?.email ?? "—"}</p>
                    </div>
                    <div>
                      <Label className="text-xs text-muted-foreground uppercase tracking-wide">Company / Role</Label>
                      <p className="text-sm font-medium text-slate-900">
                        {((registryUser as unknown as { company?: string; role?: string } | undefined)?.company) ??
                          ((registryUser as unknown as { role?: string } | undefined)?.role) ??
                          "—"}
                      </p>
                    </div>
                  </div>
                  {(order.contactVerified || step2Done) && (
                    <Badge variant="secondary" className="bg-emerald-100 text-emerald-700">
                      Verified
                    </Badge>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 py-4 border-t border-b border-slate-200">
                  {sellerPhone.trim() && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 gap-2"
                      onClick={openCallHistoryForOrder}
                    >
                      <Phone className="h-4 w-4" />
                      Log Call
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 gap-2"
                    onClick={openCallHistoryForOrder}
                  >
                    <Mail className="h-4 w-4" />
                    Log Email
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 gap-2"
                    onClick={openCallHistoryForOrder}
                  >
                    <FileText className="h-4 w-4" />
                    Add Note
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 gap-2"
                    disabled={!onNavigateToEnquiries || !order.userId}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onNavigateToEnquiries?.(order.userId, sellOrderMongoId);
                    }}
                  >
                    <MessageSquare className="h-4 w-4" />
                    Go to Chat
                  </Button>
                  {!step2Done && (
                    <Button className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white" onClick={handleConfirmContact} disabled={loading}>
                      Mark Contact Done
                    </Button>
                  )}
                  <Button type="button" variant="outline" size="sm" className="h-8" onClick={handleConfirmContact} disabled={loading || step2Done}>
                    Confirm Contact
                  </Button>
                  {import.meta.env.DEV && (
                    <button
                      type="button"
                      onClick={() => {
                        void logSellContactEvent(
                          "Call logged",
                          "Mobile",
                          "Called seller, confirmed mineral details and pickup schedule",
                        );
                        toast.success("Contact data filled");
                      }}
                      style={{
                        background: "#f1f5f9",
                        border: "1px solid #e2e8f0",
                        color: "#64748b",
                        padding: "4px 10px",
                        borderRadius: "6px",
                        cursor: "pointer",
                        fontSize: "12px",
                      }}
                    >
                      Fill Contact Data
                    </button>
                  )}
                </div>

                <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                  <p className="text-sm font-semibold text-slate-900">
                    Contact History ({orderCallHistory.length} attempt{orderCallHistory.length === 1 ? "" : "s"})
                  </p>
                  {orderCallHistory.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic py-2">
                      No contact attempts yet. Use Log Call / Log Email or Open Call History to add one.
                    </p>
                  ) : (
                    <>
                      {(isContactHistoryExpanded ? orderCallHistory : orderCallHistory.slice(0, 3)).map(
                        (entry, idx) => (
                          <div
                            key={entry.id}
                            className="rounded-md border border-slate-100 overflow-hidden mb-2 last:mb-0"
                          >
                            <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 border-b border-slate-100">
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span className="text-xs font-medium text-slate-700">Attempt {idx + 1}</span>
                                {entry.type === "email" ? (
                                  <Mail className="h-3 w-3 text-slate-500 shrink-0" />
                                ) : (
                                  <Phone className="h-3 w-3 text-slate-500 shrink-0" />
                                )}
                                <span className="text-xs text-muted-foreground">
                                  {entry.at
                                    ? new Date(entry.at).toLocaleString("en-GB", {
                                        day: "numeric",
                                        month: "short",
                                        year: "numeric",
                                        hour: "2-digit",
                                        minute: "2-digit",
                                        second: "2-digit",
                                      })
                                    : "—"}
                                </span>
                              </div>
                              <span
                                className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  entry.status === "verified"
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {entry.status === "verified" ? "✓ Verified" : "Pending"}
                              </span>
                            </div>
                            <div className="px-3 py-2 space-y-1">
                              <p className="text-xs text-slate-700">
                                <span className="font-medium text-slate-500">Note: </span>
                                {entry.note?.trim() || "No note"}
                              </p>
                              {entry.conversationScenario ? (
                                <p className="text-xs text-slate-600 bg-slate-50 rounded px-2 py-1.5 whitespace-pre-wrap break-words">
                                  {entry.conversationScenario}
                                </p>
                              ) : null}
                              {entry.callRecordingUrl ? (
                                <audio controls src={entry.callRecordingUrl} className="h-7 max-w-full mt-1" />
                              ) : null}
                              <p className="text-[10px] text-muted-foreground text-right">
                                {entry.admin?.trim() || entry.teamMembers?.[0] || "Admin"}
                              </p>
                            </div>
                          </div>
                        ),
                      )}
                    </>
                  )}
                  <div className="space-y-1 pt-1">
                    {orderCallHistory.length > 3 && (
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="h-auto p-0 text-xs block"
                        onClick={() => setIsContactHistoryExpanded((v) => !v)}
                      >
                        {isContactHistoryExpanded ? "Show Less" : "Show More"}
                      </Button>
                    )}
                    {onOpenCallHistory && (
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="h-auto p-0 text-xs block"
                        onClick={openCallHistoryForOrder}
                      >
                        View full call history →
                      </Button>
                    )}
                  </div>
                </div>
              </>
              </div>
            </div>
          </div>
        </div>

        {renderConnector(testingDone)}

        <div
          className={`${stepCardClass(testingDone ? "done" : testingActive ? "active" : "pending")} ${step3TestingLocked ? "opacity-50" : ""}`}
        >
          <div className="flex items-start gap-3">
            <span className={stepIndicatorClass(testingDone ? "done" : testingActive ? "active" : "pending")}>
              {testingDone ? "✓" : "3"}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className={stepTitleClass(testingDone ? "done" : testingActive ? "active" : "pending")}>
                  {testingDone ? "Testing confirmed" : "Testing team"}
                </h3>
                {renderStepBadge({
                  locked: step3TestingLocked,
                  done: testingDone,
                  active: testingActive && !step3TestingLocked,
                  blocked: !step3TestingLocked && testResultFail,
                })}
              </div>
              <div className="pt-3 space-y-4">
              {step3TestingLocked ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">Available after contact confirmed</p>
              ) : (
                <>
                  {!step3TestingLocked && testResultFail ? (
                    <div className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
                      Testing result is Failed — resolve in Partners → Testing & Certification
                    </div>
                  ) : null}
                  {(testingDone || testPassOrIssued) && testingDetail ? (
                    <p className="text-xs text-emerald-700 dark:text-emerald-300">
                      Testing confirmed — collection unlocks after payment is initiated.
                    </p>
                  ) : null}
                  <div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 text-[12px] border border-slate-300 bg-transparent text-slate-700 hover:bg-slate-50 transition-all active:scale-[0.98]"
                      onClick={() => onNavigateToPartnersThirdParty?.(order.id)}
                    >
                      Open Testing Page
                    </Button>
                  </div>
                  {!testingDetail && !testingDone ? (
                    <p className="text-sm text-slate-600 dark:text-slate-400">No testing assigned yet.</p>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <Label className="text-xs text-muted-foreground uppercase tracking-wide">Testing company / lab</Label>
                          <p className="text-sm font-medium text-slate-900">{testingInternalDisplay.company || "—"}</p>
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground uppercase tracking-wide">Testing agent name and phone</Label>
                          <p className="text-sm font-medium text-slate-900">{testingInternalDisplay.agent || "—"}</p>
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground uppercase tracking-wide">Visit date and time</Label>
                          <p className="text-sm font-medium text-slate-900">{formatDateTimeDisplay(testingInternalDisplay.visitDate)}</p>
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground uppercase tracking-wide">Test type</Label>
                          <p className="text-sm font-medium text-slate-900">{testingInternalDisplay.testType || "—"}</p>
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground uppercase tracking-wide">Status</Label>
                          <p className="text-sm font-medium text-slate-900">
                            {testingDone || testingDetail?.isConfirmed ? "Testing Confirmed" : "Testing Scheduled"}
                          </p>
                        </div>
                      </div>
                      {!testingDone ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            className="h-9 bg-emerald-600 text-white hover:bg-emerald-700"
                            onClick={handleConfirmTestingStep}
                            disabled={testingConfirming}
                          >
                            {testingConfirming ? "Confirming…" : "Confirm Testing"}
                          </Button>
                          {import.meta.env.DEV && (
                            <button
                              type="button"
                              onClick={() => {
                                void handleConfirmTestingStep();
                                toast.success("Testing confirmed");
                              }}
                              style={{
                                background: "#f1f5f9",
                                border: "1px solid #e2e8f0",
                                color: "#64748b",
                                padding: "4px 10px",
                                borderRadius: "6px",
                                cursor: "pointer",
                                fontSize: "12px",
                              }}
                            >
                              Auto Confirm Testing
                            </button>
                          )}
                        </div>
                      ) : null}
                    </div>
                  )}
                </>
              )}
              {lastEdited.testing && !step3TestingLocked ? (
                <p className="text-xs text-muted-foreground">Last edited by {adminName(adminState)} at {lastEdited.testing}</p>
              ) : null}
              </div>
            </div>
          </div>
        </div>

        {renderConnector(paymentDone)}

        <div
          className={`${stepCardClass(paymentDone ? "done" : paymentActive ? "active" : "pending")} ${step4PaymentLocked ? "opacity-50" : ""}`}
        >
          <div className="flex items-start gap-3">
            <span className={stepIndicatorClass(paymentDone ? "done" : paymentActive ? "active" : "pending")}>
              {paymentDone ? "✓" : "4"}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className={stepTitleClass(paymentDone ? "done" : paymentActive ? "active" : "pending")}>
                  {paymentDone ? "Payment initiated" : "Payment"}
                </h3>
                {renderStepBadge({
                  locked: step4PaymentLocked && !testResultFail,
                  done: paymentDone,
                  active: paymentActive && !step4PaymentLocked,
                  blocked: step4PaymentLocked && testResultFail && testingDone,
                })}
              </div>
              <div className="pt-3 space-y-4">
                {step4PaymentLocked ? (
                  testResultFail && testingDone ? (
                    <p className="text-sm text-red-700 dark:text-red-300">
                      Payment blocked — testing result is Failed. Resolve in Partners → Testing & Certification
                    </p>
                  ) : (
                    <p className="text-sm text-slate-500 dark:text-slate-400">Available after testing is confirmed.</p>
                  )
                ) : (
                  <>
                    {paymentDone ? (
                      <div className="space-y-3">
                        <div className="flex items-center justify-end">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              beginEditPayment();
                            }}
                            disabled={isCancelledStatus}
                          >
                            Edit
                          </Button>
                        </div>
                        {editingPayment ? (
                          <div className="space-y-3 rounded-md border border-slate-200 p-3">
                            <p className="text-xs text-amber-700">
                              Payment already initiated — editing will not automatically update seller notification. Resend manually.
                            </p>
                            <div className="grid gap-3 sm:grid-cols-2">
                              <div className="sm:col-span-2">
                                <Label className="text-xs">Payment type</Label>
                                <Select
                                  value={sellPayType || undefined}
                                  onValueChange={(v) => {
                                    const nv = v as "LC" | "BankTransfer";
                                    if (paymentDone && order.paymentType && order.paymentType !== nv) {
                                      setPendingPaymentTypeChange(nv);
                                      setPaymentTypeChangeDialogOpen(true);
                                    } else {
                                      setSellPayType(nv);
                                    }
                                  }}
                                >
                                  <SelectTrigger className="mt-1 h-10 w-full sm:max-w-xs">
                                    <SelectValue placeholder="Select payment type" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="LC">LC</SelectItem>
                                    <SelectItem value="BankTransfer">Bank Transfer</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                              {sellPayType === "LC" ? (
                                <>
                                  <div>
                                    <Label className="text-xs">LC number</Label>
                                    <Input className="mt-1" value={lcNumber} onChange={(e) => setLcNumber(e.target.value)} />
                                  </div>
                                  <div>
                                    <Label className="text-xs">Issuing bank</Label>
                                    <Input className="mt-1" value={issuingBank} onChange={(e) => setIssuingBank(e.target.value)} />
                                  </div>
                                  <div>
                                    <Label className="text-xs">Expiry date</Label>
                                    <Input className="mt-1" type="date" value={lcExpiry} onChange={(e) => setLcExpiry(e.target.value)} />
                                  </div>
                                </>
                              ) : sellPayType === "BankTransfer" ? (
                                <>
                                  <div className="sm:col-span-2">
                                    <Label className="text-xs">Bank name</Label>
                                    <Input className="mt-1" value={transferBankName} onChange={(e) => setTransferBankName(e.target.value)} />
                                  </div>
                                  <div>
                                    <Label className="text-xs">Account number</Label>
                                    <Input className="mt-1" value={sellTransferAccount} onChange={(e) => setSellTransferAccount(e.target.value)} />
                                  </div>
                                  <div>
                                    <Label className="text-xs">SWIFT code</Label>
                                    <Input className="mt-1" value={sellTransferSwift} onChange={(e) => setSellTransferSwift(e.target.value)} />
                                  </div>
                                </>
                              ) : null}
                              <div>
                                <Label className="text-xs">Amount</Label>
                                <Input
                                  className="mt-1"
                                  type="number"
                                  inputMode="decimal"
                                  value={sellPayAmount}
                                  onChange={(e) => setSellPayAmount(e.target.value)}
                                />
                              </div>
                              <div>
                                <Label className="text-xs">Currency</Label>
                                <Input className="mt-1" value={sellPayCurrency} onChange={(e) => setSellPayCurrency(e.target.value)} />
                              </div>
                              <div>
                                <Label className="text-xs">Reference number</Label>
                                <Input className="mt-1" value={sellPayReference} onChange={(e) => setSellPayReference(e.target.value)} />
                              </div>
                              <div>
                                <Label className="text-xs">Issued date</Label>
                                <Input className="mt-1" type="date" value={sellPayIssuedDate} onChange={(e) => setSellPayIssuedDate(e.target.value)} />
                              </div>
                              <div className="sm:col-span-2">
                                <Label className="text-xs">Notes</Label>
                                <Textarea className="mt-1 min-h-[80px]" value={sellPayNotes} onChange={(e) => setSellPayNotes(e.target.value)} />
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <Button type="button" className="h-9 bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => void savePaymentEdit()}>
                                Save
                              </Button>
                              <Button type="button" variant="outline" className="h-9" onClick={() => setEditingPayment(false)}>
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div>
                                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Payment type</Label>
                                <p className="text-sm font-medium text-slate-900">{paymentTypeLabel || "—"}</p>
                              </div>
                              <div>
                                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Amount</Label>
                                <p className="text-sm font-medium text-slate-900">
                                  {showPaymentAmountsOnCard ? readOnlyAmount : "—"}
                                </p>
                              </div>
                              {effectivePaymentType === "LC" ? (
                                <>
                                  <div>
                                    <Label className="text-xs text-muted-foreground uppercase tracking-wide">LC number</Label>
                                    <p className="text-sm font-medium text-slate-900">{order.lcNumber?.trim() || "—"}</p>
                                  </div>
                                  <div>
                                    <Label className="text-xs text-muted-foreground uppercase tracking-wide">Issuing bank</Label>
                                    <p className="text-sm font-medium text-slate-900">{order.issuingBank?.trim() || "—"}</p>
                                  </div>
                                  <div>
                                    <Label className="text-xs text-muted-foreground uppercase tracking-wide">LC expiry</Label>
                                    <p className="text-sm font-medium text-slate-900">{order.lcExpiry?.trim() || "—"}</p>
                                  </div>
                                </>
                              ) : effectivePaymentType === "BankTransfer" ? (
                                <>
                                  <div>
                                    <Label className="text-xs text-muted-foreground uppercase tracking-wide">Bank name</Label>
                                    <p className="text-sm font-medium text-slate-900">{order.transferBankName?.trim() || "—"}</p>
                                  </div>
                                  <div>
                                    <Label className="text-xs text-muted-foreground uppercase tracking-wide">Account number</Label>
                                    <p className="text-sm font-medium text-slate-900">{order.transferAccountNumber?.trim() || "—"}</p>
                                  </div>
                                  <div>
                                    <Label className="text-xs text-muted-foreground uppercase tracking-wide">SWIFT</Label>
                                    <p className="text-sm font-medium text-slate-900">{readOnlySwift || "—"}</p>
                                  </div>
                                </>
                              ) : null}
                              <div>
                                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Currency</Label>
                                <p className="text-sm font-medium text-slate-900">{readOnlyCurrency}</p>
                              </div>
                              <div>
                                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Reference number</Label>
                                <p className="text-sm font-medium text-slate-900">{order.transferRef?.trim() ? order.transferRef : "—"}</p>
                              </div>
                              <div>
                                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Issued date</Label>
                                <p className="text-sm font-medium text-slate-900">
                                  {order.paymentIssuedAt ? formatDateTimeDisplay(order.paymentIssuedAt) : "—"}
                                </p>
                              </div>
                              <div className="sm:col-span-2">
                                <Label className="text-xs text-muted-foreground uppercase tracking-wide">Notes</Label>
                                <p className="text-sm font-medium text-slate-900 whitespace-pre-wrap">{order.paymentNotes?.trim() ? order.paymentNotes : "—"}</p>
                              </div>
                            </div>
                            {paymentInitiated && (onOpenPaymentTab || onNavigateToFinancial || onNavigateToFinancialReporting) ? (
                              <div className="flex flex-wrap gap-2">
                                {onOpenPaymentTab ? (
                                  <button
                                    type="button"
                                    onClick={onOpenPaymentTab}
                                    style={{ background: "transparent", border: "1px solid #d1d5db", color: "#374151", padding: "6px 14px", borderRadius: "6px", cursor: "pointer", fontSize: "13px" }}
                                  >
                                    View Payment tab
                                  </button>
                                ) : null}
                                {onNavigateToFinancial ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (onNavigateToFinancial) {
                                        onNavigateToFinancial(order.id);
                                      } else if (onNavigateToFinancialReporting) {
                                        onNavigateToFinancialReporting();
                                      }
                                    }}
                                    style={{ background: "transparent", border: "1px solid #d1d5db", color: "#374151", padding: "6px 14px", borderRadius: "6px", cursor: "pointer", fontSize: "13px" }}
                                  >
                                    View in Financial & Reporting
                                  </button>
                                ) : onNavigateToFinancialReporting ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (onNavigateToFinancial) {
                                        onNavigateToFinancial(order.id);
                                      } else if (onNavigateToFinancialReporting) {
                                        onNavigateToFinancialReporting();
                                      }
                                    }}
                                    style={{ background: "transparent", border: "1px solid #d1d5db", color: "#374151", padding: "6px 14px", borderRadius: "6px", cursor: "pointer", fontSize: "13px" }}
                                  >
                                    View in Financial & Reporting
                                  </button>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        )}
                        {lastEdited.payment ? (
                          <p className="text-xs text-muted-foreground">Last edited by {adminName(adminState)} at {lastEdited.payment}</p>
                        ) : null}
                      </div>
                    ) : paymentActive ? (
                      <div className="space-y-3 rounded-md border border-slate-200 p-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="sm:col-span-2">
                            <Label className="text-xs">Payment type</Label>
                            <Select value={sellPayType || undefined} onValueChange={(v) => setSellPayType(v as "LC" | "BankTransfer")}>
                              <SelectTrigger className="mt-1 h-10 w-full sm:max-w-xs">
                                <SelectValue placeholder="Select payment type" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="LC">LC</SelectItem>
                                <SelectItem value="BankTransfer">Bank Transfer</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          {sellPayType === "LC" ? (
                            <>
                              <div>
                                <Label className="text-xs">LC number</Label>
                                <Input className="mt-1" value={lcNumber} onChange={(e) => setLcNumber(e.target.value)} />
                              </div>
                              <div>
                                <Label className="text-xs">Issuing bank</Label>
                                <Input className="mt-1" value={issuingBank} onChange={(e) => setIssuingBank(e.target.value)} />
                              </div>
                              <div>
                                <Label className="text-xs">Expiry date</Label>
                                <Input className="mt-1" type="date" value={lcExpiry} onChange={(e) => setLcExpiry(e.target.value)} />
                              </div>
                            </>
                          ) : sellPayType === "BankTransfer" ? (
                            <>
                              <div className="sm:col-span-2">
                                <Label className="text-xs">Bank name</Label>
                                <Input className="mt-1" value={transferBankName} onChange={(e) => setTransferBankName(e.target.value)} />
                              </div>
                              <div>
                                <Label className="text-xs">Account number</Label>
                                <Input className="mt-1" value={sellTransferAccount} onChange={(e) => setSellTransferAccount(e.target.value)} />
                              </div>
                              <div>
                                <Label className="text-xs">SWIFT code</Label>
                                <Input className="mt-1" value={sellTransferSwift} onChange={(e) => setSellTransferSwift(e.target.value)} />
                              </div>
                            </>
                          ) : null}
                          <div>
                            <Label className="text-xs">Amount</Label>
                            <Input
                              className="mt-1"
                              type="number"
                              inputMode="decimal"
                              value={sellPayAmount}
                              onChange={(e) => setSellPayAmount(e.target.value)}
                            />
                          </div>
                          <div>
                            <Label className="text-xs">Currency</Label>
                            <Input className="mt-1" value={sellPayCurrency} onChange={(e) => setSellPayCurrency(e.target.value)} />
                          </div>
                          <div>
                            <Label className="text-xs">Reference number</Label>
                            <Input className="mt-1" value={sellPayReference} onChange={(e) => setSellPayReference(e.target.value)} />
                          </div>
                          <div>
                            <Label className="text-xs">Issued date</Label>
                            <Input className="mt-1" type="date" value={sellPayIssuedDate} onChange={(e) => setSellPayIssuedDate(e.target.value)} />
                          </div>
                          <div className="sm:col-span-2">
                            <Label className="text-xs">Notes</Label>
                            <Textarea className="mt-1 min-h-[80px]" value={sellPayNotes} onChange={(e) => setSellPayNotes(e.target.value)} />
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            className="h-9 bg-emerald-600 text-white hover:bg-emerald-700"
                            onClick={() => void handleInitiatePayment()}
                            disabled={loading || isCancelledStatus}
                          >
                            {loading ? "Saving…" : "Initiate Payment"}
                          </Button>
                          {import.meta.env.DEV && (
                            <button
                              type="button"
                              onClick={handleFillDummyData}
                              style={{
                                background: "#f1f5f9",
                                border: "1px solid #e2e8f0",
                                color: "#64748b",
                                padding: "4px 10px",
                                borderRadius: "6px",
                                cursor: "pointer",
                                fontSize: "12px",
                              }}
                            >
                              Fill Payment Data
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className={stepTextClass("pending")}>Available after testing is confirmed.</p>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {renderConnector(paymentDone)}

        <div
          className={`${stepCardClass(step5CombinedDone ? "done" : step5UnlockEligible && !step5CombinedDone ? "active" : "pending")} ${
            !step5UnlockEligible && !step5CombinedDone ? "opacity-50" : ""
          }`}
        >
          <div className="flex items-start gap-3">
            <span className={stepIndicatorClass(step5CombinedDone ? "done" : step5UnlockEligible && !step5CombinedDone ? "active" : "pending")}>
              {step5CombinedDone ? "✓" : "5"}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className={stepTitleClass(step5CombinedDone ? "done" : step5UnlockEligible && !step5CombinedDone ? "active" : "pending")}>
                  {step5CombinedDone ? "Collection & logistics complete" : "Collection & logistics"}
                </h3>
                {renderStepBadge({
                  locked: !step5UnlockEligible && !step5CombinedDone,
                  done: step5CombinedDone,
                  active: step5UnlockEligible && !step5CombinedDone,
                })}
              </div>
              <div className="pt-3 space-y-4">
                {!step5UnlockEligible && !step5CombinedDone ? (
                  <>
                    {step5LockedReason === "testing" ? (
                      <p className="text-sm text-slate-500 dark:text-slate-400">Available after testing is confirmed</p>
                    ) : null}
                    {step5LockedReason === "payment" ? (
                      <p className="text-sm text-slate-500 dark:text-slate-400">Available after payment is initiated</p>
                    ) : null}
                    {step5LockedReason === "fail" ? (
                      <div className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
                        Cannot collect minerals — testing result is Failed. Resolve in Partners → Testing & Certification
                      </div>
                    ) : null}
                  </>
                ) : step5CombinedDone && !editingStep5 ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="secondary" className="border-emerald-200 bg-emerald-100 text-emerald-800 text-xs">
                        Payment Released
                      </Badge>
                      <div className="flex flex-wrap items-center gap-2">
                        {import.meta.env.DEV && (
                          <button
                            type="button"
                            onClick={() => {
                              setMineralCollectionDate("2026-05-16");
                              setMineralCollectedBy("OMAC Laboratories");
                              setMineralCollectionLocation("Land marvel, Adyar, Chennai, Tamil Nadu 605768");
                              setMineralCollectionNotes(
                                "Minerals collected after testing confirmation. Sealed and packaged.",
                              );
                              setLogisticsCarrierName("DHL Express");
                              setLogisticsTrackingNumber("DHL-MB-2026-001");
                              setLogisticsTrackingUrl("https://track.dhl.com/DHL-MB-2026-001");
                              setLogisticsEstimatedDelivery("2026-05-20");
                              setLogisticsNotes("Fragile mineral samples - handle with care, keep dry");
                              setTransportCost("250");
                              setInsuranceAmount("150");
                              setPlatformFee("75");
                              setEditingStep5(true);
                              toast.success("Step 5 collection & logistics data filled");
                            }}
                            style={{ background: '#f1f5f9', border: '1px solid #e2e8f0', color: '#64748b', padding: '4px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }}
                          >
                            Fill Step 5 Data
                          </button>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            beginEditStep5();
                          }}
                          disabled={isCancelledStatus}
                        >
                          Edit
                        </Button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Collection date</Label>
                        <p className="text-sm font-medium text-slate-900">
                          {mineralCollectionDate || (mineralCollectedTs ? String(mineralCollectedTs).slice(0, 10) : "—")}
                        </p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Collected by</Label>
                        <p className="text-sm font-medium text-slate-900">{collectedByDisplay}</p>
                      </div>
                      <div className="sm:col-span-2">
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Collection location</Label>
                        <p className="text-sm font-medium text-slate-900">{collectionLocationDisplay}</p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Carrier</Label>
                        <p className="text-sm font-medium text-slate-900">{logisticsForComplete?.carrierName || "—"}</p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Tracking number</Label>
                        <p className="text-sm font-medium text-slate-900 font-mono">{logisticsForComplete?.trackingNumber || "—"}</p>
                      </div>
                      <div className="sm:col-span-2">
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Tracking URL</Label>
                        {logisticsForComplete?.trackingUrl ? (
                          <a href={logisticsForComplete.trackingUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-blue-600 underline break-all">
                            {logisticsForComplete.trackingUrl}
                          </a>
                        ) : (
                          <p className="text-sm font-medium text-slate-900">—</p>
                        )}
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Estimated delivery</Label>
                        <p className="text-sm font-medium text-slate-900">{parseEtaFromNotes(logisticsForComplete?.notes ?? "").eta || "—"}</p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Transport cost</Label>
                        <p className="text-sm font-medium text-slate-900">{transportCostDisplay}</p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Insurance</Label>
                        <p className="text-sm font-medium text-slate-900">{insuranceAmountDisplay}</p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Platform fee</Label>
                        <p className="text-sm font-medium text-slate-900">{platformFeeDisplay}</p>
                      </div>
                    </div>
                    {(lastEdited.mineral || lastEdited.logistics) && (
                      <p className="text-xs text-muted-foreground">
                        Last edited by {adminName(adminState)} at {lastEdited.logistics ?? lastEdited.mineral}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenLogisticsEdit?.(order.orderId ?? order.id)}
                      style={{
                        background: "transparent",
                        border: "1px solid #d1d5db",
                        color: "#374151",
                        padding: "4px 12px",
                        borderRadius: "6px",
                        cursor: "pointer",
                        fontSize: "12px",
                        marginTop: "8px",
                      }}
                    >
                      View in Logistics
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4 rounded-md border border-slate-200 p-3">
                    {step5CombinedDone && editingStep5 ? (
                      <p className="text-xs text-amber-700">Editing completed collection record</p>
                    ) : null}
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Collection</p>
                      <div className="mt-2 grid gap-3 sm:grid-cols-2">
                        <div>
                          <Label className="text-xs">Collection date</Label>
                          <input
                            className={ui.inputBase}
                            type="date"
                            value={mineralCollectionDate}
                            onChange={(e) => setMineralCollectionDate(e.target.value)}
                          />
                        </div>
                        <div>
                          <Label className="text-xs">Collected by</Label>
                          <p className="mt-1 text-[11px] text-slate-500">Testing company collecting the minerals</p>
                          <input
                            className={ui.inputBase}
                            value={mineralCollectedBy}
                            onChange={(e) => setMineralCollectedBy(e.target.value)}
                            placeholder="Testing company name"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <Label className="text-xs">Collection address</Label>
                          <p className="mt-1 text-[11px] text-slate-500">Seller's location where minerals will be collected</p>
                          <input
                            className={ui.inputBase}
                            value={mineralCollectionLocation}
                            onChange={(e) => setMineralCollectionLocation(e.target.value)}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <Label className="text-xs">Collection notes</Label>
                          <textarea
                            className={`${ui.textareaBase} min-h-[72px]`}
                            value={mineralCollectionNotes}
                            onChange={(e) => setMineralCollectionNotes(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>
                    <div className="border-t border-slate-200 pt-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Logistics</p>
                      <p className="mt-1 text-[11px] text-slate-500">Transport from collection point to Mineral Bridge facility</p>
                      <div className="mt-2 grid gap-3 sm:grid-cols-2">
                        <div>
                          <Label className="text-xs">Carrier name</Label>
                          <input
                            className={ui.inputBase}
                            value={logisticsCarrierName}
                            onChange={(e) => setLogisticsCarrierName(e.target.value)}
                          />
                        </div>
                        <div>
                          <Label className="text-xs">Tracking number</Label>
                          <input
                            className={ui.inputBase}
                            value={logisticsTrackingNumber}
                            onChange={(e) => setLogisticsTrackingNumber(e.target.value)}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <Label className="text-xs">Tracking URL</Label>
                          <input
                            className={ui.inputBase}
                            value={logisticsTrackingUrl}
                            onChange={(e) => setLogisticsTrackingUrl(e.target.value)}
                            placeholder="https://…"
                          />
                        </div>
                        <div>
                          <Label className="text-xs">Estimated delivery date</Label>
                          <input
                            className={ui.inputBase}
                            type="date"
                            value={logisticsEstimatedDelivery}
                            onChange={(e) => setLogisticsEstimatedDelivery(e.target.value)}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <Label className="text-xs">Logistics notes</Label>
                          <textarea
                            className={`${ui.textareaBase} min-h-[72px]`}
                            value={logisticsNotes}
                            onChange={(e) => setLogisticsNotes(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-sm font-medium">Transport cost</label>
                          <div className="flex gap-2 items-center">
                            <input
                              type="number"
                              placeholder="0.00"
                              value={transportCost}
                              onChange={(e) => setTransportCost(e.target.value)}
                              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                            />
                            <span className="text-sm text-muted-foreground">USD</span>
                          </div>
                          <p className="text-xs text-muted-foreground">Cost of transporting minerals to facility</p>
                        </div>
                        <div className="space-y-1">
                          <label className="text-sm font-medium">Insurance amount</label>
                          <div className="flex gap-2 items-center">
                            <input
                              type="number"
                              placeholder="0.00"
                              value={insuranceAmount}
                              onChange={(e) => setInsuranceAmount(e.target.value)}
                              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                            />
                            <span className="text-sm text-muted-foreground">USD</span>
                          </div>
                          <p className="text-xs text-muted-foreground">Insurance coverage for mineral transport</p>
                        </div>
                        <div className="space-y-1">
                          <label className="text-sm font-medium">Platform fee</label>
                          <div className="flex gap-2 items-center">
                            <input
                              type="number"
                              placeholder="0.00"
                              value={platformFee}
                              onChange={(e) => setPlatformFee(e.target.value)}
                              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                            />
                            <span className="text-sm text-muted-foreground">USD</span>
                          </div>
                          <p className="text-xs text-muted-foreground">Mineral Bridge platform commission</p>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {!step5CombinedDone ? (
                        <Button
                          type="button"
                          className="h-10 w-full bg-emerald-600 text-white hover:bg-emerald-700"
                          disabled={step5Saving || isCancelledStatus}
                          onClick={() => setStep5ReleaseConfirmOpen(true)}
                        >
                          Mark as Collected & Release Payment
                        </Button>
                      ) : (
                        <>
                          <Button type="button" className="h-9 bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => void saveLogisticsEdit()} disabled={logisticsSaving}>
                            Save changes
                          </Button>
                          <Button type="button" variant="outline" className="h-9" onClick={() => { setEditingStep5(false); setEditingLogistics(false); }}>
                            Cancel
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {renderConnector(step5CombinedDone)}

        <div className={`${stepCardClass(step6Complete || isCompletedStatus ? "done" : step6CompleteLocked ? "pending" : "active")} ${step6CompleteLocked && !step6Complete ? "opacity-50" : ""}`}>
          <div className="flex items-start gap-3">
            <span className={stepIndicatorClass(step6Complete ? "done" : step6CompleteLocked ? "pending" : "active")}>
              {step6Complete ? "✓" : "6"}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className={stepTitleClass(step6Complete || isCompletedStatus ? "done" : step6CompleteLocked ? "pending" : "active")}>Completed</h3>
                {renderStepBadge({
                  locked: step6CompleteLocked && !step6Complete,
                  done: isCompletedStatus || step6Complete,
                  active: !step6CompleteLocked && !isCompletedStatus && !step6Complete,
                })}
              </div>
              <div className="pt-3 space-y-3">
                {step6CompleteLocked && !step6Complete ? (
                  (() => {
                    const missing: string[] = [];
                    if (!step1Done) missing.push("Order submitted");
                    if (!step2Done) missing.push("Team contact");
                    if (!testingDone) missing.push("Testing");
                    if (!paymentInitiated) missing.push("Payment");
                    if (!step5CombinedDone) missing.push("Collection & logistics");
                    return (
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        Cannot complete order — missing: {missing.length ? missing.join(", ") : "prior steps"}
                      </p>
                    );
                  })()
                ) : step6Complete || isCompletedStatus ? (
                  <>
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">Order successfully completed</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Order ID</Label>
                        <p className="text-sm font-medium text-slate-900">{order.orderId ?? order.id}</p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Completed at</Label>
                        <p className="text-sm font-medium text-slate-900">
                          {order.completedAt
                            ? new Date(String(order.completedAt)).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })
                            : "—"}
                        </p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Payment type used</Label>
                        <p className="text-sm font-medium text-slate-900">{paymentTypeLabel || "—"}</p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Amount released</Label>
                        <p className="text-sm font-medium text-slate-900">{readOnlyAmount}</p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Transport cost</Label>
                        <p className="text-sm font-medium text-slate-900">{transportCostDisplay}</p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Insurance</Label>
                        <p className="text-sm font-medium text-slate-900">{insuranceAmountDisplay}</p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Platform fee</Label>
                        <p className="text-sm font-medium text-slate-900">{platformFeeDisplay}</p>
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Mineral collected by</Label>
                        <p className="text-sm font-medium text-slate-900">{collectedByDisplay}</p>
                      </div>
                      <div className="sm:col-span-2">
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Carrier & tracking</Label>
                        <p className="text-sm font-medium text-slate-900">
                          {logisticsForComplete?.carrierName || "—"} ·{" "}
                          {logisticsForComplete?.trackingUrl ? (
                            <a href={logisticsForComplete.trackingUrl} className="text-blue-600 underline" target="_blank" rel="noopener noreferrer">
                              {logisticsForComplete.trackingNumber || "Track"}
                            </a>
                          ) : (
                            <span>{logisticsForComplete?.trackingNumber ?? "—"}</span>
                          )}
                        </p>
                      </div>
                      <div className="sm:col-span-2">
                        <Label className="text-xs text-muted-foreground uppercase tracking-wide">Total timeline</Label>
                        <p className="text-sm font-medium text-slate-900">
                          {order.completedAt && order.createdAt
                            ? (() => {
                                const ms = new Date(String(order.completedAt)).getTime() - new Date(String(order.createdAt)).getTime();
                                const days = Math.max(0, Math.round(ms / (86400000)));
                                return `Completed in ${days} day${days === 1 ? "" : "s"}`;
                              })()
                            : "—"}
                        </p>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-slate-600 dark:text-slate-400">Finish collection & logistics to complete this order.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <AlertDialog open={paymentTypeChangeDialogOpen} onOpenChange={setPaymentTypeChangeDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Change payment type?</AlertDialogTitle>
            <AlertDialogDescription>
              Changing payment type will reset payment details. Continue?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setPendingPaymentTypeChange("");
              }}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingPaymentTypeChange) {
                  setSellPayType(pendingPaymentTypeChange);
                  setLcNumber("");
                  setIssuingBank("");
                  setLcExpiry("");
                  setTransferBankName("");
                  setSellTransferAccount("");
                  setSellTransferSwift("");
                  setSellPayReference("");
                }
                setPendingPaymentTypeChange("");
                setPaymentTypeChangeDialogOpen(false);
              }}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={step5ReleaseConfirmOpen} onOpenChange={setStep5ReleaseConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Release payment to seller?</AlertDialogTitle>
            <AlertDialogDescription>
              This will confirm mineral collection by {step5ConfirmCompany}, release payment to seller, and start logistics transport to our facility. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-emerald-600 hover:bg-emerald-700"
              onClick={() => void handleStep5CombinedRelease()}
            >
              Confirm & Release
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Legacy sell orders still on old steps */}
      {!legacyStatuses.includes(st) && (
        <div className="rounded-lg border border-amber-200 p-4 space-y-3">
          <p className="text-xs text-amber-800 dark:text-amber-200">
            This order uses a legacy status. Use <strong>Confirm contact</strong> from Orders sheet or set status to <strong>Sample Test Required</strong> to use the new flow.
          </p>
          <Button variant="outline" size="sm" className="border border-[#15803d] bg-[#16a34a] text-white hover:bg-[#15803d] active:bg-[#166534] transition-all active:scale-[0.98]" onClick={handleConfirmContact} disabled={loading}>
            Set to sample test required
          </Button>
        </div>
      )}
    </div>
    </TooltipProvider>
  );
}
