import { useMemo, type ReactNode } from "react";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { getRegistryUserName, useDashboardStore, type Order } from "../../store/dashboardStore";

export interface SellFinancialDetailProps {
  order: Order;
  onBack?: () => void;
  onNavigateToSellOrder?: (orderId: string) => void;
  onNavigateToPartnersThirdParty?: (orderId: string) => void;
}

function safeFormatDate(value: unknown): string {
  if (!value) return "—";
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime())
    ? "—"
    : parsed.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

function parseEtaFromNotes(notes: string): string {
  if (!notes.trim()) return "";
  const lines = notes.split("\n");
  const etaLine = lines.find((line) => line.trim().toLowerCase().startsWith("estimated delivery:"));
  return etaLine ? etaLine.replace(/^[^:]*:\s*/i, "").trim() : "";
}

function toNum(value: unknown): number | null {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function readCurrency(value: unknown): string {
  const raw = String(value ?? "").trim().toUpperCase();
  return /^[A-Z]{3}$/.test(raw) ? raw : "USD";
}

function readValue(value: unknown): string {
  if (value == null) return "—";
  const raw = String(value).trim();
  return raw ? raw : "—";
}

function AmountRow({
  label,
  value,
  currency,
  highlight,
}: {
  label: string;
  value: number | null;
  currency: string;
  highlight?: boolean;
}) {
  return (
    <div className={`flex justify-between py-1.5 text-sm ${highlight ? "font-semibold text-emerald-700 dark:text-emerald-400" : ""}`}>
      <span className="text-muted-foreground">{label}</span>
      <span>{value != null ? `${value} ${currency}` : "—"}</span>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium text-slate-900 dark:text-slate-100">{value}</span>
    </div>
  );
}

function statusBadgeClass(status: string) {
  if (status === "Cancelled") return "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300";
  if (status === "Order Completed" || status === "Completed") {
    return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300";
  }
  if (status === "Payment Initiated" || status === "Logistics In Progress") {
    return "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300";
  }
  return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
}

function logisticsStatusBadgeClass(status: "Pending" | "In Transit" | "Delivered") {
  if (status === "Delivered") return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300";
  if (status === "In Transit") return "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300";
  return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
}

export function SellFinancialDetail({
  order,
  onBack,
  onNavigateToSellOrder,
  onNavigateToPartnersThirdParty,
}: SellFinancialDetailProps) {
  const { state } = useDashboardStore();
  const fromStore =
    (state.sellOrders?.find(
      (entry) => entry.id === order.id || (entry as any).orderId === order.id
    ) as any) ?? null;
  const liveOrder = { ...order, ...(fromStore ?? {}) } as any;
  const liveOrderAny = liveOrder as any;
  const registryUser = useMemo(
    () => state.registryUsers.find((entry) => entry.id === order.userId),
    [state.registryUsers, order.userId]
  );
  const testingDetail = useMemo(() => {
    const fromStore =
      state.testingDetails?.[order.id] ??
      (liveOrderAny.orderId ? state.testingDetails?.[liveOrderAny.orderId] : undefined) ??
      Object.values(state.testingDetails ?? {}).find(
        (entry: any) => entry.orderId === order.id || entry.orderId === liveOrderAny.orderId
      );
    if (fromStore) return fromStore;
    const embedded =
      liveOrderAny.testingDetails ?? liveOrderAny.testing ?? liveOrderAny.thirdPartyTesting;
    if (embedded) return embedded;
    const matched = state.sellOrders?.find(
      (entry) =>
        entry.id === order.id ||
        (entry as any).orderId === order.id ||
        (entry as any).orderId === liveOrderAny.orderId
    ) as any;
    return matched?.testingDetails ?? null;
  }, [
    state.testingDetails,
    state.sellOrders,
    order,
    order.id,
    liveOrderAny.orderId,
    liveOrderAny.testing,
    liveOrderAny.testingDetails,
    liveOrderAny.thirdPartyTesting,
  ]);
  const relatedTransaction = useMemo(() => {
    const keys = new Set([
      String(order.id),
      String(liveOrderAny._id ?? ""),
      String(liveOrderAny.orderId ?? ""),
    ]);
    return (
      state.transactions
        .filter((entry) => entry.orderType === "Sell" && keys.has(String(entry.orderId ?? "")))
        .sort((a, b) => {
          const left = Date.parse(String(a.createdAt ?? a.date ?? ""));
          const right = Date.parse(String(b.createdAt ?? b.date ?? ""));
          if (Number.isNaN(left) && Number.isNaN(right)) return 0;
          if (Number.isNaN(left)) return 1;
          if (Number.isNaN(right)) return -1;
          return right - left;
        })[0] ?? null
    );
  }, [state.transactions, order.id, liveOrderAny._id, liveOrderAny.orderId]);
  const logistics = useMemo(() => {
    return (
      state.logisticsDetails[order.id] ??
      state.logisticsDetails[String(liveOrderAny._id ?? "")] ??
      (liveOrderAny.orderId ? state.logisticsDetails[String(liveOrderAny.orderId)] : undefined)
    );
  }, [state.logisticsDetails, order.id, liveOrderAny._id, liveOrderAny.orderId]);

  const sellerName = liveOrderAny.sellerName ?? getRegistryUserName(state.registryUsers, order.userId);
  const sellerEmail = order.contactInfo?.email ?? registryUser?.email ?? "—";
  const sellerPhone = order.contactInfo?.phone ?? registryUser?.phone ?? "—";
  const orderLocation =
    liveOrderAny.collectionLocation ??
    liveOrderAny.location ??
    order.facility?.address ??
    (registryUser as { address?: string } | undefined)?.address ??
    "—";

  const isCancelled = order.status === "Cancelled";
  const currency = readCurrency(liveOrder.currency);
  const payment = isCancelled
    ? null
    : toNum(liveOrderAny.lcAmount ?? liveOrderAny.paymentAmount ?? liveOrderAny.transferAmount);
  const testingFeeRaw =
    (testingDetail as any)?.testingAmount ??
    liveOrder.testingFee ??
    null;
  const testingFee = isCancelled ? null : toNum(testingFeeRaw);
  const transport = isCancelled ? null : toNum(liveOrder.transportCost ?? null);
  const insurance = isCancelled ? null : toNum(liveOrder.insuranceAmount ?? null);
  const platform = isCancelled ? null : toNum(liveOrder.platformFee ?? null);
  const amounts = [payment, testingFee, transport, insurance, platform];
  const total = amounts.reduce((sum, value) => sum + (value ?? 0), 0);
  const hasTotal = amounts.filter((value) => value !== null).length >= 2;

  const testingAny = testingDetail as any;
  const testingCompany =
    testingAny?.testingCompany ??
    testingAny?.labName ??
    testingAny?.company ??
    testingAny?.internal?.company ??
    "—";
  const testingAgent =
    testingAny?.agentName ??
    testingAny?.agent ??
    testingAny?.contactPerson ??
    testingAny?.internal?.agent ??
    "—";
  const testingVisitDate =
    testingAny?.visitDateTime ??
    testingAny?.visitDate ??
    testingAny?.internal?.visitDate ??
    "—";
  const testingType =
    testingAny?.testType ??
    testingAny?.internal?.testType ??
    "—";
  const testingResultStatus =
    testingAny?.testResultStatus ??
    testingAny?.resultStatus ??
    "Pending";
  const certificationStatus =
    testingAny?.certificationStatus ??
    (testingResultStatus === "Fail" ? "Pending" : "Issued");

  const collectionDate = order.mineralCollectedAt ?? null;
  const collectedBy =
    liveOrderAny.mineralCollectedBy ??
    liveOrderAny.collectionCollectedBy ??
    testingCompany;
  const collectionAddress =
    liveOrderAny.collectionLocation ??
    liveOrderAny.collectionAddress ??
    liveOrderAny.location ??
    "—";
  const trackingUrl = liveOrderAny.logisticsTrackingUrl ?? liveOrderAny.trackingUrl ?? null;
  const logisticsStatus: "Pending" | "In Transit" | "Delivered" =
    liveOrderAny.logisticsDeliveredAt
      ? "Delivered"
      : liveOrderAny.logisticsCarrier ||
          liveOrderAny.carrierName ||
          liveOrderAny.logisticsCarrierName ||
          logistics?.carrierName ||
          logistics?.trackingNumber
        ? "In Transit"
        : "Pending";
  const logisticsCarrier =
    liveOrderAny.logisticsCarrier ??
    liveOrderAny.carrierName ??
    liveOrderAny.logisticsCarrierName ??
    "—";
  const logisticsTrackingNumber =
    liveOrderAny.logisticsTracking ??
    liveOrderAny.trackingNumber ??
    liveOrderAny.logisticsTrackingNumber ??
    "—";
  const estimatedDelivery =
    liveOrderAny.logisticsEstimatedDelivery ??
    liveOrderAny.estimatedDelivery ??
    parseEtaFromNotes(logistics?.notes ?? "") ??
    null;

  const paymentType = liveOrderAny.paymentType ?? liveOrderAny.lcType ?? "—";
  const paymentDetailsStatus = relatedTransaction?.status ?? order.status ?? "Pending";
  const settlementStatus = order.mineralCollected ? "Released" : payment ? "Payment Initiated" : "Pending";
  const totalDueRaw =
    liveOrderAny.aiEstimatedAmount ??
    liveOrderAny.orderSummary?.total ??
    liveOrderAny.paymentAmount ??
    liveOrderAny.lcAmount ??
    liveOrderAny.transferAmount ??
    null;

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-3xl mx-auto px-6 py-8">
        <div className="space-y-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-2">
              <h1 className="text-3xl font-bold text-slate-900 dark:text-white">
                {order.orderId ?? order.id} — Financial Record
              </h1>
              <p className="text-sm text-muted-foreground">
                {sellerName} · {order.mineral || "—"} · {`${order.qty || "—"} ${order.unit || ""}`.trim()}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Badge className={statusBadgeClass(order.status)}>{order.status || "Pending"}</Badge>
                <span className="text-sm text-muted-foreground">
                  {safeFormatDate(order.completedAt ?? order.paymentIssuedAt ?? order.createdAt)}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onNavigateToSellOrder?.(order.id)}
              >
                View Full Order →
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => onBack?.()}
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Financial & Reporting
              </Button>
            </div>
          </div>

          {isCancelled && (
            <div className="rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:border-red-900 dark:text-red-300">
              Order cancelled — all financial amounts voided
            </div>
          )}
          {(order.status === "Order Completed" || order.status === "Completed") && (
            <div className="rounded-md bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-700 dark:bg-emerald-950/30 dark:border-emerald-900 dark:text-emerald-300">
              Order Completed
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card className="border-slate-200 dark:border-slate-700">
              <CardHeader>
                <CardTitle className="text-base">Financial Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <AmountRow
                  label={`Payment (${readValue(liveOrderAny.paymentType ?? liveOrderAny.lcType ?? "LC/Bank Transfer")})`}
                  value={payment}
                  currency={currency}
                />
                <AmountRow label="Testing fee" value={testingFee} currency={currency} />
                <AmountRow label="Transport cost" value={transport} currency={currency} />
                <AmountRow label="Insurance" value={insurance} currency={currency} />
                <AmountRow label="Platform fee" value={platform} currency={currency} />
                {hasTotal && (
                  <div className="border-t border-slate-200 dark:border-slate-700 pt-2">
                    <AmountRow label="Total costs" value={total} currency={currency} />
                  </div>
                )}
                <div className="border-t border-slate-200 dark:border-slate-700 pt-2">
                  <AmountRow label="Settlement to seller" value={payment} currency={currency} highlight />
                </div>
                {!payment && !isCancelled && (
                  <p className="text-xs text-amber-600">Payment not yet initiated</p>
                )}
                {!isCancelled && order.mineralCollected && (
                  <div className="flex items-center gap-2 text-emerald-600 text-sm">
                    <span>✓ Payment released on {safeFormatDate(liveOrderAny.paymentReleasedAt ?? order.mineralCollectedAt)}</span>
                  </div>
                )}
              </CardContent>
            </Card>

        <Card className="border-slate-200 dark:border-slate-700">
          <CardHeader>
            <CardTitle className="text-base">Payment Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <InfoRow label="Payment type" value={readValue(paymentType)} />
            {paymentType === "LC" ? (
              <>
                <InfoRow label="LC Number" value={readValue(liveOrderAny.lcNumber)} />
                <InfoRow label="Issuing Bank" value={readValue(liveOrderAny.issuingBank)} />
                <InfoRow label="LC Amount" value={payment != null ? `${payment} ${currency}` : "—"} />
                <InfoRow label="LC Expiry" value={safeFormatDate(liveOrderAny.lcExpiry)} />
                <InfoRow
                  label="Reference"
                  value={readValue(liveOrderAny.transferRef ?? relatedTransaction?.paymentDetails?.reference)}
                />
                <InfoRow label="Issued date" value={safeFormatDate(liveOrderAny.paymentIssuedAt ?? relatedTransaction?.date)} />
              </>
            ) : (
              <>
                <InfoRow
                  label="Bank name"
                  value={readValue(
                    liveOrderAny.transferBankName ?? liveOrderAny.bankName ?? relatedTransaction?.paymentDetails?.bankName
                  )}
                />
                <InfoRow
                  label="Account"
                  value={readValue(liveOrderAny.transferAccountNumber ?? relatedTransaction?.paymentDetails?.maskedAccount)}
                />
                <InfoRow label="SWIFT" value={readValue(liveOrderAny.swift ?? relatedTransaction?.paymentDetails?.swiftBic)} />
                <InfoRow label="Transfer amount" value={payment != null ? `${payment} ${currency}` : "—"} />
                <InfoRow
                  label="Transfer date"
                  value={safeFormatDate(liveOrderAny.transferDate ?? liveOrderAny.paymentIssuedAt ?? relatedTransaction?.date)}
                />
              </>
            )}
            <InfoRow label="Status" value={readValue(paymentDetailsStatus)} />
            <div className="pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => onNavigateToSellOrder?.(order.id)}
              >
                View Payment tab →
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 dark:border-slate-700">
          <CardHeader>
            <CardTitle className="text-base">Testing Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {testingResultStatus === "Fail" && (
              <div className="rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:border-red-900 dark:text-red-300">
                ⚠ Testing result: Failed — collection blocked
              </div>
            )}
            <InfoRow label="Testing company" value={readValue(testingCompany)} />
            <InfoRow label="Agent" value={readValue(testingAgent)} />
            <InfoRow label="Visit date" value={safeFormatDate(testingVisitDate)} />
            <InfoRow label="Test type" value={readValue(testingType)} />
            <InfoRow label="Testing fee" value={testingFee != null ? `${testingFee} ${currency}` : "—"} />
            <InfoRow label="Result status" value={readValue(testingResultStatus)} />
            <InfoRow label="Certification" value={readValue(certificationStatus)} />
            <div className="pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => onNavigateToPartnersThirdParty?.(order.id)}
              >
                Open Testing Page →
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 dark:border-slate-700">
          <CardHeader>
            <CardTitle className="text-base">Collection & Logistics</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <InfoRow label="Collection date" value={safeFormatDate(collectionDate)} />
            <InfoRow label="Collected by" value={readValue(collectedBy)} />
            <InfoRow label="Collection address" value={readValue(collectionAddress)} />
            <div className="border-t border-slate-200 dark:border-slate-700 my-2" />
            <InfoRow label="Carrier" value={readValue(logisticsCarrier)} />
            <InfoRow label="Tracking number" value={readValue(logisticsTrackingNumber)} />
            <InfoRow
              label="Tracking URL"
              value={
                String(trackingUrl).startsWith("http") ? (
                  <a
                    href={String(trackingUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-blue-600 underline"
                  >
                    {String(trackingUrl)}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  "—"
                )
              }
            />
            <InfoRow label="Estimated delivery" value={safeFormatDate(estimatedDelivery)} />
            <InfoRow label="Transport cost" value={transport != null ? `${transport} ${currency}` : "—"} />
            <InfoRow label="Insurance" value={insurance != null ? `${insurance} ${currency}` : "—"} />
            <div className="pt-2">
              <Badge className={logisticsStatusBadgeClass(logisticsStatus)}>{logisticsStatus}</Badge>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 dark:border-slate-700">
          <CardHeader>
            <CardTitle className="text-base">Transaction Record</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <InfoRow label="Transaction ID" value={readValue(relatedTransaction?.id)} />
            <InfoRow label="Type" value="Sell" />
            <InfoRow label="Status" value={readValue(relatedTransaction?.status ?? paymentDetailsStatus)} />
            <InfoRow label="Initiated" value={safeFormatDate(relatedTransaction?.date ?? liveOrderAny.paymentIssuedAt)} />
            <div className="border-t border-slate-200 dark:border-slate-700 my-2" />
            <InfoRow label="Settlement status" value={settlementStatus} />
            <InfoRow label="Released on" value={safeFormatDate(liveOrderAny.paymentReleasedAt ?? order.mineralCollectedAt)} />
          </CardContent>
        </Card>

        <Card className="border-slate-200 dark:border-slate-700">
          <CardHeader>
            <CardTitle className="text-base">Order Overview</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <InfoRow label="Order ID" value={readValue(order.orderId ?? order.id)} />
            <InfoRow label="Seller" value={readValue(sellerName)} />
            <InfoRow label="Email" value={readValue(sellerEmail)} />
            <InfoRow label="Phone" value={readValue(sellerPhone)} />
            <InfoRow label="Mineral" value={readValue(order.mineral)} />
            <InfoRow label="Quantity" value={readValue(`${order.qty || "—"} ${order.unit || ""}`.trim())} />
            <InfoRow label="Location" value={readValue(orderLocation)} />
            <InfoRow label="Created" value={safeFormatDate(order.createdAt)} />
            <InfoRow label="Completed" value={safeFormatDate(order.completedAt)} />
            <InfoRow
              label="Total due"
              value={totalDueRaw != null && String(totalDueRaw).trim() !== "" ? String(totalDueRaw) : "—"}
            />
            <div className="pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => onNavigateToSellOrder?.(order.id)}
              >
                View Full Order →
              </Button>
            </div>
          </CardContent>
        </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
