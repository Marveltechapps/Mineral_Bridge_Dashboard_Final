import type { Order, Transaction } from "../store/dashboardStore";

/** Payment amount from order + linked transaction (survives refresh). */
function positiveAmount(value: unknown): string | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isNaN(n) && n > 0) return String(n);
  return null;
}

export function resolveSellPaymentAmount(
  order: Order,
  sellPayAmountFallback?: string,
  relatedTx?: Transaction | null,
): string | null {
  const pd = (relatedTx?.paymentDetails ?? {}) as {
    lcAmount?: number;
    transferAmount?: number;
    paymentType?: string;
  };
  const pt = order.paymentType ?? pd.paymentType;

  if (pt === "BankTransfer") {
    const fromOrder = positiveAmount(order.transferAmount);
    if (fromOrder) return fromOrder;
    const fromTx = positiveAmount(pd.transferAmount);
    if (fromTx) return fromTx;
    const fromLc = positiveAmount(order.lcAmount);
    if (fromLc) return fromLc;
  } else if (pt === "LC") {
    const fromOrder = positiveAmount(order.lcAmount);
    if (fromOrder) return fromOrder;
    const fromTx = positiveAmount(pd.lcAmount);
    if (fromTx) return fromTx;
    const fromTr = positiveAmount(order.transferAmount);
    if (fromTr) return fromTr;
  } else {
    const fromLc = positiveAmount(order.lcAmount);
    if (fromLc) return fromLc;
    const fromTr = positiveAmount(order.transferAmount);
    if (fromTr) return fromTr;
    const fromTxLc = positiveAmount(pd.lcAmount);
    if (fromTxLc) return fromTxLc;
    const fromTxTr = positiveAmount(pd.transferAmount);
    if (fromTxTr) return fromTxTr;
  }
  const txAmt = relatedTx?.finalAmount;
  if (txAmt) {
    const n = Number(String(txAmt).replace(/[^0-9.-]/g, ""));
    if (Number.isFinite(n) && n > 0) return String(n);
  }
  const fb = sellPayAmountFallback?.trim();
  if (fb) return fb.replace(/[^0-9.-]/g, "") || fb;
  const confirmed = order.confirmedPrice?.trim();
  if (confirmed) {
    const n = Number(confirmed.replace(/[^0-9.-]/g, ""));
    if (Number.isFinite(n) && n > 0) return String(n);
    return confirmed;
  }
  if (order.finalAmount?.trim()) {
    const n = Number(order.finalAmount.replace(/[^0-9.-]/g, ""));
    if (Number.isFinite(n) && n > 0) return String(n);
  }
  return null;
}

export function formatSellPaymentDisplay(
  order: Order,
  options?: { sellPayAmountFallback?: string; relatedTx?: Transaction | null; hideAmounts?: boolean },
): string {
  if (options?.hideAmounts) return "—";
  const amt = resolveSellPaymentAmount(order, options?.sellPayAmountFallback, options?.relatedTx);
  if (!amt) return "—";
  const cur =
    order.paymentCurrency?.trim() ||
    order.currency?.trim() ||
    options?.relatedTx?.currency?.trim() ||
    "USD";
  const code = /^[A-Za-z]{2,4}$/.test(cur) ? cur.toUpperCase() : "USD";
  return `${amt} ${code}`;
}
