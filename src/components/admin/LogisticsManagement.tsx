import React, { useState, useMemo, useEffect, useCallback } from "react";
import { 
  Truck, 
  Package,
  MapPin, 
  DollarSign, 
  FileText, 
  Clock, 
  AlertCircle, 
  CheckCircle2, 
  Download, 
  Mail,
  CreditCard,
  Link2,
  Share2,
  Upload,
  FileCheck,
  User,
  ArrowLeft,
  X,
  FlaskConical,
  Eye,
  Pencil,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../ui/card";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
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
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { toast } from "sonner@2.0.3";
import { useAllOrders, useDashboardStore, getRegistryUserName, getLogisticsDetailsForOrder, getPartnerThirdPartyForOrder, getUserDetails, getKycVerificationResult } from "../../store/dashboardStore";
import { hidePriceAmounts } from "../../lib/pricingFlags";
import {
  fetchShipments,
  fetchOrders,
  updateShipment,
  createShipment,
  sendNotificationToUser,
  fetchOrder,
  updateOrder as apiUpdateOrder,
  updateTestingOrder,
} from "../../lib/dashboardApi";
import type { ApiShipment } from "../../lib/dashboardApi";
import type { LogisticsDetails } from "../../store/dashboardStore";
import { QRCodeSVG } from "qrcode.react";
import { uploadFile, deleteUploadedFile } from "../../lib/api";

export interface LogisticsManagementProps {
  initialOrderId?: string;
  /** Open 3rd Party Details tab (e.g. deep link from sell order). */
  openThirdPartyTab?: boolean;
  /** Open full order detail page (Buyer/Seller management). */
  onOpenOrderDetail?: (orderId: string, type: "buy" | "sell") => void;
  /** Open Orders & Settlements (Transactions) page for this transaction. Pass transaction id. */
  onNavigateToTransaction?: (transactionId: string) => void;
  /** Open Orders & Settlements page (all transactions). */
  onNavigateToTransactionsPage?: () => void;
  /** Open dedicated logistics edit page for an order. */
  onOpenLogisticsEdit?: (orderId: string) => void;
}

const EMPTY_THIRD_PARTY_FORM: Omit<LogisticsDetails, "orderId" | "updatedAt"> = {
  carrierName: "",
  trackingNumber: "",
  trackingUrl: "",
  qrPayload: "",
  contactPhone: "",
  contactEmail: "",
  notes: "",
  shippingAmount: "",
  shippingCurrency: "USD",
};

export function LogisticsManagement({
  initialOrderId,
  openThirdPartyTab,
  onOpenOrderDetail,
  onNavigateToTransaction,
  onNavigateToTransactionsPage,
  onOpenLogisticsEdit,
}: LogisticsManagementProps = {}) {
  const HUMAN_ORDER_ID_PREFIX = "MB-ORDER-";

  const [activeTab, setActiveTab] = useState("third-party");
  const [selectedFlow, setSelectedFlow] = useState<"buy" | "sell">("buy");
  /** Selected order ID for logistics shipment detail view (same pattern as Testing & Certification 3rd party detail). */
  const [selectedLogisticsShipmentForDetail, setSelectedLogisticsShipmentForDetail] = useState<string | null>(null);
  /** Edit form for 3rd party logistics inside the shipment detail page (carrier, tracking, amount, QR). */
  const [detailLogisticsEditForm, setDetailLogisticsEditForm] = useState<Omit<LogisticsDetails, "orderId" | "updatedAt"> | null>(null);

  const [apiShipments, setApiShipments] = useState<ApiShipment[]>([]);
  const { state, dispatch } = useDashboardStore();
  const shipments = ((state as any).shipments as ApiShipment[] | undefined) || apiShipments || [];

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const shipRes = await fetchShipments();
        if (!cancelled) {
          setApiShipments(shipRes);
        }
      } catch (err) {
        console.error("Failed to load logistics data", err);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);
  const allOrders = useAllOrders();
  const [thirdPartyTabOrderId, setThirdPartyTabOrderId] = useState<string>("");

  useEffect(() => {
    if (openThirdPartyTab) {
      setActiveTab("third-party");
    }
  }, [openThirdPartyTab]);

  const [sendTxOrderId, setSendTxOrderId] = useState<string | null>(null);
  const [sendTxEmail, setSendTxEmail] = useState("");
  const [thirdPartyForm, setThirdPartyForm] = useState<Omit<LogisticsDetails, "orderId" | "updatedAt">>(EMPTY_THIRD_PARTY_FORM);
  const [proofDocNames, setProofDocNames] = useState<string[]>([]);
  const [paymentLink, setPaymentLink] = useState("");
  const [logisticsLink, setLogisticsLink] = useState("");
  const proofFileInputRef = React.useRef<HTMLInputElement>(null);
  const handleProofUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files?.length) {
      const names = Array.from(files).map((f) => f.name);
      setProofDocNames((prev) => [...prev, ...names]);
      toast.success("Document uploaded for proof", { description: names.join(", ") });
    }
    e.target.value = "";
  };
  const handleSendPaymentLink = () => {
    const link = paymentLink.trim();
    if (!link) {
      toast.error("Enter a payment link", { description: "Paste the payment URL to send to the partner." });
      return;
    }
    toast.success("Payment link sent", { description: "Link sent to partner for payment." });
    setPaymentLink("");
  };
  const handleSendLogisticsLink = () => {
    const link = logisticsLink.trim();
    if (!link) {
      toast.error("Enter a logistics link", { description: "Paste the tracking or logistics URL to send to the partner." });
      return;
    }
    toast.success("Logistics link sent", { description: "Link sent to partner for shipment tracking." });
    setLogisticsLink("");
  };
  const [sendingLogisticsChannel, setSendingLogisticsChannel] = useState<"app" | "email" | null>(null);
  const handleSendLogisticsToUser = async (orderId: string, userId: string, trackingUrl: string, channel: "app" | "email") => {
    if (!trackingUrl?.trim()) {
      toast.error("No tracking URL", { description: "Add a tracking URL in the Logistics section below first." });
      return;
    }
    setSendingLogisticsChannel(channel);
    try {
      await sendNotificationToUser(userId, {
        title: "Track your order",
        body: `Track your order: ${trackingUrl}`,
        link: trackingUrl,
        channel,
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
      toast.success(
        channel === "app" ? "Logistics link sent (app)" : "Logistics link sent (email)",
        { description: "The customer will receive the tracking link." }
      );
    } catch (e) {
      toast.error("Failed to send", {
        description: e instanceof Error ? e.message : "Could not send notification.",
      });
    } finally {
      setSendingLogisticsChannel(null);
    }
  };
  const [savingLogistics, setSavingLogistics] = useState(false);
  const [orderLookupLoading, setOrderLookupLoading] = useState(false);
  const [lookedUpOrder, setLookedUpOrder] = useState<{ id: string; userId?: string; mineral?: string; qty?: string; unit?: string; aiEstimatedAmount?: string; currency?: string; contactInfo?: { name?: string; email?: string }; status?: string } | null>(null);
  const [orderIdInput, setOrderIdInput] = useState("");
  const [flowMismatchDetected, setFlowMismatchDetected] = useState<null | { actual: "buy" | "sell"; entered: "buy" | "sell" }>(null);
  const [lastSaveResult, setLastSaveResult] = useState<null | { orderId: string; flow: "buy" | "sell"; nextText: string }>(null);
  const [shipmentSearchTerm, setShipmentSearchTerm] = useState("");
  const [shipmentStatusFilter, setShipmentStatusFilter] = useState<"all" | "active" | "in_transit" | "delivered">("all");
  const [shipmentSort, setShipmentSort] = useState<{ key: "createdAt" | "orderId" | "status"; direction: "asc" | "desc" }>({ key: "createdAt", direction: "desc" });
  const [shipmentPage, setShipmentPage] = useState(1);
  const [viewShipmentDetails, setViewShipmentDetails] = useState<null | {
    orderId: string;
    displayOrderId: string;
    carrierName: string;
    trackingNumber: string;
    trackingUrl: string;
    statusLabel: "ACTIVE" | "IN TRANSIT" | "DELIVERED";
    shippingAmount: string;
    createdAt?: string;
    flow: "buy" | "sell";
  }>(null);
  const shipmentDocUploadRef = React.useRef<HTMLInputElement>(null);
  const shipmentDocUploadTargetRef = React.useRef<{ label: string; currentValue?: string } | null>(null);
  const [shipmentDocLocalFiles, setShipmentDocLocalFiles] = useState<Record<string, { name: string; url: string }>>({});
  const shipmentDocLocalKey = (orderId: string, label: string) => `${orderId}::${label}`;
  const thirdPartyFormSectionRef = React.useRef<HTMLDivElement>(null);
  const orderLookupSectionRef = React.useRef<HTMLDivElement>(null);

  const getOrderFlow = useCallback((order?: { type?: string; flowType?: string } | null): "buy" | "sell" => {
    const typeValue = String(order?.type ?? order?.flowType ?? "").toLowerCase();
    return typeValue === "sell" ? "sell" : "buy";
  }, []);

  const findOrderByReference = useCallback((orderRef?: string | null) => {
    const trimmed = orderRef?.trim();
    if (!trimmed) return null;
    return allOrders.find((o) => o.id === trimmed || o.orderId === trimmed) ?? null;
  }, [allOrders]);

  const lookedUpStoreOrder = useMemo(() => {
    if (!thirdPartyTabOrderId) return null;
    return findOrderByReference(thirdPartyTabOrderId);
  }, [thirdPartyTabOrderId, findOrderByReference]);

  const lookedUpFlow = useMemo<"buy" | "sell" | null>(() => {
    const o = lookedUpStoreOrder as any;
    const t = String(o?.type ?? o?.flowType ?? "").toLowerCase();
    if (t === "buy") return "buy";
    if (t === "sell") return "sell";
    return null;
  }, [lookedUpStoreOrder]);

  const loadedOrder = lookedUpStoreOrder;

  const getNextStepByStatus = (flow: "buy" | "sell", status?: string) => {
    const s = String(status ?? "").trim();
    if (flow === "buy") {
      if (s === "Order Submitted") return "Awaiting Team Contact";
      if (s === "Awaiting Team Contact") return "Price Confirmed";
      if (s === "Price Confirmed") return "Payment Initiated";
      if (s === "Payment Initiated") return "Order Completed";
      return "—";
    }
    if (s === "Initiated") return "Pricing";
    if (s === "Pricing") return "Shipping";
    if (s === "Shipping") return "Completed";
    return "—";
  };

  const logisticsSummaryCounts = useMemo(() => {
    const normalize = (status?: string) =>
      String(status ?? "")
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, "_");
    let active = 0;
    let inTransit = 0;
    let delivered = 0;
    for (const s of shipments) {
      const st = normalize(s.status);
      if (st === "active") active += 1;
      if (st === "in_transit") inTransit += 1;
      if (st === "delivered") delivered += 1;
    }
    return { active, inTransit, delivered };
  }, [shipments]);

  const shipmentTableRows = useMemo(() => {
    const normalize = (status?: string) =>
      String(status ?? "")
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, "_");
    const inferFlow = (o: any): "buy" | "sell" | null => {
      const t = String(o?.type ?? o?.flowType ?? "").toLowerCase();
      if (t === "buy") return "buy";
      if (t === "sell") return "sell";
      return null;
    };
    const rows = shipments
      .map((shipment) => {
        const matchedOrder = allOrders.find((o) => o.id === shipment.orderId || (o as any).orderId === shipment.orderId);
        const orderFlow = inferFlow(matchedOrder);
        if (!orderFlow) return null;
        const orderId = matchedOrder?.id ?? shipment.orderId;
        const logistics = getLogisticsDetailsForOrder(state, orderId);
        const normalized = normalize(shipment.status);
        const statusLabel: "ACTIVE" | "IN TRANSIT" | "DELIVERED" =
          normalized === "delivered" ? "DELIVERED" : normalized === "in_transit" ? "IN TRANSIT" : "ACTIVE";
        const statusFilterKey: "active" | "in_transit" | "delivered" =
          statusLabel === "DELIVERED" ? "delivered" : statusLabel === "IN TRANSIT" ? "in_transit" : "active";
      return {
        orderId,
          displayOrderId: String((matchedOrder as any)?.orderId ?? orderId),
          carrierName: logistics?.carrierName || shipment.carrierName || shipment.carrier || "",
          trackingNumber: logistics?.trackingNumber || shipment.trackingNumber || "",
          trackingUrl: logistics?.trackingUrl || shipment.trackingUrl || "",
          statusLabel,
          statusFilterKey,
          shippingAmount: logistics?.shippingAmount || shipment.shippingAmount || "",
          createdAt: shipment.createdAt,
          flow: orderFlow,
        };
      })
      .filter((row): row is NonNullable<typeof row> => Boolean(row))
      .filter((row) => {
        // Filter by selected flow (buy/sell)
        if (row.flow !== selectedFlow) return false;
        // Filter by search term
        const search = shipmentSearchTerm.trim().toLowerCase();
        if (search && !row.displayOrderId.toLowerCase().includes(search)) return false;
        // Filter by status
        if (shipmentStatusFilter !== "all" && row.statusFilterKey !== shipmentStatusFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (shipmentSort.key === "createdAt") {
          const av = new Date(a.createdAt ?? 0).getTime();
          const bv = new Date(b.createdAt ?? 0).getTime();
          return shipmentSort.direction === "asc" ? av - bv : bv - av;
        }
        if (shipmentSort.key === "orderId") {
          return shipmentSort.direction === "asc"
            ? a.displayOrderId.localeCompare(b.displayOrderId)
            : b.displayOrderId.localeCompare(a.displayOrderId);
        }
        const statusWeight = (status: "ACTIVE" | "IN TRANSIT" | "DELIVERED") => (status === "ACTIVE" ? 1 : status === "IN TRANSIT" ? 2 : 3);
        const av = statusWeight(a.statusLabel);
        const bv = statusWeight(b.statusLabel);
        return shipmentSort.direction === "asc" ? av - bv : bv - av;
      });
    return rows;
  }, [shipments, allOrders, selectedFlow, shipmentSearchTerm, shipmentStatusFilter, shipmentSort, state]);

  const shipmentTotalRows = shipmentTableRows.length;
  const shipmentPageSize = 10;
  const shipmentTotalPages = Math.max(1, Math.ceil(shipmentTotalRows / shipmentPageSize));
  const currentShipmentPage = Math.min(shipmentPage, shipmentTotalPages);
  const paginatedShipmentRows = useMemo(() => {
    const start = (currentShipmentPage - 1) * shipmentPageSize;
    return shipmentTableRows.slice(start, start + shipmentPageSize);
  }, [shipmentTableRows, currentShipmentPage]);

  useEffect(() => {
    setShipmentPage(1);
  }, [selectedFlow, shipmentSearchTerm, shipmentStatusFilter, shipmentSort]);

  const toggleShipmentSort = (key: "orderId" | "status") => {
    setShipmentSort((prev) => {
      if (prev.key === key) {
        return { key, direction: prev.direction === "asc" ? "desc" : "asc" };
      }
      return { key, direction: "asc" };
    });
  };

  const statusBadgeClasses = (status: "ACTIVE" | "IN TRANSIT" | "DELIVERED") => {
    if (status === "DELIVERED") return "bg-green-100 text-green-700";
    if (status === "IN TRANSIT") return "bg-amber-100 text-amber-700";
    return "bg-blue-100 text-blue-700";
  };

  const handleEditShipmentFromTable = (orderId: string) => {
    onOpenLogisticsEdit?.(orderId);
  };

  const getStepInfo = (o: any): { stepIndex: number | null; stepLabel: string | null } => {
    const flowSteps = Array.isArray(o?.flowSteps) ? o.flowSteps : null;
    if (flowSteps && flowSteps.length > 0) {
      const activeIndex = flowSteps.findIndex((s: any) => Boolean(s?.active));
      const idx = activeIndex >= 0 ? activeIndex : flowSteps.findIndex((s: any) => !s?.completed);
      const safe = idx >= 0 ? idx : 0;
      return { stepIndex: safe + 1, stepLabel: String(flowSteps[safe]?.label ?? "") || null };
    }
    const cs = typeof o?.currentStep === "number" ? o.currentStep : null;
    return { stepIndex: cs, stepLabel: null };
  };

  const isLikelyUrl = (value?: string) => !!value && /^(https?:\/\/|data:|blob:)/i.test(value);
  const docFieldForLabel = (label: string): "assayRequest" | "invoice" | "labReportPdf" | "certificatePdf" | null => {
    if (/assay/i.test(label)) return "assayRequest";
    if (/invoice/i.test(label)) return "invoice";
    if (/lab report/i.test(label)) return "labReportPdf";
    if (/final certificate|certificate/i.test(label)) return "certificatePdf";
    return null;
  };

  const handleViewShipmentDocument = (label: string, value?: string) => {
    if (!value) {
      toast.error("No document found", { description: `${label} is not available for this shipment.` });
      return;
    }
    if (!isLikelyUrl(value)) {
      toast.error("Preview unavailable", { description: `${label} does not have a file URL. Upload a new version to attach a file.` });
      return;
    }
    window.open(value, "_blank", "noopener,noreferrer");
  };

  const handleDownloadShipmentDocument = (label: string, value?: string) => {
    if (!value) {
      toast.error("No document found", { description: `${label} is not available for download.` });
      return;
    }
    if (!isLikelyUrl(value)) {
      toast.error("Download unavailable", { description: `${label} does not have a downloadable file URL yet.` });
      return;
    }
    const a = document.createElement("a");
    a.href = value;
    const fallbackName = `${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`;
    a.download = value.split("/").pop() || fallbackName;
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleLookupOrder = async () => {
    const input = orderIdInput.trim();
    if (!input) {
      toast.error("Enter Order ID");
      return;
    }

    const isHumanOrderId = input.startsWith(HUMAN_ORDER_ID_PREFIX);

    // If user enters a human-readable orderId (MB-ORDER-...), map it to the Mongo _id stored in `allOrders`.
    const fromStore = isHumanOrderId ? allOrders.find((o) => o.orderId === input) : allOrders.find((o) => o.id === input);
    if (fromStore) {
      const actualFlow = String((fromStore as any).type ?? (fromStore as any).flowType ?? "").toLowerCase() === "sell" ? "sell" : "buy";
      if (actualFlow !== selectedFlow) {
        setFlowMismatchDetected({ actual: actualFlow, entered: selectedFlow });
        toast.message(
          actualFlow === "sell"
            ? "This is a SELL order, but you're in Buy Orders view. Switch tabs?"
            : "This is a BUY order, but you're in Sell Orders view. Switch tabs?"
        );
      } else {
        setFlowMismatchDetected(null);
      }
      setLookedUpOrder({
        id: fromStore.id,
        userId: fromStore.userId,
        mineral: fromStore.mineral,
        qty: fromStore.qty,
        unit: fromStore.unit,
        aiEstimatedAmount: fromStore.aiEstimatedAmount,
        currency: fromStore.currency,
        contactInfo: fromStore.contactInfo,
        status: fromStore.status,
      });
      setThirdPartyTabOrderId(fromStore.id);
      loadExistingForOrder(fromStore.id);
      return;
    }

    setOrderLookupLoading(true);
    try {
      if (isHumanOrderId) {
        const list = await fetchOrders({ limit: 500 });
        const match = list?.orders?.find((o) => String(o.orderId) === input);
        if (!match) throw new Error("not found");

        const orderMongoId = (match.id as string) || (match as { _id?: { toString: () => string } })._id?.toString?.();
        if (!orderMongoId) throw new Error("not found");

        setLookedUpOrder({
          id: orderMongoId,
          userId: match.userId,
          mineral: (match.mineralName as string) || (match.mineral as string) || "—",
          qty: String(match.quantity ?? (match as any).qty ?? ""),
          unit: (match.unit as string) || "kg",
          aiEstimatedAmount: String((match as any).amount ?? match.totalDue ?? ""),
          currency: (match.currency as string) || "USD",
          contactInfo: (match.contactInfo as any) ?? undefined,
          status: match.status as any,
        });
        setThirdPartyTabOrderId(orderMongoId);
        loadExistingForOrder(orderMongoId);
      } else {
        const order = await fetchOrder(input);
        const o = order as { _id?: string; id?: string; userId?: string; mineralName?: string; mineral?: string; quantity?: number; qty?: string; amount?: string; totalDue?: number; unit?: string; contactInfo?: { name?: string; email?: string }; status?: string; currency?: string };
        const orderId = (o._id ?? o.id ?? input) as string;
        setLookedUpOrder({
          id: orderId,
          userId: o.userId,
          mineral: o.mineralName ?? o.mineral,
          qty: String(o.quantity ?? o.qty ?? ""),
          unit: o.unit ?? "kg",
          aiEstimatedAmount: String(o.amount ?? o.totalDue ?? ""),
          currency: o.currency ?? "USD",
          contactInfo: o.contactInfo,
          status: o.status,
        });
        setThirdPartyTabOrderId(orderId);
        loadExistingForOrder(orderId);
      }
    } catch {
      toast.error("Order not found", { description: `No order found for "${input}". Try a valid MB-ORDER id that exists in the dashboard list, or use the MongoDB _id.` });
      setLookedUpOrder(null);
    } finally {
      setOrderLookupLoading(false);
    }
  };

  const handleSaveLogisticsDetails = async () => {
    const orderId = thirdPartyTabOrderId || allOrders[0]?.id;
    if (!orderId) {
      toast.error("Select an Order / Shipment ID");
      return;
    }
    if (!thirdPartyForm.trackingNumber?.trim()) {
      toast.error("Tracking Number required");
      return;
    }
    const url = (thirdPartyForm.trackingUrl ?? "").trim();
    if (!url) {
      toast.error("Tracking URL required");
      return;
    }
    if (!url.startsWith("https://")) {
      toast.error("Tracking URL must start with https://");
      return;
    }
    setSavingLogistics(true);
    try {
      const existingList = await fetchShipments({ orderId });
      const existing = existingList[0];
      const body: Record<string, unknown> = {
        orderId,
        carrier: thirdPartyForm.carrierName || undefined,
        carrierName: thirdPartyForm.carrierName || undefined,
        trackingNumber: thirdPartyForm.trackingNumber.trim(),
        trackingUrl: url,
        contactPhone: thirdPartyForm.contactPhone || undefined,
        contactEmail: thirdPartyForm.contactEmail || undefined,
        notes: thirdPartyForm.notes || undefined,
        shippingAmount: thirdPartyForm.shippingAmount || undefined,
        shippingCurrency: thirdPartyForm.shippingCurrency || "USD",
      };
      let shipmentId: string | undefined;
      if (existing?.id) {
        await updateShipment(existing.id, body);
        shipmentId = existing.id;
      } else {
        const created = await createShipment(body);
        shipmentId = (created as { id?: string }).id;
      }
      const payload: LogisticsDetails = {
        orderId,
        ...thirdPartyForm,
        qrPayload: thirdPartyForm.qrPayload || thirdPartyForm.trackingUrl || "",
        updatedAt: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
        shipmentId,
        sentVia: getLogisticsDetailsForOrder(state, orderId)?.sentVia,
      };
      dispatch({ type: "SET_LOGISTICS_DETAILS", payload });
      const ord = allOrders.find((o) => o.id === orderId);
      const flow: "buy" | "sell" = ord && String((ord as any).type ?? (ord as any).flowType ?? "").toLowerCase() === "sell" ? "sell" : "buy";
      if (ord?.type === "Sell" && thirdPartyForm.trackingNumber?.trim()) {
        try {
          const prev = Array.isArray(ord.timeline) ? [...(ord.timeline as Record<string, unknown>[])] : [];
          const stepKey = "Sell: Logistics in progress";
          if (!prev.some((e) => String((e as { step?: string }).step) === stepKey)) {
            prev.push({
              step: stepKey,
              status: "completed",
              note: thirdPartyForm.trackingNumber.trim(),
              timestamp: new Date().toISOString(),
              updatedBy: "Logistics",
            });
            await apiUpdateOrder(orderId, {
              timeline: prev,
              logisticsDetailsSentAt: new Date().toISOString(),
            });
            dispatch({
              type: "UPDATE_ORDER",
              payload: { ...ord, timeline: prev, logisticsDetailsSentAt: new Date().toISOString() },
            });
          }
        } catch {
          /* non-fatal */
        }
      }
      if (ord?.type === "Sell") {
        toast.success("Logistics details saved internally");
      } else {
        toast.success("3rd party details saved", { description: `Order ${orderId}. Link/QR will appear in customer app.` });
      }
      setLastSaveResult({
        orderId,
        flow,
        nextText: flow === "buy" ? "✅ Saved! Next: Payment Initiated (Step 4)" : "✅ Saved! Next: Mark as Shipped",
      });
      setThirdPartyForm({ ...EMPTY_THIRD_PARTY_FORM });
      setThirdPartyTabOrderId("");
      setOrderIdInput("");
      setLookedUpOrder(null);
      setFlowMismatchDetected(null);
    } catch (e) {
      toast.error("Failed to save", { description: e instanceof Error ? e.message : "Could not save logistics details." });
    } finally {
      setSavingLogistics(false);
    }
  };

  const transactionForOrder = sendTxOrderId ? state.transactions.find((t) => t.orderId === sendTxOrderId) : null;
  const orderForSendTx = sendTxOrderId ? allOrders.find((o) => o.id === sendTxOrderId) : null;

  const openSendTransactionDialog = (orderId: string) => {
    const o = allOrders.find((x) => x.id === orderId);
    if (o?.type === "Sell") {
      toast.message("Buy orders only", { description: "Send transaction details is for Buy settlements. Sell flow uses payment in Orders." });
      return;
    }
    setSendTxOrderId(orderId);
  };

  const handleCopyTransactionDetails = () => {
    if (!transactionForOrder || !orderForSendTx) return;
    const userName = getRegistryUserName(state.registryUsers, orderForSendTx.userId);
    const lines = [
      `Transaction: ${transactionForOrder.id}`,
      `Order: ${transactionForOrder.orderId}`,
      `Counterparty: ${userName}`,
      `Type: ${transactionForOrder.orderType}`,
      `Mineral: ${transactionForOrder.mineral}`,
      `Amount: ${transactionForOrder.finalAmount} ${transactionForOrder.currency}`,
      `Fee: ${transactionForOrder.serviceFee ?? "—"}`,
      `Net: ${transactionForOrder.netAmount ?? "—"}`,
      `Method: ${transactionForOrder.method}`,
      `Status: ${transactionForOrder.status}`,
      `Date: ${transactionForOrder.date} ${transactionForOrder.time}`,
      transactionForOrder.settlementNote ? `Note: ${transactionForOrder.settlementNote}` : "",
    ].filter(Boolean);
    const text = lines.join("\n");
    navigator.clipboard.writeText(text).then(() => toast.success("Transaction details copied to clipboard"));
  };

  const handleSendTransactionByEmail = () => {
    const email = sendTxEmail.trim();
    if (!transactionForOrder) return;
    if (email) {
      toast.success("Transaction details sent", { description: `Sent to ${email} for ${transactionForOrder.id}` });
    } else {
      toast.success("Transaction details ready to send", { description: `Order ${sendTxOrderId} — add email and use your mail client or integration.` });
    }
    setSendTxOrderId(null);
    setSendTxEmail("");
  };

  const loadExistingForOrder = useCallback((orderId: string) => {
    const existing = getLogisticsDetailsForOrder(state, orderId);
    if (existing) {
      setThirdPartyForm({
        carrierName: existing.carrierName,
        trackingNumber: existing.trackingNumber,
        trackingUrl: existing.trackingUrl,
        qrPayload: existing.qrPayload,
        contactPhone: existing.contactPhone,
        contactEmail: existing.contactEmail,
        notes: existing.notes,
        shippingAmount: existing.shippingAmount ?? "",
        shippingCurrency: existing.shippingCurrency ?? "USD",
      });
    } else {
      setThirdPartyForm({ ...EMPTY_THIRD_PARTY_FORM });
    }
    setThirdPartyTabOrderId(orderId);
  }, [state.logisticsDetails]);

  useEffect(() => {
    const orderRef = initialOrderId?.trim();
    if (!orderRef) return;
    const matchedOrder = findOrderByReference(orderRef);
    if (openThirdPartyTab) {
      if (matchedOrder) {
        const actualFlow = getOrderFlow(matchedOrder as { type?: string; flowType?: string });
        setSelectedFlow(actualFlow);
        setFlowMismatchDetected(null);
      }
      setOrderIdInput("");
      setLookedUpOrder(null);
      setThirdPartyTabOrderId("");
      setThirdPartyForm({ ...EMPTY_THIRD_PARTY_FORM });
      setActiveTab("third-party");
      return;
    }
    if (matchedOrder) {
      const actualFlow = getOrderFlow(matchedOrder as { type?: string; flowType?: string });
      setSelectedFlow(actualFlow);
      setFlowMismatchDetected(null);
      setLookedUpOrder({
        id: matchedOrder.id,
        userId: matchedOrder.userId,
        mineral: matchedOrder.mineral,
        qty: matchedOrder.qty,
        unit: matchedOrder.unit,
        aiEstimatedAmount: matchedOrder.aiEstimatedAmount,
        currency: matchedOrder.currency,
        contactInfo: matchedOrder.contactInfo,
        status: matchedOrder.status,
      });
      setOrderIdInput(String((matchedOrder as { orderId?: string }).orderId ?? matchedOrder.id));
      loadExistingForOrder(matchedOrder.id);
    } else {
      setOrderIdInput(orderRef);
      setLookedUpOrder(null);
      loadExistingForOrder(orderRef);
    }
    setActiveTab("third-party");
  }, [findOrderByReference, getOrderFlow, initialOrderId, loadExistingForOrder, openThirdPartyTab]);

  /** Sync edit form when opening/closing a shipment detail. */
  useEffect(() => {
    if (selectedLogisticsShipmentForDetail) {
      const d = state.logisticsDetails[selectedLogisticsShipmentForDetail];
      setDetailLogisticsEditForm(d ? {
        carrierName: d.carrierName,
        trackingNumber: d.trackingNumber,
        trackingUrl: d.trackingUrl,
        qrPayload: d.qrPayload,
        contactPhone: d.contactPhone,
        contactEmail: d.contactEmail,
        notes: d.notes,
        shippingAmount: d.shippingAmount ?? "",
        shippingCurrency: d.shippingCurrency ?? "USD",
      } : {
        carrierName: "",
        trackingNumber: "",
        trackingUrl: "",
        qrPayload: "",
        contactPhone: "",
        contactEmail: "",
        notes: "",
        shippingAmount: "",
        shippingCurrency: "USD",
      });
    } else {
      setDetailLogisticsEditForm(null);
    }
  }, [selectedLogisticsShipmentForDetail, state.logisticsDetails]);

  const orderForLink = initialOrderId ? findOrderByReference(initialOrderId) : null;

  return (
    <div className="dashboard-screen p-6 space-y-6">
      {!selectedLogisticsShipmentForDetail && (
      <>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Logistics Partners - Active Shipments</h1>
          <p className="text-muted-foreground">Manage carriers, shipments, and logistics performance.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {orderForLink && onOpenOrderDetail && (
            <Button variant="outline" size="sm" className="text-emerald-600 border-emerald-200" onClick={() => onOpenOrderDetail(orderForLink.id, orderForLink.type === "Buy" ? "buy" : "sell")}>
              Open order detail
            </Button>
          )}
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="h-10 bg-slate-100 dark:bg-slate-800 p-1 gap-1 rounded-lg">
          <TabsTrigger value="third-party" className="rounded-md text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400">3rd Party Details</TabsTrigger>
        </TabsList>

        <TabsContent value="third-party" className="mt-4">
          {/* Flow toggle (Buy | Sell) */}
          <div className="flex items-center gap-2 mb-4">
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 gap-1">
              <button
                type="button"
                className={`logistics-flow-tab ${selectedFlow === "buy" ? "logistics-flow-tab--active" : ""}`}
                onClick={() => setSelectedFlow("buy")}
              >
                Buy Orders
              </button>
              <button
                type="button"
                className={`logistics-flow-tab ${selectedFlow === "sell" ? "logistics-flow-tab--active" : ""}`}
                onClick={() => setSelectedFlow("sell")}
              >
                Sell Orders
              </button>
            </div>
               </div>

          {/* Logistics Summary */}
          <div className="mb-6">
            <div className="mb-2">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">📦 Logistics Summary</p>
                    </div>
            <div className="grid grid-cols-3 gap-3 mb-4">
              <div className="bg-blue-50 rounded-lg p-3 flex flex-col items-center gap-1 shadow-sm">
                <Package className="w-6 h-6 text-blue-400" />
                <span className="text-xs font-medium text-blue-600">ACTIVE</span>
                <span className="text-xl font-bold text-blue-600">{logisticsSummaryCounts.active}</span>
          </div>
              <div className="bg-amber-50 rounded-lg p-3 flex flex-col items-center gap-1 shadow-sm">
                <Truck className="w-6 h-6 text-amber-400" />
                <span className="text-xs font-medium text-amber-600">IN TRANSIT</span>
                <span className="text-xl font-bold text-amber-600">{logisticsSummaryCounts.inTransit}</span>
                    </div>
              <div className="bg-green-50 rounded-lg p-3 flex flex-col items-center gap-1 shadow-sm">
                <CheckCircle2 className="w-6 h-6 text-green-400" />
                <span className="text-xs font-medium text-green-600">DELIVERED</span>
                <span className="text-xl font-bold text-green-600">{logisticsSummaryCounts.delivered}</span>
                    </div>
                    </div>
                    </div>

          {/* Order ID lookup — enter order ID to add or edit 3rd party details */}
          <Card ref={orderLookupSectionRef} className="border border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900 rounded-2xl overflow-hidden mb-6">
            <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
              <CardTitle className="text-base font-semibold text-slate-900 dark:text-white">Order ID lookup</CardTitle>
              <CardDescription className="text-xs text-slate-500 dark:text-slate-400">Enter a Buy or Sell order ID to add or edit 3rd party logistics. Order details will auto-populate.</CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <div className="flex flex-wrap items-end gap-2">
                <div className="flex-1 min-w-[200px]">
                  <Label className="text-xs font-medium text-slate-600 dark:text-slate-400">Order ID</Label>
                  <Input
                    placeholder={`e.g. ${HUMAN_ORDER_ID_PREFIX}12345 or MongoDB _id`}
                    value={orderIdInput}
                    onChange={(e) => setOrderIdInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleLookupOrder()}
                    className="mt-1 rounded-lg border-slate-200 dark:border-slate-700 bg-[#f9fafb] focus:border-[#16a34a] focus:ring-[#16a34a]/10"
                  />
                </div>
                <Button
                  onClick={handleLookupOrder}
                  disabled={orderLookupLoading}
                  className="bg-[#16a34a] hover:bg-[#15803d] text-white rounded-lg"
                >
                  {orderLookupLoading ? "Looking up…" : "Lookup"}
                </Button>
              </div>
              {flowMismatchDetected && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3">
                  <span>
                    {flowMismatchDetected.actual.toUpperCase()} order detected, but you are in{" "}
                    {flowMismatchDetected.entered === "buy" ? "Buy Orders" : "Sell Orders"} view.
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-lg"
                    onClick={() => setSelectedFlow(flowMismatchDetected.actual)}
                  >
                    Switch tabs
                  </Button>
                </div>
              )}
              {lookedUpOrder && (
                <>
                  {/* Order Context Info Box */}
                  {loadedOrder && (() => {
                    const flow = lookedUpFlow ?? (String((loadedOrder as any).type ?? (loadedOrder as any).flowType ?? "").toLowerCase() === "sell" ? "sell" : "buy");
                    const flowLabel = flow === "buy" ? "Buy Order" : "Sell Order";
                    const status = String((loadedOrder as any).status ?? "—");
                    const nextStep = getNextStepByStatus(flow, status);
                    return (
                      <div className={`border-l-4 bg-gray-50 rounded-lg p-4 mb-6 space-y-2 ${flow === "buy" ? "border-l-blue-500" : "border-l-purple-500"}`}>
                        <p className="text-sm font-semibold text-slate-900">📦 Order Context</p>
                        <p className="text-sm text-slate-700">
                          Order ID: <span className="font-bold">{(loadedOrder as any).orderId ?? loadedOrder.id}</span>
                        </p>
                        <div className="text-sm text-slate-700 flex items-center gap-2">
                          <span>Type:</span>
                          <Badge className={`border-0 text-[10px] font-semibold ${flow === "buy" ? "bg-blue-100 text-blue-700" : "bg-purple-100 text-purple-700"}`}>
                            {flowLabel}
                          </Badge>
                        </div>
                        <p className="text-sm text-slate-600">Current Status: {status}</p>
                        <p className="text-sm font-semibold text-slate-900">Next Step: {status} → {nextStep}</p>
                      </div>
                    );
                  })()}

                  {/* Quick stats */}
                  {lookedUpStoreOrder && (() => {
                    const flow = lookedUpFlow ?? (String((lookedUpStoreOrder as any).type ?? "").toLowerCase() === "sell" ? "sell" : "buy");
                    const { stepIndex, stepLabel } = getStepInfo(lookedUpStoreOrder as any);
                    const trackingAdded = Boolean(thirdPartyForm.trackingNumber.trim() && (thirdPartyForm.trackingUrl ?? "").trim());
                    return (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <Card className="border border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900 rounded-2xl">
                          <CardContent className="p-3">
                            <p className="text-[10px] font-semibold text-slate-400 uppercase">Order ID</p>
                            <p className="text-xs font-mono font-bold text-slate-900 dark:text-white truncate">{(lookedUpStoreOrder as any).orderId ?? lookedUpStoreOrder.id}</p>
                          </CardContent>
                        </Card>
                        <Card className="border border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900 rounded-2xl">
                          <CardContent className="p-3">
                            <p className="text-[10px] font-semibold text-slate-400 uppercase">Order Type</p>
                            <Badge className={`mt-1 border-0 text-[10px] font-semibold ${flow === "buy" ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-200" : "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-200"}`}>
                              {flow === "buy" ? "Buy" : "Sell"}
                            </Badge>
                          </CardContent>
                        </Card>
                        <Card className="border border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900 rounded-2xl">
                          <CardContent className="p-3">
                            <p className="text-[10px] font-semibold text-slate-400 uppercase">Current Status</p>
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{String((lookedUpStoreOrder as any).status ?? "—")}</p>
                            {stepIndex && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                Step {stepIndex}{stepLabel ? `: ${stepLabel}` : ""}
                              </p>
                            )}
                          </CardContent>
                        </Card>
                        <Card className="border border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900 rounded-2xl">
                          <CardContent className="p-3">
                            <p className="text-[10px] font-semibold text-slate-400 uppercase">Tracking Added</p>
                            <p className={`text-xs font-semibold ${trackingAdded ? "text-emerald-600 dark:text-emerald-400" : "text-slate-600 dark:text-slate-300"}`}>
                              {trackingAdded ? "Yes" : "No"}
                            </p>
                          </CardContent>
                        </Card>
                      </div>
                    );
                  })()}

                  {/* Context box */}
                  {lookedUpStoreOrder && (() => {
                    const flow = lookedUpFlow ?? (String((lookedUpStoreOrder as any).type ?? "").toLowerCase() === "sell" ? "sell" : "buy");
                    const { stepIndex, stepLabel } = getStepInfo(lookedUpStoreOrder as any);
                    return (
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-4">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          📦 Editing logistics for {flow.toUpperCase()} Order {(lookedUpStoreOrder as any).orderId ?? lookedUpStoreOrder.id}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                          Current step: {stepIndex ? `Step ${stepIndex}` : "—"}{stepLabel ? ` - ${stepLabel}` : ""}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          This will affect the {flow.toUpperCase()} flow
                        </p>
                      </div>
                    );
                  })()}

                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-[#f9fafb] dark:bg-slate-800/50 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                    <div><span className="text-[10px] font-semibold text-slate-400 uppercase">Buyer / Name</span><p className="font-medium text-slate-900 dark:text-white">{lookedUpOrder.contactInfo?.name ?? getRegistryUserName(state.registryUsers, lookedUpOrder.userId) ?? "—"}</p></div>
                    <div><span className="text-[10px] font-semibold text-slate-400 uppercase">Mineral</span><p className="font-medium text-slate-900 dark:text-white">{lookedUpOrder.mineral ?? "—"}</p></div>
                    <div><span className="text-[10px] font-semibold text-slate-400 uppercase">Quantity</span><p className="font-medium text-slate-900 dark:text-white">{lookedUpOrder.qty ?? "—"} {lookedUpOrder.unit ?? ""}</p></div>
                    {!hidePriceAmounts() && (
                      <div><span className="text-[10px] font-semibold text-slate-400 uppercase">Price</span><p className="font-medium text-slate-900 dark:text-white">{lookedUpOrder.aiEstimatedAmount ?? "—"} {lookedUpOrder.currency ?? ""}</p></div>
                    )}
                    <div className="sm:col-span-2"><span className="text-[10px] font-semibold text-slate-400 uppercase">Email</span><p className="font-medium text-slate-900 dark:text-white truncate">{lookedUpOrder.contactInfo?.email ?? "—"}</p></div>
                  </div>
                  <div ref={thirdPartyFormSectionRef} className="border-t border-slate-200 dark:border-slate-700 pt-4 mt-4 space-y-4">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">Shipment details — add tracking and save</h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Required: Tracking number and Tracking URL (https://). Fill the form below and click Save.</p>
                    </div>
                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-[#dcfce7]/30 dark:bg-emerald-900/10 p-4 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div><Label className="text-xs">Carrier name</Label><Input placeholder="e.g. DHL Global" value={thirdPartyForm.carrierName} onChange={(e) => setThirdPartyForm((f) => ({ ...f, carrierName: e.target.value }))} className="mt-1 rounded-lg border-slate-200 bg-[#f9fafb]" /></div>
                        <div><Label className="text-xs">Tracking number *</Label><Input placeholder="Required" value={thirdPartyForm.trackingNumber} onChange={(e) => setThirdPartyForm((f) => ({ ...f, trackingNumber: e.target.value }))} className="mt-1 rounded-lg border-slate-200 bg-[#f9fafb]" /></div>
                      </div>
                      <div><Label className="text-xs">Tracking URL (https://) *</Label><Input placeholder="https://..." value={thirdPartyForm.trackingUrl} onChange={(e) => setThirdPartyForm((f) => ({ ...f, trackingUrl: e.target.value }))} className="mt-1 rounded-lg border-slate-200 bg-[#f9fafb]" /></div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div><Label className="text-xs">Contact phone</Label><Input placeholder="+1 234 567 8900" value={thirdPartyForm.contactPhone} onChange={(e) => setThirdPartyForm((f) => ({ ...f, contactPhone: e.target.value }))} className="mt-1 rounded-lg border-slate-200 bg-[#f9fafb]" /></div>
                        <div><Label className="text-xs">Contact email</Label><Input type="email" placeholder="support@carrier.com" value={thirdPartyForm.contactEmail} onChange={(e) => setThirdPartyForm((f) => ({ ...f, contactEmail: e.target.value }))} className="mt-1 rounded-lg border-slate-200 bg-[#f9fafb]" /></div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div><Label className="text-xs">Shipping amount ($)</Label><Input placeholder="e.g. 1250" value={thirdPartyForm.shippingAmount} onChange={(e) => setThirdPartyForm((f) => ({ ...f, shippingAmount: e.target.value }))} className="mt-1 rounded-lg border-slate-200 bg-[#f9fafb]" /></div>
                        <div><Label className="text-xs">Notes</Label><Input placeholder="Optional" value={thirdPartyForm.notes} onChange={(e) => setThirdPartyForm((f) => ({ ...f, notes: e.target.value }))} className="mt-1 rounded-lg border-slate-200 bg-[#f9fafb]" /></div>
                      </div>
                      <Button
                        onClick={handleSaveLogisticsDetails}
                        disabled={savingLogistics}
                        className="partner-fetch-btn w-full sm:w-auto h-11 px-6 rounded-lg font-semibold shadow-sm border-0"
                      >
                        {savingLogistics ? "Saving…" : `Save logistics for ${((lookedUpFlow ?? selectedFlow) === "sell") ? "SELL" : "BUY"} Order`}
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Post-save next-step + navigation */}
          {lastSaveResult && (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div>
                <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">{lastSaveResult.nextText}</p>
                <p className="text-xs text-emerald-800/80 dark:text-emerald-200/80">
                  Order: <span className="font-mono font-semibold">{lastSaveResult.orderId}</span>
                </p>
                  </div>
              {onOpenOrderDetail && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-xl border-emerald-300 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:text-emerald-200 dark:hover:bg-emerald-900/20"
                  onClick={() => onOpenOrderDetail(lastSaveResult.orderId, lastSaveResult.flow)}
                >
                  Go to order detail →
                </Button>
              )}
                </div>
          )}

          {selectedFlow && (
            <div className="mt-10 space-y-4">
                  <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Shipment Details - {selectedFlow === "buy" ? "Buy" : "Sell"} Orders
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">All active shipments</p>
                  </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <Input
                  placeholder="Search by Order ID"
                  value={shipmentSearchTerm}
                  onChange={(e) => setShipmentSearchTerm(e.target.value)}
                  className="sm:max-w-sm"
                />
                <Select value={shipmentStatusFilter} onValueChange={(value: "all" | "active" | "in_transit" | "delivered") => setShipmentStatusFilter(value)}>
                  <SelectTrigger className="sm:w-[200px]">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="in_transit">In Transit</SelectItem>
                    <SelectItem value="delivered">Delivered</SelectItem>
                  </SelectContent>
                </Select>
          </div>

              {shipmentTotalRows === 0 ? (
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-6 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900">
                  <p>No shipments yet for {selectedFlow === "buy" ? "Buy" : "Sell"} orders.</p>
                  <button
                    type="button"
                    className="mt-2 text-blue-600 hover:text-blue-700 underline underline-offset-2"
                    onClick={() => orderLookupSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
                  >
                    Start by looking up an order ID above
                  </button>
            </div>
              ) : (
                <>
                  <div className="rounded-xl border border-gray-200 overflow-x-auto">
              <Table>
                <TableHeader>
                        <TableRow className="bg-gray-100 hover:bg-gray-100">
                          <TableHead>
                            <button type="button" className="text-xs font-semibold text-slate-700" onClick={() => toggleShipmentSort("orderId")}>
                              Order ID {shipmentSort.key === "orderId" ? (shipmentSort.direction === "asc" ? "↑" : "↓") : ""}
                            </button>
                          </TableHead>
                          <TableHead>Carrier Name</TableHead>
                          <TableHead>Tracking #</TableHead>
                          <TableHead>
                            <button type="button" className="text-xs font-semibold text-slate-700" onClick={() => toggleShipmentSort("status")}>
                              Status {shipmentSort.key === "status" ? (shipmentSort.direction === "asc" ? "↑" : "↓") : ""}
                            </button>
                          </TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                        {paginatedShipmentRows.map((row) => (
                          <TableRow key={`${row.orderId}-${row.createdAt ?? ""}`} className="hover:bg-gray-50">
                            <TableCell>
                              <button
                                type="button"
                                className="text-blue-600 hover:text-blue-700 underline underline-offset-2"
                                onClick={() => onOpenOrderDetail?.(row.orderId, row.flow)}
                              >
                                {row.displayOrderId}
                              </button>
                          </TableCell>
                            <TableCell className={row.carrierName ? "" : "text-slate-400"}>{row.carrierName || "—"}</TableCell>
                          <TableCell>
                              {row.trackingNumber ? (
                                row.trackingUrl ? (
                                  <a href={row.trackingUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:text-blue-700 underline underline-offset-2">
                                    {row.trackingNumber}
                                  </a>
                                ) : (
                                  row.trackingNumber
                                )
                              ) : (
                                <span className="text-slate-400">—</span>
                            )}
                          </TableCell>
                            <TableCell>
                              <Badge className={`${statusBadgeClasses(row.statusLabel)} border-0`}>{row.statusLabel}</Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="inline-flex items-center gap-2">
                              <Button
                                  type="button"
                                variant="outline"
                                size="sm"
                                  className="h-8 text-sm"
                                  onClick={() => setViewShipmentDetails({
                                    orderId: row.orderId,
                                    displayOrderId: row.displayOrderId,
                                    carrierName: row.carrierName,
                                    trackingNumber: row.trackingNumber,
                                    trackingUrl: row.trackingUrl,
                                    statusLabel: row.statusLabel,
                                    shippingAmount: row.shippingAmount,
                                    createdAt: row.createdAt,
                                    flow: row.flow,
                                  })}
                                >
                                  <Eye className="w-4 h-4 mr-1" />
                                  View
                              </Button>
                              <Button
                                  type="button"
                                size="sm"
                                  className="partner-fetch-btn partner-fetch-btn-sm h-8 text-sm border-0"
                                  onClick={() => handleEditShipmentFromTable(row.orderId)}
                                >
                                  <Pencil className="w-4 h-4 mr-1" />
                                  Edit
                              </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-sm text-slate-600">
                    <p>
                      Showing {(currentShipmentPage - 1) * shipmentPageSize + 1}-
                      {Math.min(currentShipmentPage * shipmentPageSize, shipmentTotalRows)} of {shipmentTotalRows} shipments
                    </p>
                    {shipmentTotalPages > 1 && (
                      <div className="flex items-center gap-1">
                              <Button
                          type="button"
                          variant="outline"
                                size="sm"
                          disabled={currentShipmentPage === 1}
                          onClick={() => setShipmentPage((p) => Math.max(1, p - 1))}
                              >
                          Previous
                              </Button>
                        {Array.from({ length: shipmentTotalPages }, (_, i) => i + 1).map((page) => (
                                  <Button
                            key={page}
                            type="button"
                            variant={page === currentShipmentPage ? "default" : "outline"}
                                    size="sm"
                            onClick={() => setShipmentPage(page)}
                                  >
                            {page}
                                  </Button>
                        ))}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={currentShipmentPage === shipmentTotalPages}
                          onClick={() => setShipmentPage((p) => Math.min(shipmentTotalPages, p + 1))}
                        >
                          Next
                        </Button>
                            </div>
                  )}
            </div>
                </>
              )}
          </div>
          )}

          <Dialog open={Boolean(viewShipmentDetails)} onOpenChange={(open) => !open && setViewShipmentDetails(null)}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Shipment Details</DialogTitle>
                <DialogDescription>Read-only shipment information</DialogDescription>
              </DialogHeader>
              {viewShipmentDetails && (
                <div className="space-y-2 text-sm">
                  <p><span className="text-slate-500">Order ID:</span> <span className="font-medium">{viewShipmentDetails.displayOrderId}</span></p>
                  <p><span className="text-slate-500">Carrier Name:</span> <span className="font-medium">{viewShipmentDetails.carrierName || "—"}</span></p>
                  <p><span className="text-slate-500">Tracking Number:</span> <span className="font-medium">{viewShipmentDetails.trackingNumber || "—"}</span></p>
                  <p>
                    <span className="text-slate-500">Tracking URL:</span>{" "}
                    {viewShipmentDetails.trackingUrl ? (
                      <a href={viewShipmentDetails.trackingUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:text-blue-700 underline underline-offset-2">
                        {viewShipmentDetails.trackingUrl}
                      </a>
                    ) : (
                      <span className="font-medium">—</span>
                    )}
                  </p>
                  <p><span className="text-slate-500">Status:</span> <Badge className={`${statusBadgeClasses(viewShipmentDetails.statusLabel)} border-0`}>{viewShipmentDetails.statusLabel}</Badge></p>
                  <p><span className="text-slate-500">Shipping Cost:</span> <span className="font-medium">{viewShipmentDetails.shippingAmount || "—"}</span></p>
                  <p><span className="text-slate-500">Created Date:</span> <span className="font-medium">{viewShipmentDetails.createdAt ? new Date(viewShipmentDetails.createdAt).toLocaleString() : "—"}</span></p>
                </div>
              )}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setViewShipmentDetails(null)}>
                  Close
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Only lookup + 3rd party details form kept per simplified layout */}
        </TabsContent>
      </Tabs>
      </>
      )}

      {/* Logistics shipment detail — inline (side nav visible), same pattern as Testing & Certification 3rd party detail */}
      {selectedLogisticsShipmentForDetail && (() => {
        const orderId = selectedLogisticsShipmentForDetail;
        const details = state.logisticsDetails[orderId];
        const order = allOrders.find((o) => o.id === orderId);
        const persistedLogisticsDocs = Array.isArray((order as { logisticsDocuments?: unknown[] } | undefined)?.logisticsDocuments)
          ? (((order as { logisticsDocuments?: unknown[] }).logisticsDocuments ?? []) as Array<{ label?: string; name?: string; url?: string; key?: string; uploadedAt?: string }>)
          : [];
        const getPersistedDocByLabel = (label: string) =>
          persistedLogisticsDocs
            .filter((d) => d && d.label === label && typeof d.url === "string" && d.url)
            .slice(-1)[0];
        // `apiShipments.orderId` sometimes doesn't match the same "id" shape used by dashboard orders.
        // Prefer matching by `orderId`, but fall back to `state.logisticsDetails[orderId].shipmentId` when available.
        const shipmentForOrder =
          apiShipments.find((s) => s.orderId === orderId) ??
          (details?.shipmentId ? apiShipments.find((s) => s.id === details.shipmentId) : undefined);
        const linkedUser = order?.userId ? state.registryUsers.find((u) => u.id === order.userId) : null;
        const activeTesting = (state.activeTestingOrders ?? []).find((a) => a.orderId === orderId);
        const partnerThirdParty = getPartnerThirdPartyForOrder(state, orderId);
        const transaction = state.transactions.find((t) => t.orderId === orderId);
        const userDetailsSet = getUserDetails(state, linkedUser?.id);
        const kycResult = linkedUser ? getKycVerificationResult(state, linkedUser.id) : undefined;
        const entry = details ?? { orderId, carrierName: "", trackingNumber: "", trackingUrl: "", qrPayload: "", contactPhone: "", contactEmail: "", notes: "", updatedAt: "" };
        const statusFromOrder = order?.status ?? partnerThirdParty?.status ?? "Active";
        const shipmentStatusLabel = statusFromOrder === "Delivered" || statusFromOrder === "Completed" ? "DELIVERED" : statusFromOrder === "In transit" ? "IN TRANSIT" : statusFromOrder === "Sample received at lab" ? "TESTING" : (statusFromOrder ?? "ACTIVE").toUpperCase().replace(/ /g, "_");
        const fallbackEmail =
          linkedUser?.email ??
          order?.contactInfo?.email ??
          entry.contactEmail ??
          partnerThirdParty?.contactEmail ??
          shipmentForOrder?.contactEmail ??
          "—";
        const fallbackCompany =
          order?.contactInfo?.companyName ??
          partnerThirdParty?.companyName ??
          linkedUser?.preHomepageDetails?.company ??
          shipmentForOrder?.carrierName ??
          shipmentForOrder?.carrier ??
          "—";
        const registrationDate = linkedUser?.preHomepageDetails?.submittedAt ?? linkedUser?.detailsVerifiedAt ?? linkedUser?.lastActive ?? "—";
        const dispatchDate = partnerThirdParty?.submittedAt ?? shipmentForOrder?.createdAt ?? order?.createdAt ?? "—";
        const expectedDelivery = partnerThirdParty?.expectedDeliveryDate ?? shipmentForOrder?.estimatedDelivery ?? activeTesting?.expectedDeliveryDate ?? "—";
        const deliveredDate = partnerThirdParty?.deliveredAt ?? shipmentForOrder?.actualDelivery ?? activeTesting?.deliveredDate ?? "—";
        const currentLocation = (() => {
          if (shipmentForOrder) {
            const norm = String(shipmentForOrder.status ?? "").toLowerCase();
            if (norm.includes("delivered")) return "Delivered";
            if (norm.includes("in-transit") || norm.includes("in transit")) return "In transit";
            if (shipmentForOrder.destination) return String(shipmentForOrder.destination);
          }
          if (partnerThirdParty?.status === "Sample received at lab") return "Lab";
          if (partnerThirdParty?.status === "Delivered") return "Delivered";
          if (partnerThirdParty?.status === "In transit") return "In transit";
          return "—";
        })();

        const handleReceiptDownload = () => {
          const lines = [
            `Order ID: ${orderId}`,
            `User: ${linkedUser?.name ?? order?.contactInfo?.name ?? "—"}`,
            `Company: ${fallbackCompany}`,
            `Email: ${fallbackEmail}`,
            `Carrier: ${entry.carrierName || partnerThirdParty?.companyName || "—"}`,
            `Tracking Number: ${entry.trackingNumber || partnerThirdParty?.trackingNumber || "—"}`,
            `Tracking URL: ${entry.trackingUrl || partnerThirdParty?.trackingUrl || "—"}`,
            `Invoice: ${activeTesting?.invoice ?? transaction?.id ?? "—"}`,
            `Paid Amount: ${entry.shippingAmount ? `${entry.shippingAmount} ${entry.shippingCurrency ?? "USD"}` : (transaction?.finalAmount ? `${transaction.finalAmount} ${transaction.currency}` : "—")}`,
            `Payment Status: ${activeTesting?.paymentStatus ?? (entry.shippingAmount ? "Paid" : transaction?.status ?? "—")}`,
            `Dispatch Date: ${dispatchDate}`,
            `Expected Delivery: ${expectedDelivery}`,
            `Delivered Date: ${deliveredDate}`,
            `Current Location: ${currentLocation}`,
            `Generated At: ${new Date().toLocaleString()}`,
          ];
          const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8;" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `logistics-receipt-${orderId}.txt`;
          a.click();
          URL.revokeObjectURL(url);
          toast.success("Receipt downloaded", { description: `Receipt file downloaded for ${orderId}.` });
        };

        const handleDeleteShipmentDocument = (label: string, value?: string) => {
          const persisted = getPersistedDocByLabel(label);
          const localKey = shipmentDocLocalKey(orderId, label);
          setShipmentDocLocalFiles((prev) => {
            const found = prev[localKey];
            if (found?.url?.startsWith("blob:")) URL.revokeObjectURL(found.url);
            const next = { ...prev };
            delete next[localKey];
            return next;
          });
          if (persisted && order) {
            const nextDocs = persistedLogisticsDocs.filter((d) => !(d.label === label && d.url === persisted.url));
            apiUpdateOrder(orderId, { logisticsDocuments: nextDocs })
              .then(() => {
                dispatch({ type: "UPDATE_ORDER", payload: { ...order, logisticsDocuments: nextDocs } as any });
                if (persisted.key) {
                  deleteUploadedFile(persisted.key, "admin").catch(() => {
                    toast.error("File delete sync failed", { description: "Document was removed from order, but cloud delete failed." });
                  });
                }
              })
              .catch(() => toast.error("Delete sync failed", { description: "Removed locally, but failed to save on server." }));
          }
          if (partnerThirdParty?.id) {
            const docs = partnerThirdParty.uploadedDocuments ?? [];
            const updatedDocs = value ? docs.filter((d) => d !== value) : docs;
            dispatch({ type: "UPDATE_PARTNER_THIRD_PARTY", payload: { ...partnerThirdParty, uploadedDocuments: updatedDocs } });
          }
          const mapped = docFieldForLabel(label);
          if (mapped && activeTesting?.id) {
            setApiActiveTests((prev) => prev.map((t) => (t.id === activeTesting.id ? ({ ...t, [mapped]: "" } as any) : t)));
          }
          toast.success("Document deleted", { description: `${label} removed.` });
        };

        const handleShipmentNewVersionUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
          const file = e.target.files?.[0];
          const target = shipmentDocUploadTargetRef.current;
          if (!file || !target) return;
          shipmentDocUploadTargetRef.current = null;
          e.target.value = "";
          const newName = file.name;
          const localKey = shipmentDocLocalKey(orderId, target.label);
          const localUrl = URL.createObjectURL(file);
          setShipmentDocLocalFiles((prev) => {
            const existing = prev[localKey];
            if (existing?.url?.startsWith("blob:")) URL.revokeObjectURL(existing.url);
            return { ...prev, [localKey]: { name: newName, url: localUrl } };
          });
          if (partnerThirdParty?.id) {
            const docs = partnerThirdParty.uploadedDocuments ?? [];
            const updatedDocs = target.currentValue ? docs.map((d) => (d === target.currentValue ? newName : d)) : [...docs, newName];
            dispatch({ type: "UPDATE_PARTNER_THIRD_PARTY", payload: { ...partnerThirdParty, uploadedDocuments: updatedDocs } });
          }
          if (order) {
            uploadFile(file, { scope: "admin", module: "admin", category: "logistics-documents", subfolder: orderId, title: target.label })
              .then((uploaded) => {
                const cleaned = persistedLogisticsDocs.filter((d) => d.label !== target.label);
                const nextDocs = [...cleaned, { label: target.label, name: newName, url: uploaded.url, key: uploaded.key, uploadedAt: new Date().toISOString() }];
                const mapped = docFieldForLabel(target.label);
                const updateTestPromise = mapped && activeTesting?.id ? updateTestingOrder(activeTesting.id, { [mapped]: uploaded.url }) : Promise.resolve();
                return Promise.all([apiUpdateOrder(orderId, { logisticsDocuments: nextDocs }), updateTestPromise]).then(() => ({ uploaded, nextDocs, mapped }));
              })
              .then(({ uploaded, nextDocs, mapped }) => {
                dispatch({ type: "UPDATE_ORDER", payload: { ...order, logisticsDocuments: nextDocs } as any });
                const localBlob = shipmentDocLocalFiles[localKey];
                if (localBlob?.url?.startsWith("blob:")) URL.revokeObjectURL(localBlob.url);
                setShipmentDocLocalFiles((prev) => ({ ...prev, [localKey]: { name: newName, url: uploaded.url } }));
                if (mapped && activeTesting?.id) {
                  setApiActiveTests((prev) => prev.map((t) => (t.id === activeTesting.id ? ({ ...t, [mapped]: uploaded.url } as any) : t)));
                }
              })
              .catch((err) => {
                toast.error("Upload sync failed", { description: err instanceof Error ? err.message : "Failed to upload file to server." });
              });
          }
          toast.success("New version uploaded", { description: `${target.label}: ${newName}` });
        };
        return (
          <div className="flex flex-col w-full min-h-0 max-h-[calc(100dvh-7rem)] rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
            <header className="border-b border-slate-200 dark:border-slate-800 px-6 py-4 shrink-0 bg-white dark:bg-slate-900 flex flex-col gap-2 relative">
              <Button variant="ghost" size="icon" className="absolute top-4 right-4 rounded-full h-9 w-9 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200" onClick={() => setSelectedLogisticsShipmentForDetail(null)} aria-label="Close">
                <X className="w-5 h-5" />
              </Button>
              <Button variant="ghost" size="sm" className="absolute top-4 left-6 rounded-xl gap-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold" onClick={() => setSelectedLogisticsShipmentForDetail(null)} aria-label="Back to list">
                <ArrowLeft className="w-4 h-4 shrink-0" />
                Back
              </Button>
              <div className="flex flex-col gap-2 pr-12 pt-10">
                <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-3 flex-wrap">
                  <span>{orderId}</span>
                  <Badge className={`border-none font-black text-[9px] uppercase tracking-tighter ${shipmentStatusLabel === "DELIVERED" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" : shipmentStatusLabel === "IN TRANSIT" ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"}`}>
                    {shipmentStatusLabel}
                  </Badge>
                  <span className="text-base font-bold text-slate-600 dark:text-slate-400">{entry.carrierName || partnerThirdParty?.companyName || "—"}</span>
                  <span className="text-sm font-medium text-slate-500 dark:text-slate-400">Tracking: {entry.trackingNumber || partnerThirdParty?.trackingNumber || "—"}</span>
                </h2>
              </div>
              <div className="flex gap-2 mt-1">
                <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setSelectedLogisticsShipmentForDetail(null)}>Close</Button>
              </div>
            </header>

            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6 bg-slate-50/50 dark:bg-slate-950 overscroll-contain">
              <div className="max-w-4xl mx-auto space-y-6 pb-28">
                {/* Card: User details */}
                <Card className="border border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900 rounded-2xl overflow-visible">
                  <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800 px-6 py-5">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                        <User className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                      </div>
                      <div>
                        <CardTitle className="text-base font-black text-slate-900 dark:text-white">User details</CardTitle>
                        <CardDescription className="text-xs text-slate-500 dark:text-slate-400">Buyer/seller linked to this shipment.</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="px-6 py-5 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Order ID</span>{orderId}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Mineral type</span>{order?.mineral ?? activeTesting?.mineralType ?? "—"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Carrier / Partner</span>{entry.carrierName ?? partnerThirdParty?.companyName ?? "—"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Order creation date</span>{order?.createdAt ?? partnerThirdParty?.submittedAt ?? "—"}</div>
                    </div>
                    {linkedUser ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm pt-3 border-t border-slate-100 dark:border-slate-800">
                        <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">User name</span>{linkedUser.name}</div>
                        <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Company name</span>{fallbackCompany}</div>
                        <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Email</span>{fallbackEmail}</div>
                        <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Phone</span>{linkedUser.phone}</div>
                        <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">KYC status</span>{kycResult ? (kycResult.score ? `Verified (${kycResult.score}%)` : "Verified") : linkedUser.status}</div>
                        <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Role (Buyer / Seller)</span>{order?.type ?? linkedUser.role}</div>
                        <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Account status</span>{linkedUser.status}</div>
                        <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Registration date</span>{registrationDate}</div>
                      </div>
                    ) : (
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                        <p className="text-sm text-slate-500 dark:text-slate-400">No registry user linked to order {orderId}. Showing available order/logistics contact details.</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                          <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Company name</span>{fallbackCompany}</div>
                          <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Email</span>{fallbackEmail}</div>
                          <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Phone</span>{order?.contactInfo?.phone ?? entry.contactPhone ?? "—"}</div>
                          <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Registration date</span>{registrationDate}</div>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Card: Transaction details */}
                <Card className="border border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900 rounded-2xl overflow-visible">
                  <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800 px-6 py-5">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                        <DollarSign className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                      </div>
                      <div>
                        <CardTitle className="text-base font-black text-slate-900 dark:text-white">Transaction details</CardTitle>
                        <CardDescription className="text-xs text-slate-500 dark:text-slate-400">Payment related to this shipment.</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="px-6 py-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Invoice number</span>{activeTesting?.invoice ?? transaction?.id ?? "—"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Testing / shipping fee</span>{activeTesting?.testingFee ? `${activeTesting.testingFee} ${activeTesting.currency ?? ""}`.trim() : entry.shippingAmount ? `${entry.shippingAmount} ${entry.shippingCurrency ?? "USD"}`.trim() : "—"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Paid amount</span>{entry.shippingAmount ? `${entry.shippingAmount} ${entry.shippingCurrency ?? "USD"}`.trim() : transaction?.finalAmount ? `${transaction.finalAmount} ${transaction.currency}` : "—"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Balance amount</span>{activeTesting?.paymentStatus === "Partial" ? "Partial balance" : activeTesting?.paymentStatus === "Unpaid" ? (activeTesting?.testingFee ?? "—") : "0"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Currency</span>{activeTesting?.currency ?? entry.shippingCurrency ?? transaction?.currency ?? "—"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Payment status</span>{activeTesting?.paymentStatus ?? (entry.shippingAmount ? "Paid" : transaction?.status ?? "—")}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Payment method</span>{transaction?.method ?? "—"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Transaction ID</span>{transaction?.id ?? "—"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Payment date</span>{transaction?.date ? `${transaction.date} ${transaction.time ?? ""}`.trim() : "—"}</div>
                    </div>
                    <Button variant="outline" size="sm" className="rounded-xl gap-1.5 mt-4" onClick={handleReceiptDownload}>
                      <Download className="w-3.5 h-3.5" /> Receipt download
                    </Button>
                    {onNavigateToTransaction && transaction && (
                      <Button variant="ghost" size="sm" className="rounded-xl gap-1.5 mt-2 ml-2" onClick={() => { onNavigateToTransaction(transaction.id); setSelectedLogisticsShipmentForDetail(null); }}>
                        Open in Transactions
                      </Button>
                    )}
                  </CardContent>
                </Card>

                {/* Card: Documents, payments & logistics (subsection) */}
                <Card className="border border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900 rounded-2xl overflow-hidden">
                  <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800 px-6 py-5">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 flex items-center justify-center">
                        <Share2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      </div>
                      <div>
                        <CardTitle className="text-base font-black text-slate-900 dark:text-white">Documents, payments & logistics</CardTitle>
                        <CardDescription className="text-xs text-slate-500 dark:text-slate-400">Upload proof documents and send payment or logistics links for this shipment. Tied to verification details.</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="px-6 py-5 space-y-4">
                    <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 space-y-2">
                      <h4 className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
                        <FileCheck className="w-3.5 h-3.5 text-emerald-500" />
                        Verification (this order)
                      </h4>
                      <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {orderId} — {((partnerThirdParty?.uploadedDocuments ?? []).length > 0 ? (partnerThirdParty?.uploadedDocuments ?? []).join(", ") : "No documents yet")} · <Badge className={`border-none font-black text-[9px] uppercase ml-1 ${(partnerThirdParty?.status === "Sample received at lab" || partnerThirdParty?.status === "Delivered") ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"}`}>{partnerThirdParty?.status ?? "Pending"}</Badge>
                      </p>
                    </div>
                    <div className="flex flex-col gap-4 sm:gap-6 md:flex-row md:flex-wrap md:gap-6">
                      <div className="flex-1 w-full min-w-[260px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 p-4 sm:p-5 space-y-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                            <Upload className="w-4 h-4 text-emerald-500" />
                          </div>
                          <h4 className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Upload document for proof</h4>
                        </div>
                        <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Certificates, invoices, or compliance proof. PDF, DOC, images.</p>
                        <input ref={proofFileInputRef} type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" multiple className="hidden" onChange={handleProofUpload} />
                        <Button variant="outline" className="w-full rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-700 h-20 flex flex-col gap-2 hover:border-emerald-300 dark:hover:border-emerald-800 hover:bg-emerald-50/50 dark:hover:bg-emerald-900/10 bg-white dark:bg-slate-800/50" onClick={() => proofFileInputRef.current?.click()}>
                          <Upload className="w-5 h-5 text-slate-400 shrink-0" />
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Choose file(s)</span>
                        </Button>
                        {proofDocNames.length > 0 && (
                          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 p-3 space-y-2 min-w-0">
                            <p className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Uploaded ({proofDocNames.length})</p>
                            <ul className="text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1.5 max-h-20 overflow-y-auto">
                              {proofDocNames.slice(-5).map((name, i) => (
                                <li key={i} className="flex items-center gap-2 break-all" title={name}>
                                  <FileText className="w-3.5 h-3.5 flex-shrink-0 text-slate-400" />
                                  {name}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                      <div className="flex-1 w-full min-w-[260px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 p-4 sm:p-5 space-y-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                            <Truck className="w-4 h-4 text-emerald-500" />
                          </div>
                          <h4 className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Send logistics link to customer</h4>
                        </div>
                        <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Stored tracking URL for this order. Send via in-app notification or email.</p>
                        {(entry.trackingUrl || partnerThirdParty?.trackingUrl) ? (
                          (() => {
                            const trackingUrl = (entry.trackingUrl || partnerThirdParty?.trackingUrl) ?? "";
                            return (
                              <>
                                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 px-3 py-2">
                                  <p className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">Stored tracking URL</p>
                                  <a href={trackingUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline break-all block">
                                    {trackingUrl}
                                  </a>
                                </div>
                                {(entry.sentVia?.length ?? 0) > 0 && (
                                  <div className="flex gap-1.5 flex-wrap">
                                    {entry.sentVia?.includes("app") && <Badge className="bg-[#dcfce7] text-[#16a34a] border-0 text-[10px] font-semibold">App</Badge>}
                                    {entry.sentVia?.includes("email") && <Badge className="bg-[#eff6ff] text-[#2563eb] border-0 text-[10px] font-semibold">Email</Badge>}
                                  </div>
                                )}
                                {order?.type === "Sell" ? (
                                  <div
                                    className="rounded-[8px] px-[14px] py-[10px] text-[13px]"
                                    style={{ background: "#fefce8", border: "1px solid #fde68a", color: "#92400e" }}
                                  >
                                    Internal only — logistics details for this sell order are not sent to the seller. The seller has already been paid.
                                  </div>
                                ) : (
                                  <div className="flex flex-col gap-2">
                                    <Button
                                      className="w-full bg-slate-900 text-white hover:bg-slate-800 rounded-xl gap-2 h-10 font-semibold text-xs"
                                      disabled={!order?.userId || sendingLogisticsChannel !== null}
                                      onClick={() => order?.userId && handleSendLogisticsToUser(orderId, order.userId, trackingUrl, "app")}
                                    >
                                      {sendingLogisticsChannel === "app" ? "Sending…" : "Send logistics link (app)"}
                                    </Button>
                                    <Button
                                      variant="outline"
                                      className="w-full rounded-xl gap-2 h-10 font-semibold text-xs border-slate-200 dark:border-slate-700"
                                      disabled={!order?.userId || sendingLogisticsChannel !== null}
                                      onClick={() => order?.userId && handleSendLogisticsToUser(orderId, order.userId, trackingUrl, "email")}
                                    >
                                      {sendingLogisticsChannel === "email" ? "Sending…" : "Send logistics link (email)"}
                                    </Button>
                                  </div>
                                )}
                              </>
                            );
                          })()
                        ) : (
                          <p className="text-xs text-slate-500 dark:text-slate-400">Add a tracking URL in the &quot;3rd Party Logistics Details&quot; section below. Then you can send it to the customer via app or email.</p>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Card: Documents uploaded */}
                <Card className="border border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900 rounded-2xl overflow-hidden">
                  <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800 px-6 py-5">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                        <FileText className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                      </div>
                      <div>
                        <CardTitle className="text-base font-black text-slate-900 dark:text-white">Documents uploaded</CardTitle>
                        <CardDescription className="text-xs text-slate-500 dark:text-slate-400">Documents submitted for this shipment. View, Download, Delete, Upload new version.</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="px-6 py-5">
                    {(() => {
                      const localDocFor = (label: string) => shipmentDocLocalFiles[shipmentDocLocalKey(orderId, label)];
                      const openLocalDoc = (label: string) => {
                        const local = localDocFor(label);
                        if (!local?.url) return false;
                        window.open(local.url, "_blank", "noopener,noreferrer");
                        return true;
                      };
                      const downloadLocalDoc = (label: string) => {
                        const local = localDocFor(label);
                        if (!local?.url) return false;
                        const a = document.createElement("a");
                        a.href = local.url;
                        a.download = local.name || `${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
                        a.rel = "noopener noreferrer";
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        return true;
                      };
                      const docList = partnerThirdParty?.uploadedDocuments ?? [];
                      const docRows = [
                        { label: "Assay Request PDF", value: activeTesting?.assayRequest ?? getPersistedDocByLabel("Assay Request PDF")?.url ?? docList.find((d) => /assay|request/i.test(d)) },
                        { label: "Sample Specification", value: getPersistedDocByLabel("Sample Specification")?.url ?? docList.find((d) => /sample|spec/i.test(d)) },
                        { label: "Commercial Invoice", value: activeTesting?.invoice ?? getPersistedDocByLabel("Commercial Invoice")?.url ?? docList.find((d) => /invoice/i.test(d)) },
                        { label: "Shipping Documents", value: getPersistedDocByLabel("Shipping Documents")?.url ?? docList.find((d) => /shipping|bill|lad/i.test(d)) },
                        { label: "Lab Report", value: activeTesting?.labReportPdf ?? getPersistedDocByLabel("Lab Report")?.url ?? docList.find((d) => /lab|report/i.test(d)) },
                        { label: "Final Certificate", value: activeTesting?.certificatePdf ?? getPersistedDocByLabel("Final Certificate")?.url ?? docList.find((d) => /certificate|cert/i.test(d)) },
                      ];
                      const allRows = docRows.some((r) => r.value) ? docRows.filter((r) => r.value) : docRows.map((r) => ({ label: r.label }));
                      return (
                        <>
                        <input
                          ref={shipmentDocUploadRef}
                          type="file"
                          accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                          className="hidden"
                          onChange={handleShipmentNewVersionUpload}
                          aria-hidden
                        />
                        <ul className="space-y-3">
                          {allRows.map((row, i) => (
                            <li key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3">
                              <div className="flex items-center gap-2">
                                <FileText className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{row.label}</span>
                                {(() => {
                                  const local = localDocFor(row.label);
                                  const persisted = getPersistedDocByLabel(row.label);
                                  const display = local?.name || persisted?.name || ("value" in row ? row.value : undefined);
                                  return display ? <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[180px]">{display}</span> : null;
                                })()}
                              </div>
                              <div className="flex items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 text-xs font-semibold rounded-lg"
                                  onClick={() => {
                                    if (!openLocalDoc(row.label)) handleViewShipmentDocument(row.label, (row as { value?: string }).value);
                                  }}
                                >
                                  View
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 text-xs font-semibold rounded-lg"
                                  onClick={() => {
                                    if (!downloadLocalDoc(row.label)) handleDownloadShipmentDocument(row.label, (row as { value?: string }).value);
                                  }}
                                >
                                  Download
                                </Button>
                                <Button variant="ghost" size="sm" className="h-8 text-xs font-semibold rounded-lg text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30" onClick={() => handleDeleteShipmentDocument(row.label, (row as { value?: string }).value)}>Delete</Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-8 text-xs font-semibold rounded-lg"
                                  onClick={() => {
                                    shipmentDocUploadTargetRef.current = { label: row.label, currentValue: (row as { value?: string }).value };
                                    shipmentDocUploadRef.current?.click();
                                  }}
                                >
                                  Upload new version
                                </Button>
                              </div>
                            </li>
                          ))}
                        </ul>
                        </>
                      );
                    })()}
                  </CardContent>
                </Card>

                {/* Card: Logistics */}
                <Card className="border border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900 rounded-2xl overflow-hidden">
                  <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800 px-6 py-5">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                        <Truck className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                      </div>
                      <div>
                        <CardTitle className="text-base font-black text-slate-900 dark:text-white">Logistics</CardTitle>
                        <CardDescription className="text-xs text-slate-500 dark:text-slate-400">Courier, tracking and shipment timeline.</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="px-6 py-5 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Order ID</span>{orderId}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Mineral type</span>{order?.mineral ?? activeTesting?.mineralType ?? "—"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Carrier / Partner</span>{entry.carrierName ?? partnerThirdParty?.companyName ?? "—"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Order creation date</span>{order?.createdAt ?? partnerThirdParty?.submittedAt ?? "—"}</div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm pt-3 border-t border-slate-100 dark:border-slate-800">
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Courier name</span>{entry.carrierName ?? activeTesting?.courierCompany ?? partnerThirdParty?.companyName ?? "—"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Tracking number</span>{entry.trackingNumber || (partnerThirdParty?.trackingNumber ?? "—")}</div>
                      <div className="sm:col-span-2"><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Tracking URL</span>{entry.trackingUrl ? <a href={entry.trackingUrl} target="_blank" rel="noopener noreferrer" className="text-emerald-600 dark:text-emerald-400 hover:underline truncate block max-w-full">{entry.trackingUrl}</a> : partnerThirdParty?.trackingUrl ?? "—"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Dispatch date</span>{dispatchDate}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Expected delivery date</span>{expectedDelivery}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Delivered date</span>{deliveredDate}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Current location</span>{currentLocation}</div>
                    </div>
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">Shipment status timeline</p>
                      <ul className="space-y-2 text-xs">
                        <li className="flex items-center gap-2 text-slate-700 dark:text-slate-300"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" /> Saved — {entry.updatedAt ?? "—"}</li>
                        <li className="flex items-center gap-2 text-slate-700 dark:text-slate-300"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" /> Submitted — {dispatchDate ?? "—"}</li>
                        <li className="flex items-center gap-2 text-slate-700 dark:text-slate-300">{statusFromOrder === "Delivered" || statusFromOrder === "Completed" ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" /> : <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />} Delivered — {deliveredDate ?? "—"}</li>
                      </ul>
                    </div>
                  </CardContent>
                </Card>

                {/* Card: Edit 3rd Party Logistics Details (form + QR) */}
                <Card className="border border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-900 rounded-2xl overflow-visible">
                  <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800 px-6 py-5">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 flex items-center justify-center">
                        <Truck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      </div>
                      <div>
                        <CardTitle className="text-base font-black text-slate-900 dark:text-white">3rd Party Logistics Details by Order / Shipment ID</CardTitle>
                        <CardDescription className="text-xs text-slate-500 dark:text-slate-400">Enter carrier and tracking details for this order. The tracking link and QR will appear in the end customer app.</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="px-6 py-5 space-y-6">
                    {(() => {
                      const initialForm = {
                        carrierName: entry.carrierName ?? "",
                        trackingNumber: entry.trackingNumber ?? "",
                        trackingUrl: entry.trackingUrl ?? "",
                        qrPayload: entry.qrPayload ?? "",
                        contactPhone: entry.contactPhone ?? "",
                        contactEmail: entry.contactEmail ?? "",
                        notes: entry.notes ?? "",
                        shippingAmount: entry.shippingAmount ?? "",
                        shippingCurrency: (entry.shippingCurrency ?? "USD") as string,
                      };
                      const form = detailLogisticsEditForm ?? initialForm;
                      const setForm = (next: Partial<typeof form>) => setDetailLogisticsEditForm((prev) => ({ ...(prev ?? initialForm), ...next }));
                      const handleSaveDetailLogistics = async () => {
                        const payload: LogisticsDetails = {
                          orderId,
                          ...form,
                          qrPayload: form.qrPayload || form.trackingUrl || "",
                          updatedAt: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
                        };
                        dispatch({ type: "SET_LOGISTICS_DETAILS", payload });
                        const ord = allOrders.find((o) => o.id === orderId);
                        if (ord?.type === "Sell" && form.trackingNumber?.trim()) {
                          try {
                            const prev = Array.isArray(ord.timeline) ? [...(ord.timeline as Record<string, unknown>[])] : [];
                            const stepKey = "Sell: Logistics in progress";
                            if (!prev.some((e) => String((e as { step?: string }).step) === stepKey)) {
                              prev.push({
                                step: stepKey,
                                status: "completed",
                                note: form.trackingNumber.trim(),
                                timestamp: new Date().toISOString(),
                                updatedBy: "Logistics",
                              });
                              await apiUpdateOrder(orderId, {
                                timeline: prev,
                                logisticsDetailsSentAt: new Date().toISOString(),
                              });
                              dispatch({
                                type: "UPDATE_ORDER",
                                payload: { ...ord, timeline: prev, logisticsDetailsSentAt: new Date().toISOString() },
                              });
                            }
                          } catch {
                            /* ignore */
                          }
                        }
                        if (ord?.type === "Sell") {
                          toast.success("Logistics details saved internally");
                        } else {
                          toast.success("3rd party details saved", { description: `Order ${orderId}. Link/QR will appear in customer app.` });
                        }
                      };
                      return (
                        <>
                          <div className="space-y-2">
                            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Order / Shipment ID</label>
                            <p className="text-sm font-mono font-bold text-slate-900 dark:text-white">{orderId}</p>
                          </div>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Carrier Name</label>
                              <Input placeholder="e.g. DHL Global" value={form.carrierName} onChange={(e) => setForm({ carrierName: e.target.value })} className="rounded-xl border-slate-200 dark:border-slate-700" />
                            </div>
                            <div className="space-y-2">
                              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Tracking Number</label>
                              <Input placeholder="e.g. DHL1234567890" value={form.trackingNumber} onChange={(e) => setForm({ trackingNumber: e.target.value })} className="rounded-xl border-slate-200 dark:border-slate-700" />
                            </div>
                          </div>
                          <div className="space-y-2">
                            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Tracking URL (shown as link in app)</label>
                            <Input placeholder="https://track.carrier.com/..." value={form.trackingUrl} onChange={(e) => setForm({ trackingUrl: e.target.value })} className="rounded-xl border-slate-200 dark:border-slate-700" />
                          </div>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Contact Phone</label>
                              <Input placeholder="+1 234 567 8900" value={form.contactPhone} onChange={(e) => setForm({ contactPhone: e.target.value })} className="rounded-xl border-slate-200 dark:border-slate-700" />
                            </div>
                            <div className="space-y-2">
                              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Contact Email</label>
                              <Input type="email" placeholder="support@carrier.com" value={form.contactEmail} onChange={(e) => setForm({ contactEmail: e.target.value })} className="rounded-xl border-slate-200 dark:border-slate-700" />
                            </div>
                          </div>
                          <div className="space-y-2">
                            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Notes</label>
                            <Input placeholder="Optional notes" value={form.notes} onChange={(e) => setForm({ notes: e.target.value })} className="rounded-xl border-slate-200 dark:border-slate-700" />
                          </div>
                          <div className="grid gap-4 sm:grid-cols-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                            <div className="space-y-2">
                              <label className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-2">
                                <DollarSign className="h-4 w-4 text-emerald-600" />
                                Shipping / logistics amount
                              </label>
                              <Input
                                placeholder="e.g. 1250.00"
                                value={form.shippingAmount}
                                onChange={(e) => setForm({ shippingAmount: e.target.value })}
                                className="rounded-xl border-slate-200 dark:border-slate-700"
                              />
                              <p className="text-xs text-muted-foreground">Used in Financial & Support for reconciliation and reporting.</p>
                            </div>
                            <div className="space-y-2">
                              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Currency</label>
                              <Select
                                value={form.shippingCurrency}
                                onValueChange={(v) => setForm({ shippingCurrency: v })}
                              >
                                <SelectTrigger className="rounded-xl border-slate-200 dark:border-slate-700"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="USD">USD</SelectItem>
                                  <SelectItem value="EUR">EUR</SelectItem>
                                  <SelectItem value="GBP">GBP</SelectItem>
                                  <SelectItem value="GHS">GHS</SelectItem>
                                  <SelectItem value="CHF">CHF</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                              <div>
                                <h4 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                                  <CreditCard className="h-4 w-4 text-emerald-600" />
                                  Transaction payment
                                </h4>
                                <p className="text-xs text-muted-foreground mt-1">
                                  QR code for the <strong>Tracking URL</strong> above. {form.shippingAmount ? (
                                    <span className="text-emerald-600 font-medium">Amount: {form.shippingAmount} {form.shippingCurrency}</span>
                                  ) : "Enter shipping amount above for Financial & Support."} Save with the button below.</p>
                              </div>
                              {onNavigateToTransactionsPage && (
                                <Button variant="outline" size="sm" className="gap-2 text-emerald-600 border-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 rounded-xl" onClick={onNavigateToTransactionsPage}>
                                  <Link2 className="h-4 w-4" />
                                  Open Transactions page
                                </Button>
                              )}
                            </div>
                            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 p-4">
                              <div className="flex flex-wrap items-start gap-6">
                                <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
                                  <QRCodeSVG value={(form.trackingUrl || "").trim() || `order:${orderId}`} size={200} className="mx-auto" />
                                  <p className="text-xs text-muted-foreground mt-2 text-center max-w-[200px]">
                                    {(form.trackingUrl || "").trim() ? "Scan for tracking link" : "QR code — enter Tracking URL above to update"}
                                  </p>
                                </div>
                                {transaction && onNavigateToTransaction && (
                                  <Button variant="outline" size="sm" className="gap-2 shrink-0 rounded-xl" onClick={() => { onNavigateToTransaction(transaction.id); setSelectedLogisticsShipmentForDetail(null); }}>
                                    <Link2 className="h-4 w-4" />
                                    View this transaction
                                  </Button>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="sticky bottom-0 z-20 w-full px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm shadow-[0_-8px_24px_-8px_rgba(15,23,42,0.12)] dark:shadow-[0_-8px_24px_-8px_rgba(0,0,0,0.4)]">
                            <Button className="partner-fetch-btn w-full sm:w-auto h-11 px-6 rounded-xl font-semibold border-0 shadow-sm" onClick={handleSaveDetailLogistics}>
                              Save 3rd Party Details
                            </Button>
                          </div>
                        </>
                      );
                    })()}
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Send transaction details modal */}
      <Dialog open={!!sendTxOrderId} onOpenChange={(open) => { if (!open) { setSendTxOrderId(null); setSendTxEmail(""); } }}>
        <DialogContent className="sm:max-w-lg rounded-3xl p-0 overflow-hidden border-none bg-white dark:bg-slate-950">
          <DialogHeader className="sr-only">
            <DialogTitle>Send transaction details</DialogTitle>
            <DialogDescription>View and send transaction details for this order to carrier or partner.</DialogDescription>
          </DialogHeader>
          <div className="p-6 space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#A855F7]/10 flex items-center justify-center">
                <Mail className="w-5 h-5 text-[#A855F7]" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">Transaction details</h3>
                <p className="text-xs text-slate-500">Order ID: {sendTxOrderId ?? "—"}</p>
              </div>
            </div>
            {transactionForOrder ? (
              <>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 p-4 space-y-3 text-sm">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                    <span className="text-slate-500">Transaction ID</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">{transactionForOrder.id}</span>
                    <span className="text-slate-500">Order</span>
                    <span className="font-medium">{transactionForOrder.orderId}</span>
                    <span className="text-slate-500">Type</span>
                    <span className="font-medium">{transactionForOrder.orderType}</span>
                    <span className="text-slate-500">Mineral</span>
                    <span className="font-medium">{transactionForOrder.mineral}</span>
                    <span className="text-slate-500">Amount</span>
                    <span className="font-medium">{transactionForOrder.finalAmount} {transactionForOrder.currency}</span>
                    <span className="text-slate-500">Fee / Net</span>
                    <span className="font-medium">{transactionForOrder.serviceFee ?? "—"} / {transactionForOrder.netAmount ?? "—"}</span>
                    <span className="text-slate-500">Method</span>
                    <span className="font-medium">{transactionForOrder.method}</span>
                    <span className="text-slate-500">Status</span>
                    <span><Badge variant="secondary" className="text-xs">{transactionForOrder.status}</Badge></span>
                    <span className="text-slate-500">Date</span>
                    <span className="font-medium">{transactionForOrder.date} {transactionForOrder.time}</span>
                  </div>
                  {orderForSendTx && (
                    <>
                      <div className="border-t border-slate-200 dark:border-slate-700 pt-2 mt-2" />
                      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                        <span className="text-slate-500">Counterparty</span>
                        <span className="font-medium">{getRegistryUserName(state.registryUsers, orderForSendTx.userId) || "—"}</span>
                      </div>
                    </>
                  )}
                  {transactionForOrder.settlementNote && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-700"><span className="font-medium">Note:</span> {transactionForOrder.settlementNote}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400">Send to email (optional)</label>
                  <Input
                    type="email"
                    placeholder="carrier@example.com"
                    value={sendTxEmail}
                    onChange={(e) => setSendTxEmail(e.target.value)}
                    className="rounded-xl border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button className="rounded-xl bg-[#A855F7] hover:bg-[#9333EA] text-white font-bold" onClick={handleSendTransactionByEmail}>
                    <Mail className="w-4 h-4 mr-2" />
                    {sendTxEmail.trim() ? "Send to email" : "Confirm send"}
                  </Button>
                  <Button variant="outline" className="rounded-xl font-bold" onClick={handleCopyTransactionDetails}>
                    Copy details
                  </Button>
                  <Button variant="ghost" className="rounded-xl" onClick={() => { setSendTxOrderId(null); setSendTxEmail(""); }}>
                    Cancel
                  </Button>
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-900/20 p-4 text-sm text-amber-800 dark:text-amber-200">
                No transaction found for order <span className="font-mono font-bold">{sendTxOrderId}</span>. Add or complete a transaction for this order first.
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Tracking modal removed with Active Shipments tab */}
    </div>
  );
}
