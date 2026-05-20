import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../ui/table";
import { Button } from "../../ui/button";
import { Badge } from "../../ui/badge";
import { StatusBadge } from "../../ui/status-badge";
import { QrCode } from "lucide-react";
import type { ActiveTestingOrder, LogisticsDetails, Order, RegistryUserRow, TestingDetailRecord, Transaction } from "../../../store/dashboardStore";
import { getRegistryUserName } from "../../../store/dashboardStore";
import type { Mineral } from "../minerals/types";
import { getBuyOrderPriceDisplay } from "../../../lib/buyOrderCatalogPrice";
import { hidePriceAmounts } from "../../../lib/pricingFlags";

export interface TransactionRow {
  id: string;
  type: "Buy" | "Sell";
  mineral: string;
  qty: string;
  unit: string;
  buyer: string;
  seller: string;
  status: string;
  value: string;
  lc: string;
  testing: string;
  logistics: string;
  paymentType?: string;
  paymentAmount?: string;
  testingCompany?: string;
  carrier?: string;
  transportAmount?: string;
  trackingStatus?: "Active" | "Delivered" | "Not Started";
  totalDue?: string;
  paymentStatus?: "Pending" | "Received";
  settlementStatus?: "Released" | "Initiated" | "Pending" | string;
  buyerSearchName?: string;
  order: Order;
}

