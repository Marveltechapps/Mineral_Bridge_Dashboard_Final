import React, { useEffect, useMemo, useState } from "react";
import { Label } from "../ui/label";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Textarea } from "../ui/textarea";
import { Badge } from "../ui/badge";
import { ArrowLeft, CheckCircle } from "lucide-react";
import { toast } from "sonner@2.0.3";
import { getRegistryUserName, useAllOrders, useDashboardStore } from "../../store/dashboardStore";
import type { LogisticsDetails } from "../../store/dashboardStore";
import { createAuditEntry as apiCreateAuditLog, createShipment, fetchShipments, updateShipment } from "../../lib/dashboardApi";

interface LogisticsEditPageProps {
  orderId: string;
  onBack: () => void;
  onSaved: (orderId: string) => void;
}

export function LogisticsEditPage({ orderId, onBack, onSaved }: LogisticsEditPageProps) {
  const { state, dispatch } = useDashboardStore();
  const allOrders = useAllOrders();
  const [loading, setLoading] = useState(false);
  const [order, setOrder] = useState<any>(null);
  const [logistics, setLogistics] = useState<LogisticsDetails | null>(null);
  const [invalidFields, setInvalidFields] = useState<Record<string, boolean>>({});
  const [prefilledOrderId, setPrefilledOrderId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    carrierName: "",
    trackingNumber: "",
    trackingUrl: "",
    contactPhone: "",
    contactEmail: "",
    includeInsurance: false,
    insuranceProvider: "",
    insurancePolicyNumber: "",
    insuredValue: "",
    estimatedAmount: "",
    currency: "USD",
    specialInstructions: "",
    deliveryAddress: "",
    estimatedDeliveryDate: "",
    collectionDate: "",
    collectedBy: "",
    collectionAddress: "",
    collectionNotes: "",
    transportCost: "",
    platformFee: "",
  });

  const pickFirst = (...values: Array<unknown>) => {
    for (const value of values) {
      if (value === null || value === undefined) continue;
      const str = String(value).trim();
      if (str) return str;
    }
    return "";
  };

  const toDateInputValue = (value: unknown) => {
    if (value === null || value === undefined) return "";
    const raw = String(value).trim();
    if (!raw) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
    return raw.length >= 10 ? raw.slice(0, 10) : raw;
  };

  useEffect(() => {
    const foundOrder = allOrders.find((o) => o.id === orderId || (o as any).orderId === orderId) ?? null;
    setOrder(foundOrder);
    const resolvedOrderId = foundOrder?.id ?? orderId;
    const foundLogistics = state.logisticsDetails[resolvedOrderId] ?? null;
    setLogistics(foundLogistics);
  }, [allOrders, orderId, state.logisticsDetails]);

  const resolvedOrderId = order?.id ?? orderId;
  const displayOrderId = String((order as any)?.orderId ?? resolvedOrderId);
  const flow = String((order as any)?.type ?? (order as any)?.flowType ?? "").toLowerCase() === "sell" ? "sell" : "buy";
  const isBuyOrder = flow === "buy";
  const orderTypeLabel = isBuyOrder ? "BUY" : "SELL";
  const orderAccentClasses = isBuyOrder ? "border-l-blue-500 bg-blue-50" : "border-l-purple-500 bg-purple-50";
  const orderBadgeClasses = isBuyOrder ? "bg-blue-100 text-blue-700" : "bg-purple-100 text-purple-700";
  const registryUser = order?.userId ? state.registryUsers.find((u) => u.id === order.userId) : null;
  const mineralIdDisplay = pickFirst(
    (order as any)?.mineral,
    (order as any)?.mineralId,
    (order as any)?.mineral?.id,
    (order as any)?.items?.[0]?.mineralId
  );
  const userNameDisplay = pickFirst(
    order?.contactInfo?.name,
    (order as any)?.buyerName,
    (order as any)?.user?.name,
    (order as any)?.buyer?.name,
    getRegistryUserName(state.registryUsers, order?.userId)
  );
  const userPhoneDisplay = pickFirst(
    order?.contactInfo?.phone,
    (order as any)?.buyerPhone,
    (order as any)?.user?.phone,
    (order as any)?.buyer?.phone,
    registryUser?.phone
  );
  const userEmailDisplay = pickFirst(
    order?.contactInfo?.email,
    (order as any)?.buyerEmail,
    (order as any)?.user?.email,
    (order as any)?.buyer?.email,
    registryUser?.email
  );
  const userFacilityDisplay = pickFirst(
    (order as any)?.facility?.name,
    (order as any)?.facility?.address,
    (order as any)?.facility,
    (order as any)?.user?.facility?.name,
    (order as any)?.user?.facility?.address,
    (order as any)?.user?.facility,
    (order as any)?.buyer?.facility?.name,
    (order as any)?.buyer?.facility?.address,
    (order as any)?.buyer?.facility,
    (order as any)?.facilityName
  );
  const nextStep = useMemo(() => {
    const status = String(order?.status ?? "").trim();
    if (isBuyOrder) {
      if (status === "Order Submitted") return "Awaiting Team Contact";
      if (status === "Awaiting Team Contact") return "Price Confirmed";
      if (status === "Price Confirmed") return "Payment Initiated";
      if (status === "Payment Initiated") return "Order Completed";
      if (status === "Order Completed") return "Completed";
      return "—";
    }
    if (status === "Submitted" || status === "Order Submitted") return "Team Contact";
    if (status === "Awaiting Team Contact" || status === "Dashboard Contacted") return "Testing";
    if (status === "Sample Test Required" || status === "Testing Scheduled" || status === "Testing Confirmed") return "Payment";
    if (status === "Price Confirmed") return "Collection & Logistics";
    if (status === "Payment Initiated" || status === "Logistics In Progress") return "Completed";
    if (status === "Completed" || status === "Order Completed") return "Completed";
    return "—";
  }, [isBuyOrder, order?.status]);

  useEffect(() => {
    if (!order || prefilledOrderId === order.id) return;
    const existingLogistics = state.logisticsDetails[order.id] ?? null;
    const logisticsRecord = existingLogistics as
      | (LogisticsDetails & {
          specialInstructions?: string;
          estimatedDeliveryDate?: string;
        })
      | null;
    const deliveryAddress =
      (order as any)?.deliveryAddress ||
      (order as any)?.shippingAddress ||
      (order as any)?.buyerAddress ||
      (order as any)?.contactInfo?.address ||
      (order as any)?.user?.address ||
      (order as any)?.buyer?.address ||
      (order as any)?.facility?.address ||
      (order as any)?.address ||
      (registryUser as any)?.address ||
      (registryUser as any)?.location ||
      (registryUser as any)?.facility?.address ||
      "";
    const collectionAddress =
      existingLogistics?.collectionLocation ||
      (order as any)?.collectionLocation ||
      (order as any)?.collectionAddress ||
      (order as any)?.facility?.address ||
      (order as any)?.user?.facility?.address ||
      (registryUser as any)?.address ||
      (registryUser as any)?.facility?.address ||
      "";
    setFormData({
      carrierName: existingLogistics?.carrierName || "",
      trackingNumber: existingLogistics?.trackingNumber || "",
      trackingUrl: existingLogistics?.trackingUrl || "",
      contactPhone: existingLogistics?.contactPhone || "",
      contactEmail: existingLogistics?.contactEmail || "",
      includeInsurance: existingLogistics?.includeInsurance || false,
      insuranceProvider: existingLogistics?.insuranceProvider || "",
      insurancePolicyNumber: existingLogistics?.insurancePolicyNumber || "",
      insuredValue: existingLogistics?.insuredValue ? String(existingLogistics.insuredValue) : "",
      estimatedAmount: existingLogistics?.shippingAmount || "",
      currency: existingLogistics?.shippingCurrency || "USD",
      specialInstructions: isBuyOrder
        ? existingLogistics?.notes
          ? existingLogistics.notes.replace(/^Insurance:\s*(Yes|No)\s*\n?/i, "")
          : ""
        : logisticsRecord?.specialInstructions ?? logisticsRecord?.notes ?? "",
      deliveryAddress,
      estimatedDeliveryDate: toDateInputValue(
        isBuyOrder
          ? existingLogistics?.estimatedDelivery ?? (order as any)?.logisticsEstimatedDelivery ?? (order as any)?.estimatedDelivery
          : logisticsRecord?.estimatedDelivery ??
              logisticsRecord?.estimatedDeliveryDate ??
              (order as any).logisticsEstimatedDelivery ??
              (order as any).estimatedDelivery ??
              "",
      ),
      collectionDate: toDateInputValue(
        existingLogistics?.collectionDate ?? (order as any)?.mineralCollectedAt,
      ),
      collectedBy:
        existingLogistics?.collectionCollectedBy ||
        (order as any)?.collectionCollectedBy ||
        (order as any)?.mineralCollectedBy ||
        "",
      collectionAddress,
      collectionNotes: existingLogistics?.collectionNotes || (order as any)?.collectionNotes || "",
      transportCost:
        existingLogistics?.transportCost ||
        ((order as any)?.transportCost != null ? String((order as any).transportCost) : ""),
      platformFee:
        existingLogistics?.platformFee ||
        ((order as any)?.platformFee != null ? String((order as any).platformFee) : ""),
    });
    setPrefilledOrderId(order.id);
  }, [order?.id]);

  const validateTrackingUrl = (value: string) => /^https?:\/\//i.test(value.trim());
  const isSaveDisabled =
    loading ||
    !formData.carrierName.trim() ||
    !formData.trackingNumber.trim() ||
    !formData.estimatedAmount.trim() ||
    Number(formData.estimatedAmount) <= 0 ||
    !formData.currency.trim() ||
    !formData.deliveryAddress.trim();

  const handleSave = async () => {
    if (isBuyOrder) {
      const allowedStatuses = [
        "Price Confirmed",
        "Payment Initiated",
        "Payment Received",
        "Logistics Confirmed",
        "Tracking Sent",
        "Order Completed",
        "Completed",
      ];
      const currentStatus = String(order?.status ?? "");
      if (!allowedStatuses.includes(currentStatus)) {
        toast.error("Logistics can only be saved from Step 3 onwards.");
        return;
      }
    }
    const nextInvalid: Record<string, boolean> = {
      carrierName: !formData.carrierName.trim(),
      trackingNumber: !formData.trackingNumber.trim(),
      trackingUrl: Boolean(formData.trackingUrl.trim()) && !validateTrackingUrl(formData.trackingUrl),
      estimatedAmount: !formData.estimatedAmount.trim() || Number(formData.estimatedAmount) <= 0 || Number.isNaN(Number(formData.estimatedAmount)),
      currency: !formData.currency.trim(),
      deliveryAddress: !formData.deliveryAddress.trim(),
    };
    setInvalidFields(nextInvalid);
    if (Object.values(nextInvalid).some(Boolean)) {
      toast.error("Please fill all required fields");
      return;
    }
    if (formData.trackingUrl && formData.trackingUrl.trim() !== "") {
      try {
        const parsed = new URL(formData.trackingUrl);
        if (parsed.protocol !== "https:") {
          throw new Error("invalid protocol");
        }
      } catch {
        toast.error("Invalid tracking URL. Must start with https://");
        return;
      }
    }
    if (formData.includeInsurance) {
      if (!formData.insuranceProvider.trim()) {
        toast.error("Enter insurance provider name.");
        return;
      }
      if (!formData.insuredValue.trim() || Number(formData.insuredValue) <= 0 || Number.isNaN(Number(formData.insuredValue))) {
        toast.error("Enter insured value for insurance.");
        return;
      }
    }
    if (!isBuyOrder && formData.transportCost.trim()) {
      const transportCost = Number(formData.transportCost);
      if (Number.isNaN(transportCost) || transportCost < 0) {
        toast.error("Enter a valid transport cost.");
        return;
      }
    }
    if (!isBuyOrder && formData.platformFee.trim()) {
      const platformFee = Number(formData.platformFee);
      if (Number.isNaN(platformFee) || platformFee < 0) {
        toast.error("Enter a valid platform fee.");
        return;
      }
    }

    setLoading(true);
    try {
      const notes = `${formData.specialInstructions.trim()}`;
      const body: Record<string, unknown> = {
        orderId: resolvedOrderId,
        carrier: formData.carrierName || undefined,
        carrierName: formData.carrierName || undefined,
        trackingNumber: formData.trackingNumber.trim(),
        trackingUrl: formData.trackingUrl.trim() || undefined,
        contactPhone: formData.contactPhone || "",
        contactEmail: formData.contactEmail || "",
        includeInsurance: formData.includeInsurance || false,
        insuranceProvider: formData.insuranceProvider || "",
        insurancePolicyNumber: formData.insurancePolicyNumber || "",
        insuredValue: formData.insuredValue ? Number(formData.insuredValue) : null,
        shippingAmount: formData.estimatedAmount || undefined,
        shippingCurrency: formData.currency,
        notes,
      };
      if (!isBuyOrder) {
        body.estimatedDelivery = formData.estimatedDeliveryDate || undefined;
        body.collectionDate = formData.collectionDate || undefined;
        body.collectionCollectedBy = formData.collectedBy.trim() || undefined;
        body.collectionLocation = formData.collectionAddress.trim() || undefined;
        body.collectionNotes = formData.collectionNotes.trim() || undefined;
        body.transportCost = formData.transportCost.trim() ? Number(formData.transportCost) : undefined;
        body.platformFee = formData.platformFee.trim() ? Number(formData.platformFee) : undefined;
      }

      const existingShipments = await fetchShipments({ orderId: resolvedOrderId });
      const existingShipment = existingShipments[0];
      let shipmentId: string | undefined = logistics?.shipmentId;
      if (existingShipment?.id) {
        await updateShipment(existingShipment.id, body);
        shipmentId = existingShipment.id;
      } else {
        const created = await createShipment(body);
        shipmentId = (created as { id?: string }).id;
      }

      const payload: LogisticsDetails = {
        orderId: resolvedOrderId,
        carrierName: formData.carrierName,
        trackingNumber: formData.trackingNumber.trim(),
        trackingUrl: formData.trackingUrl.trim(),
        qrPayload: formData.trackingUrl.trim() || formData.trackingNumber.trim(),
        contactPhone: formData.contactPhone || "",
        contactEmail: formData.contactEmail || "",
        includeInsurance: formData.includeInsurance || false,
        insuranceProvider: formData.insuranceProvider || "",
        insurancePolicyNumber: formData.insurancePolicyNumber || "",
        insuredValue: formData.insuredValue ? Number(formData.insuredValue) : undefined,
        notes,
        shippingAmount: formData.estimatedAmount,
        shippingCurrency: formData.currency,
        ...(!isBuyOrder
          ? {
              estimatedDelivery: formData.estimatedDeliveryDate || undefined,
              collectionDate: formData.collectionDate || undefined,
              collectionCollectedBy: formData.collectedBy.trim() || undefined,
              collectionLocation: formData.collectionAddress.trim() || undefined,
              collectionNotes: formData.collectionNotes.trim() || undefined,
              transportCost: formData.transportCost.trim() || undefined,
              platformFee: formData.platformFee.trim() || undefined,
            }
          : {}),
        updatedAt: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
        shipmentId,
        sentVia: logistics?.sentVia,
      };

      dispatch({ type: "SET_LOGISTICS_DETAILS", payload });
      const currentAdminId = state.currentRegistryUserId ?? "admin";
      await apiCreateAuditLog({
        action: "LOGISTICS_SAVED",
        type: "order",
        details: `orderId=${resolvedOrderId}; performedBy=${currentAdminId}; mode=${existingShipment?.id ? "updated" : "created"}`,
      });
      toast.success(isBuyOrder ? "Logistics saved! Transport cost updated in Price Confirmed." : "Logistics saved! Shipment details updated.");
      onSaved(resolvedOrderId);
    } catch (error) {
      toast.error("Failed to save logistics. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="space-y-3 border-b border-slate-200 pb-4">
          <div className="flex items-center justify-between gap-3">
            <button type="button" onClick={onBack} className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900">
              <ArrowLeft className="w-4 h-4" />
              Back to Logistics
            </button>
            <span className="text-sm font-semibold text-slate-700">Logistics Edit</span>
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Logistics Edit</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">Update transport requirements for this order.</p>
          </div>
        </div>

        <div className="rounded-lg border-l-4 border-l-blue-500 bg-gray-50 p-4 space-y-2">
          <p className="text-sm font-semibold text-slate-900">Order Info</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500">Order ID</p>
              <p className="font-semibold text-slate-700">{displayOrderId}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500">Mineral ID</p>
              <p className="font-semibold text-slate-700">{mineralIdDisplay || "—"}</p>
            </div>
          </div>
          <p className="text-xs text-slate-500">Read-only identifier from selected order</p>
        </div>

        <div className={`rounded-lg border-l-4 p-4 space-y-2 ${orderAccentClasses}`}>
          <p className="text-sm font-semibold text-slate-900">Order Summary</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
            <div>
              <span className="text-slate-500">Order Type</span>
              <p className="mt-1">
                <Badge className={`${orderBadgeClasses} border-0`}>{orderTypeLabel}</Badge>
              </p>
            </div>
            <div><span className="text-slate-500">Current Status</span><p className="font-semibold text-slate-900">{order?.status ?? "—"}</p></div>
            <div><span className="text-slate-500">Next Step</span><p className="font-semibold text-slate-900">{nextStep}</p></div>
          </div>
        </div>

        <div className="rounded-lg bg-gray-50 p-4 space-y-2">
          <p className="text-sm font-semibold text-slate-900">User Details</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
            <div><span className="text-slate-500">Name</span><p className="font-semibold">{userNameDisplay || "—"}</p></div>
            <div><span className="text-slate-500">Phone</span><p className="font-semibold">{userPhoneDisplay || "—"}</p></div>
            <div><span className="text-slate-500">Email</span><p className="font-semibold">{userEmailDisplay || "—"}</p></div>
            <div><span className="text-slate-500">Facility</span><p className="font-semibold">{userFacilityDisplay || "—"}</p></div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
          <p className="text-sm font-semibold text-slate-900">Delivery Address</p>
          <div className="flex flex-col gap-1">
            <Label>Delivery Address</Label>
            <Textarea
              className="w-full border border-gray-300 rounded px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
              value={formData.deliveryAddress}
              onChange={(e) => setFormData((prev) => ({ ...prev, deliveryAddress: e.target.value }))}
              placeholder="Recipient address for mineral delivery"
              rows={3}
            />
          </div>
          <p className="text-xs text-slate-500">Recipient address for mineral delivery</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Transport Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1">
              <Label>Carrier Name</Label>
              <Input
                className="w-full border border-gray-300 rounded px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                value={formData.carrierName}
                onChange={(e) => setFormData((prev) => ({ ...prev, carrierName: e.target.value }))}
                placeholder="e.g. DHL, FedEx, UPS"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label>Tracking Number</Label>
              <Input
                className="w-full border border-gray-300 rounded px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                value={formData.trackingNumber}
                onChange={(e) => setFormData((prev) => ({ ...prev, trackingNumber: e.target.value }))}
                placeholder="Required"
              />
            </div>
            <div className="md:col-span-2 flex flex-col gap-1">
              <Label>Tracking URL</Label>
              <Input
                className="w-full border border-gray-300 rounded px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                value={formData.trackingUrl}
                onChange={(e) => setFormData((prev) => ({ ...prev, trackingUrl: e.target.value }))}
                placeholder="https://tracking.dhl.com/..."
                type="url"
              />
              <p className="text-xs text-slate-500 mt-1">Link to track on carrier&apos;s dashboard (sent to user)</p>
            </div>
            <div className="md:col-span-2">
              <div className="grid grid-cols-2 gap-4 mt-4">
                <div className="flex flex-col gap-1">
                  <Label>Contact Phone</Label>
                  <Input
                    type="tel"
                    value={formData.contactPhone || ""}
                    onChange={(e) => setFormData((prev) => ({ ...prev, contactPhone: e.target.value }))}
                    placeholder="+1 234 567 8900"
                    className="w-full border border-gray-300 rounded px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label>Contact Email</Label>
                  <Input
                    type="email"
                    value={formData.contactEmail || ""}
                    onChange={(e) => setFormData((prev) => ({ ...prev, contactEmail: e.target.value }))}
                    placeholder="support@carrier.com"
                    className="w-full border border-gray-300 rounded px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  />
                </div>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <Label>Estimated Amount</Label>
              <Input
                className="w-full border border-gray-300 rounded px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                type="number"
                value={formData.estimatedAmount}
                onChange={(e) => setFormData((prev) => ({ ...prev, estimatedAmount: e.target.value }))}
                placeholder="e.g. 1200"
              />
              <p className="text-xs text-slate-500 mt-1">Cost charged by carrier</p>
            </div>
            <div className="flex flex-col gap-1">
              <Label>Currency</Label>
              <Select value={formData.currency} onValueChange={(value) => setFormData((prev) => ({ ...prev, currency: value }))}>
                <SelectTrigger>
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
            <div className="md:col-span-2">
              <div className="mt-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.includeInsurance || false}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        includeInsurance: e.target.checked,
                        insuranceProvider: e.target.checked ? prev.insuranceProvider : "",
                        insurancePolicyNumber: e.target.checked ? prev.insurancePolicyNumber : "",
                        insuredValue: e.target.checked ? prev.insuredValue : "",
                      }))
                    }
                    className="w-4 h-4"
                  />
                  <span className="text-sm text-gray-700 font-medium">
                    Include insurance for this shipment
                  </span>
                </label>
                <p className="text-xs text-gray-400 mt-1 ml-6">
                  Handled by 3rd party carrier — record details for claim reference only
                </p>
              </div>
              {formData.includeInsurance && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3 p-4 bg-blue-50 rounded-lg border border-blue-100">
                  <div className="flex flex-col gap-1">
                    <label className="text-sm text-gray-600">Insurance Provider</label>
                    <input
                      type="text"
                      value={formData.insuranceProvider || ""}
                      onChange={(e) => setFormData((prev) => ({ ...prev, insuranceProvider: e.target.value }))}
                      placeholder="e.g. DHL, FedEx, Maersk"
                      className="w-full border border-gray-300 rounded px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-sm text-gray-600">Policy Number</label>
                    <input
                      type="text"
                      value={formData.insurancePolicyNumber || ""}
                      onChange={(e) => setFormData((prev) => ({ ...prev, insurancePolicyNumber: e.target.value }))}
                      placeholder="Carrier policy/ref number"
                      className="w-full border border-gray-300 rounded px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-sm text-gray-600">Insured Value ($)</label>
                    <input
                      type="number"
                      value={formData.insuredValue || ""}
                      onChange={(e) => setFormData((prev) => ({ ...prev, insuredValue: e.target.value }))}
                      placeholder="Declared mineral value"
                      className="w-full border border-gray-300 rounded px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="md:col-span-2 flex flex-col gap-1">
              <Label>Special Instructions</Label>
              <Textarea
                className="w-full border border-gray-300 rounded px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                value={formData.specialInstructions}
                onChange={(e) => setFormData((prev) => ({ ...prev, specialInstructions: e.target.value }))}
                placeholder="e.g. Fragile, handle with care, signature required"
                rows={3}
              />
            </div>
            {!isBuyOrder && (
              <>
                <div className="md:col-span-2 border-t border-slate-100 pt-4">
                  <p className="text-sm font-semibold text-slate-900">Sell Order Collection Details</p>
                </div>
                <div className="flex flex-col gap-1">
                  <Label>Estimated Delivery Date</Label>
                  <Input
                    className="w-full border border-gray-300 rounded px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    type="date"
                    value={formData.estimatedDeliveryDate}
                    onChange={(e) => setFormData((prev) => ({ ...prev, estimatedDeliveryDate: e.target.value }))}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label>Collection Date</Label>
                  <Input
                    className="w-full border border-gray-300 rounded px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    type="date"
                    value={formData.collectionDate}
                    onChange={(e) => setFormData((prev) => ({ ...prev, collectionDate: e.target.value }))}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label>Collected By</Label>
                  <Input
                    className="w-full border border-gray-300 rounded px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    value={formData.collectedBy}
                    onChange={(e) => setFormData((prev) => ({ ...prev, collectedBy: e.target.value }))}
                    placeholder="Testing company or collection contact"
                  />
                </div>
                <div className="md:col-span-2 flex flex-col gap-1">
                  <Label>Collection Address</Label>
                  <Input
                    className="w-full border border-gray-300 rounded px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    value={formData.collectionAddress}
                    onChange={(e) => setFormData((prev) => ({ ...prev, collectionAddress: e.target.value }))}
                    placeholder="Collection address"
                  />
                  <p className="text-xs text-slate-500 mt-1">Pre-filled from the order facility address when available</p>
                </div>
                <div className="md:col-span-2 flex flex-col gap-1">
                  <Label>Collection Notes</Label>
                  <Textarea
                    className="w-full border border-gray-300 rounded px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    value={formData.collectionNotes}
                    onChange={(e) => setFormData((prev) => ({ ...prev, collectionNotes: e.target.value }))}
                    placeholder="Notes about pickup, handover, or collection conditions"
                    rows={3}
                  />
                </div>
                <div className="md:col-span-2">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1">
                      <Label>Transport Cost</Label>
                      <Input
                        className="w-full border border-gray-300 rounded px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                        type="number"
                        value={formData.transportCost}
                        onChange={(e) => setFormData((prev) => ({ ...prev, transportCost: e.target.value }))}
                        placeholder="e.g. 250"
                      />
                      <p className="text-xs text-slate-500 mt-1">Transport from collection point to Mineral Bridge facility</p>
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label>Currency</Label>
                      <Select value={formData.currency} onValueChange={(value) => setFormData((prev) => ({ ...prev, currency: value }))}>
                        <SelectTrigger>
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
                      <p className="text-xs text-slate-500 mt-1">Uses the same logistics currency as the estimated amount</p>
                    </div>
                  </div>
                </div>
                <div className="md:col-span-2">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1">
                      <Label>Platform Fee</Label>
                      <Input
                        className="w-full border border-gray-300 rounded px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                        type="number"
                        value={formData.platformFee}
                        onChange={(e) => setFormData((prev) => ({ ...prev, platformFee: e.target.value }))}
                        placeholder="e.g. 50"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label>Currency</Label>
                      <Input
                        className="w-full border border-gray-300 rounded px-3 py-2 bg-slate-50 text-slate-500"
                        value="USD"
                        readOnly
                      />
                      <p className="text-xs text-slate-500 mt-1">Platform fee is recorded in USD</p>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="flex gap-3 justify-end mt-6">
            <Button onClick={handleSave} disabled={isSaveDisabled} className="bg-emerald-600 hover:bg-emerald-700 text-white">
              {loading ? (
                <span className="inline-flex items-center gap-2"><CheckCircle className="w-4 h-4 animate-pulse" /> Saving...</span>
              ) : (
                isBuyOrder ? "Save & Update Price" : "Save Logistics"
              )}
            </Button>
            <Button type="button" variant="outline" onClick={onBack} className="text-slate-700">
              Cancel
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
