/**
 * Buy order pricing aligned with Buy Management (mineral catalog base price).
 * Set BUY_PRICE_SYNC_FROM_CATALOG to false to restore legacy manual subtotal/total fields everywhere it is checked.
 */
import type { Mineral } from "../components/admin/minerals/types";
import type { Order } from "../store/dashboardStore";
import { hidePriceAmounts, useConfirmedPriceAuthority } from "./pricingFlags";

export const BUY_PRICE_SYNC_FROM_CATALOG = true;

/** Parse quantity from order line (non-negative number). */
export function parseOrderQuantity(qty: string): number | null {
  const n = parseFloat(String(qty ?? "").replace(/,/g, "").trim());
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

/** Parse money-like input ($, commas, spaces) to a non-negative number, or null if invalid / empty. */
export function parseMoneyInputToNumber(raw: string): number | null {
  const s = String(raw ?? "").replace(/[$€£,\s]/g, "").trim();
  if (s === "") return null;
  const n = parseFloat(s);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

export function formatOrderMoney(amount: number, currency = "USD"): string {
  const c = currency && currency.length === 3 ? currency : "USD";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: c,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `$${amount.toFixed(2)}`;
  }
}

export function findCatalogMineralForOrder(minerals: Mineral[], orderMineralName: string): Mineral | null {
  const name = String(orderMineralName ?? "").trim();
  if (!name) return null;
  const lower = name.toLowerCase();
  const exact = minerals.find((m) => m.name.trim().toLowerCase() === lower);
  if (exact) return exact;
  return (
    minerals.find(
      (m) =>
        lower.includes(m.name.trim().toLowerCase()) || m.name.trim().toLowerCase().includes(lower)
    ) ?? null
  );
}

export function getCatalogUnitPrice(mineral: Mineral | null): number | null {
  if (!mineral || typeof mineral.basePrice !== "number" || !Number.isFinite(mineral.basePrice) || mineral.basePrice < 0) {
    return null;
  }
  return mineral.basePrice;
}

export interface BuyCatalogPricing {
  catalogMineral: Mineral | null;
  unitPrice: number | null;
  quantity: number | null;
  lineSubtotal: number | null;
  currency: string;
}

export function getBuyOrderCatalogPricing(minerals: Mineral[], order: Order): BuyCatalogPricing {
  const catalogMineral = order.type === "Buy" ? findCatalogMineralForOrder(minerals, order.mineral) : null;
  const unitPrice = getCatalogUnitPrice(catalogMineral);
  const quantity = parseOrderQuantity(order.qty);
  const lineSubtotal =
    unitPrice != null && quantity != null ? Math.round(unitPrice * quantity * 100) / 100 : null;
  return {
    catalogMineral,
    unitPrice,
    quantity,
    lineSubtotal,
    currency: order.currency || "USD",
  };
}

/** Platform fee: explicit dollar amount if field non-empty; else percent of line subtotal. */
export function resolvePlatformFeeAmount(
  lineSubtotal: number | null,
  platformFeeRaw: string,
  platformFeePercentRaw: string
): number {
  const trimmed = String(platformFeeRaw ?? "").trim();
  if (trimmed !== "") {
    const flat = parseMoneyInputToNumber(platformFeeRaw);
    return flat ?? 0;
  }
  const pct = parseMoneyInputToNumber(platformFeePercentRaw);
  if (pct != null && lineSubtotal != null && pct >= 0) {
    return Math.round(((lineSubtotal * pct) / 100) * 100) / 100;
  }
  return 0;
}

export function computeBuyPriceTotals(args: {
  lineSubtotal: number | null;
  taxRaw: string;
  shippingRaw: string;
  platformFeeRaw: string;
  platformFeePercentRaw: string;
}): { tax: number; shipping: number | null; platform: number; total: number; shippingError: boolean } {
  const tax = parseMoneyInputToNumber(args.taxRaw) ?? 0;
  const shipping = parseMoneyInputToNumber(args.shippingRaw);
  const shippingError = String(args.shippingRaw ?? "").trim() !== "" && shipping === null;
  const platform = resolvePlatformFeeAmount(args.lineSubtotal, args.platformFeeRaw, args.platformFeePercentRaw);
  const base = args.lineSubtotal ?? 0;
  const ship = shipping ?? 0;
  const total = Math.round((base + tax + ship + platform) * 100) / 100;
  return { tax, shipping, platform, total, shippingError };
}

export type OrderTotalDueSources = Pick<Order, "orderSummary" | "currency" | "flowStepData"> & {
  finalAmount?: string | number | null;
  priceBreakdown?: { totalDue?: string | number | null };
};

function orderHasSavedPriceBreakdown(order: OrderTotalDueSources): boolean {
  return Boolean(String(order.priceBreakdown?.savedAt ?? "").trim());
}

/** Sum line items when `orderSummary.total` / `priceBreakdown.totalDue` were not persisted. */
export function computeOrderTotalDueFromParts(order: OrderTotalDueSources | null | undefined): number | null {
  if (!order) return null;
  const sum = order.orderSummary;
  const pb = order.priceBreakdown ?? {};
  let sub: number | null = null;
  if (typeof pb.subtotal === "number" && Number.isFinite(pb.subtotal)) {
    sub = pb.subtotal;
  } else if (sum?.subtotal != null && String(sum.subtotal).trim() !== "") {
    sub = parseMoneyInputToNumber(String(sum.subtotal));
  }
  if (sub === null) return null;
  const tax = parseMoneyInputToNumber(String(sum?.tax ?? pb.tax ?? "")) ?? 0;
  const ship = parseMoneyInputToNumber(String(sum?.shippingCost ?? pb.transportCost ?? "")) ?? 0;
  const insurance = parseMoneyInputToNumber(
    String((sum as { insurance?: unknown })?.insurance ?? (pb as { insurance?: unknown }).insurance ?? "")
  ) ?? 0;
  const plat = resolvePlatformFeeAmount(
    sub,
    String(sum?.platformFee ?? pb.platformFee ?? ""),
    String(sum?.platformFeePercent ?? pb.platformFeePercent ?? "")
  );
  return Math.round((sub + tax + ship + insurance + plat) * 100) / 100;
}

/** Parseable confirmed total (order progress, payment steps, mismatch checks). */
export function resolveOrderTotalDueNumeric(order: OrderTotalDueSources | null | undefined): number | null {
  if (!order) return null;
  const hasSaved = orderHasSavedPriceBreakdown(order);
  const candidates: unknown[] = hasSaved
    ? [
        order.priceBreakdown?.totalDue,
        order.orderSummary?.total,
        order.finalAmount,
        order.flowStepData?.priceConfirmed?.finalAmount,
      ]
    : [
        order.orderSummary?.total,
        order.finalAmount,
        order.flowStepData?.priceConfirmed?.finalAmount,
        order.priceBreakdown?.totalDue,
      ];
  for (const raw of candidates) {
    if (raw === null || raw === undefined || raw === "") continue;
    if (typeof raw === "number" && Number.isFinite(raw)) return raw;
    const n = parseMoneyInputToNumber(String(raw));
    if (n !== null) return n;
  }
  return computeOrderTotalDueFromParts(order);
}

/** Formatted total due — same value across Price Confirmed, Payment Initiated, and Payment Received. */
export function resolveOrderTotalDueDisplay(
  order: OrderTotalDueSources | null | undefined,
  currency?: string,
  options?: { forceShow?: boolean }
): string {
  if (!order) return "";
  if (!options?.forceShow && hidePriceAmounts(order)) return "—";
  const cur =
    currency?.trim() ||
    String(order.orderSummary?.currency ?? order.currency ?? "USD").trim() ||
    "USD";
  const n = resolveOrderTotalDueNumeric(order);
  if (n !== null) return formatOrderMoney(n, cur);
  return "";
}

/**
 * Buy order detail: same total as Price Confirmed "Total due (calculated)" when breakdown inputs are valid.
 */
export function resolveOrderTotalDueWithLiveBreakdown(
  order: OrderTotalDueSources | null | undefined,
  options?: {
    currency?: string;
    liveTotal?: number | null;
    liveTotalFormatted?: string | null;
    liveBreakdownValid?: boolean;
    /** Order detail / payment steps — always show confirmed totals for admins. */
    forceShow?: boolean;
    /** Hydrated "Total due" field from price form state. */
    priceTotalRaw?: string;
  }
): { display: string; numeric: number | null } {
  if (!order) return { display: "", numeric: null };
  const forceShow = options?.forceShow === true;
  if (!forceShow && hidePriceAmounts(order)) return { display: "—", numeric: null };
  const cur =
    options?.currency?.trim() ||
    String(order.orderSummary?.currency ?? order.currency ?? "USD").trim() ||
    "USD";
  if (
    options?.liveBreakdownValid &&
    options.liveTotalFormatted &&
    options.liveTotal != null &&
    Number.isFinite(options.liveTotal)
  ) {
    return { display: options.liveTotalFormatted, numeric: options.liveTotal };
  }
  const priceTotalRaw = String(options?.priceTotalRaw ?? "").trim();
  if (priceTotalRaw) {
    const n = parseMoneyInputToNumber(priceTotalRaw);
    if (n !== null) {
      return {
        display: /[$€£]/.test(priceTotalRaw) ? priceTotalRaw : formatOrderMoney(n, cur),
        numeric: n,
      };
    }
  }
  const numeric = resolveOrderTotalDueNumeric(order);
  return {
    display: numeric != null ? formatOrderMoney(numeric, cur) : "",
    numeric,
  };
}

/**
 * Display total for an order everywhere in the dashboard (lists, sheets, transaction views).
 * With `useConfirmedPriceAuthority()`: only dashboard-confirmed totals (`confirmedPrice` / `orderSummary.total`);
 * otherwise legacy: catalog / aiEstimatedAmount as before.
 */
export function getBuyOrderPriceDisplay(order: Order, minerals: Mineral[]): string {
  if (hidePriceAmounts()) return "—";
  if (useConfirmedPriceAuthority()) {
    const cp = order.confirmedPrice?.trim() || order.orderSummary?.total?.trim();
    if (cp) return cp;
    return "Awaiting confirmation";
  }
  if (order.orderSummary?.total?.trim()) return order.orderSummary.total.trim();
  if (order.type !== "Buy") return order.aiEstimatedAmount || "—";
  const { lineSubtotal, currency } = getBuyOrderCatalogPricing(minerals, order);
  if (BUY_PRICE_SYNC_FROM_CATALOG && lineSubtotal != null) return formatOrderMoney(lineSubtotal, currency);
  return order.aiEstimatedAmount || "—";
}

export function buyOrderUsesCatalogLine(order: Order, minerals: Mineral[]): boolean {
  if (useConfirmedPriceAuthority()) return false;
  return (
    BUY_PRICE_SYNC_FROM_CATALOG &&
    order.type === "Buy" &&
    getBuyOrderCatalogPricing(minerals, order).lineSubtotal != null
  );
}