export function TransactionsTable({
  rows,
  flowFilter,
  onRowClick,
  onViewFlow,
  onQRClick,
  emptyMessage,
}: {
  rows: TransactionRow[];
  flowFilter?: "buy" | "sell";
  onRowClick?: (row: TransactionRow) => void;
  onViewFlow?: (row: TransactionRow) => void;
  onQRClick?: (row: TransactionRow) => void;
  emptyMessage?: string;
}) {
  const isBuyView = flowFilter === "buy";
  const settlementBadgeClass = (status?: string) => {
    if (status === "Released") return "bg-emerald-100 text-emerald-700";
    if (status === "Initiated") return "bg-amber-100 text-amber-700";
    return "bg-slate-100 text-slate-700";
  };

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-slate-50 dark:bg-slate-900/50">
            <TableHead className="font-semibold">{isBuyView ? "ID" : "Order ID"}</TableHead>
            <TableHead className="font-semibold">{isBuyView ? "Mineral / Qty" : "Mineral & Qty"}</TableHead>
            <TableHead className="font-semibold">{isBuyView ? "Buyer / Seller" : "Seller"}</TableHead>
            {isBuyView && <TableHead className="font-semibold w-[140px]">Total Due</TableHead>}
            <TableHead className="font-semibold">Status</TableHead>
            {isBuyView ? (
              <>
                <TableHead className="font-semibold">Tracking Status</TableHead>
                <TableHead className="font-semibold">Payment Status</TableHead>
                <TableHead className="font-semibold">Settlement Status</TableHead>
              </>
            ) : (
              <>
                <TableHead className="font-semibold">Payment Type</TableHead>
                {!hidePriceAmounts() && <TableHead className="font-semibold">Payment Amount</TableHead>}
                <TableHead className="font-semibold">LC#</TableHead>
                <TableHead className="font-semibold">Testing Company</TableHead>
                <TableHead className="font-semibold">Carrier</TableHead>
                {!hidePriceAmounts() && <TableHead className="font-semibold">Transport Amount</TableHead>}
                <TableHead className="font-semibold">Settlement Status</TableHead>
              </>
            )}
            <TableHead className="text-right font-semibold">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={isBuyView ? 9 : hidePriceAmounts() ? 10 : 12} className="py-10 text-center text-muted-foreground">
                {emptyMessage || (isBuyView ? "No buy orders yet" : "No sell orders yet")}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => (
              <TableRow
                key={row.id}
                className="cursor-pointer hover-interactive"
                onClick={() => onRowClick?.(row)}
              >
                <TableCell className="font-medium text-[#A855F7]">
                  {isBuyView ? row.id : row.order.orderId ?? row.id}
                </TableCell>
                <TableCell>
                  <span className="font-medium">{row.mineral}</span>
                  <span className="text-muted-foreground text-sm ml-1">
                    {row.qty} {row.unit}
                  </span>
                </TableCell>
                <TableCell className="text-sm">
                  {isBuyView ? `${row.buyer} → ${row.seller}` : row.seller}
                </TableCell>
                {isBuyView && (
                  <TableCell className="font-medium">
                    {row.totalDue || "—"}
                  </TableCell>
                )}
                <TableCell>
                  <StatusBadge status={row.status} />
                </TableCell>
                {isBuyView ? (
                  <>
                    <TableCell className="text-sm text-muted-foreground">{row.trackingStatus || "Not Started"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{row.paymentStatus || "Pending"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{row.settlementStatus || "Pending"}</TableCell>
                  </>
                ) : (
                  <>
                    <TableCell className="text-sm text-muted-foreground">{row.paymentType || "—"}</TableCell>
                    {!hidePriceAmounts() && <TableCell className="font-medium">{((row.order as any).lcAmount ?? (row.order as any).paymentAmount ?? "—")} USD</TableCell>}
                    <TableCell className="text-sm text-muted-foreground">{row.lc}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{row.testingCompany || "—"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{row.carrier || "—"}</TableCell>
                    {!hidePriceAmounts() && <TableCell className="text-sm text-muted-foreground">{row.transportAmount || "—"}</TableCell>}
                    <TableCell>
                      <Badge variant="secondary" className={settlementBadgeClass(row.settlementStatus)}>
                        {row.settlementStatus || "Pending"}
                      </Badge>
                    </TableCell>
                  </>
                )}
                <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                  <div className="flex gap-2 justify-end">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-emerald-600 dark:text-emerald-400 hover-interactive"
                      onClick={() => onViewFlow?.(row)}
                    >
                      View Flow
                    </Button>
                    {row.type === "Buy" && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-[#A855F7]"
                        onClick={() => onQRClick?.(row)}
                        title="Send QR or link to user"
                      >
                        <QrCode className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}

export function buildTransactionRows(
  buyOrders: Order[],
  sellOrders: Order[],
  registryUsers: RegistryUserRow[],
  logisticsDetails: Record<string, LogisticsDetails>,
  transactions: Transaction[],
  testingDetails: Record<string, TestingDetailRecord>,
  activeTestingOrders: ActiveTestingOrder[],
  minerals: Mineral[] = []
): TransactionRow[] {
  const all: TransactionRow[] = [];
  const hideAmounts = hidePriceAmounts();
  const firstPresent = (...values: unknown[]) => {
    for (const value of values) {
      if (value !== null && value !== undefined && String(value).trim() !== "") {
        return String(value);
      }
    }
    return "—";
  };
  const firstDefined = (...values: unknown[]) => {
    for (const value of values) {
      if (value !== null && value !== undefined && `${value}`.trim() !== "") {
        return value;
      }
    }
    return undefined;
  };
  const formatAmount = (value: unknown, currency?: string) => {
    if (value === null || value === undefined) return "—";
    const raw = String(value).trim();
    if (!raw) return "—";
    if (/[$€£]|[A-Z]{2,4}/.test(raw)) return raw;
    return `${raw} ${currency || "USD"}`;
  };
  const getLogisticsForOrder = (order: Order) =>
    logisticsDetails[order.id] ??
    (order.orderId ? logisticsDetails[order.orderId] : undefined) ??
    Object.values(logisticsDetails).find((entry) => entry.orderId === order.id || entry.orderId === order.orderId);
  const getTestingDetailForOrder = (order: Order) => {
    const active = activeTestingOrders.find((entry) => {
      const activeEntry = entry as ActiveTestingOrder & { sellOrderId?: string };
      return activeEntry.orderId === order.id || activeEntry.orderId === order.orderId || activeEntry.sellOrderId === order.id;
    }) as (ActiveTestingOrder & { tpCompany?: string; testingCompany?: string; labName?: string }) | undefined;
    if (active) return { testingCompany: active.tpCompany ?? active.testingCompany, labName: active.labName };
    const stored =
      testingDetails[order.id] ??
      (order.orderId ? testingDetails[order.orderId] : undefined) ??
      Object.values(testingDetails).find((entry) => entry.orderId === order.id || entry.orderId === order.orderId);
    if (stored) {
      return {
        testingCompany: stored.internal?.company,
        labName: stored.customer?.company,
      };
    }
    return null;
  };

  buyOrders.forEach((o) => {
    const buyer = getRegistryUserName(registryUsers, o.userId);
    const seller = o.sellerName ?? o.facility?.name ?? "—";
    const log = getLogisticsForOrder(o);
    const relatedTx = transactions.find((t) => t.orderId === o.id);
    const paymentStepDone = (o.flowSteps ?? []).find((s) => s.label === "Payment Received")?.completed === true;
    const normalizedStatus = String(o.status || "").toLowerCase();
    const trackingStatus: "Active" | "Delivered" | "Not Started" =
      normalizedStatus === "completed" || normalizedStatus === "order completed" || normalizedStatus === "tracking sent"
        ? "Delivered"
        : log?.trackingNumber || log?.trackingUrl
          ? "Active"
          : "Not Started";
    const settlementStatus =
      o.status === "Completed" || o.status === "Order Completed"
        ? "Settled"
        : paymentStepDone
          ? "Paid"
          : relatedTx?.status === "Completed"
            ? "Settled"
            : "Pending";
    const totalDueValue = firstPresent(
      o.orderSummary?.total,
      (o as { total?: string | number }).total,
      (o as { finalAmount?: string | number }).finalAmount,
      relatedTx?.finalAmount,
      (o as { aiEstimatedAmount?: string | number }).aiEstimatedAmount
    );
    all.push({
      id: o.id,
      type: "Buy",
      mineral: o.mineral,
      qty: o.qty,
      unit: o.unit,
      buyer,
      seller,
      status: o.status,
      value: hideAmounts ? "—" : (getBuyOrderPriceDisplay(o, minerals) || "—"),
      lc: o.lcNumber ?? "—",
      testing: o.testingLab ? (o.testingLab + (o.testingResultSummary ? " (" + o.testingResultSummary + ")" : "")) : "Pending",
      logistics: log ? log.carrierName + " " + log.trackingNumber : "—",
      trackingStatus,
      totalDue: totalDueValue,
      paymentStatus: paymentStepDone ? "Received" : "Pending",
      settlementStatus,
      buyerSearchName: buyer,
      order: o,
    });
  });
  sellOrders.forEach((o) => {
    const extendedOrder = o as Order & {
      lcType?: string;
      lcNum?: string;
      paymentAmount?: string | number;
      logisticsCarrier?: string;
      carrierName?: string;
      logisticsAmount?: string | number;
      transportCost?: string | number;
      paymentReleasedAt?: string;
    };
    const seller = getRegistryUserName(registryUsers, o.userId);
    const buyer = o.facility?.name ?? "—";
    const log = getLogisticsForOrder(o);
    const relatedTx = transactions.find((t) => t.orderId === o.id || t.orderId === o.orderId);
    const testingDetail = getTestingDetailForOrder(o);
    const paymentType = firstPresent(o.paymentType, extendedOrder.lcType, relatedTx?.method);
    const paymentAmountRaw = firstDefined(o.lcAmount, extendedOrder.paymentAmount, o.transferAmount, relatedTx?.finalAmount);
    const transportAmountRaw = firstDefined(extendedOrder.logisticsAmount, extendedOrder.transportCost, log?.shippingAmount, (log as { amount?: string })?.amount);
    const settlementStatus: TransactionRow["settlementStatus"] =
      o.mineralCollected === true || extendedOrder.paymentReleasedAt ? "Released" :
      (o.paymentType || extendedOrder.lcType) ? "Initiated" :
      "Pending";
    all.push({
      id: o.id,
      type: "Sell",
      mineral: o.mineral,
      qty: o.qty,
      unit: o.unit,
      buyer,
      seller,
      status: o.status,
      value: hideAmounts ? "—" : (o.aiEstimatedAmount ?? "—"),
      lc: firstPresent(o.lcNumber, extendedOrder.lcNum),
      testing: testingDetail?.testingCompany ?? testingDetail?.labName ?? "—",
      logistics: log ? `${log.carrierName} ${log.trackingNumber}` : "—",
      paymentType,
      paymentAmount: formatAmount(paymentAmountRaw, o.currency || relatedTx?.currency || "USD"),
      testingCompany: testingDetail?.testingCompany ?? testingDetail?.labName ?? "—",
      carrier: firstPresent(extendedOrder.logisticsCarrier, extendedOrder.carrierName, log?.carrierName, (log as { carrier?: string })?.carrier),
      transportAmount: formatAmount(transportAmountRaw, log?.shippingCurrency || o.currency || relatedTx?.currency || "USD"),
      settlementStatus,
      buyerSearchName: buyer,
      order: o,
    });
  });
  return all.sort((a, b) => (b.order.createdAt ?? "").localeCompare(a.order.createdAt ?? ""));
}
