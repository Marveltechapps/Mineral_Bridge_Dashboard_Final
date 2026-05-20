/**
 * Dashboard + app pricing mode.
 * Set VITE_USE_CONFIRMED_PRICE_AUTHORITY=false in .env to revert to legacy totals
 * (catalog / aiEstimatedAmount / totalDue-style display).
 */
export function useConfirmedPriceAuthority(): boolean {
  return String(import.meta.env.VITE_USE_CONFIRMED_PRICE_AUTHORITY ?? "").toLowerCase() !== "false";
}

/**
 * Hide all price/amount displays across the dashboard UI.
 * Default: ON (unless explicitly set to "false").
 * When `order` is passed, completed orders always show amounts (confirmed totals).
 */
export function hidePriceAmounts(order?: { status?: string } | null): boolean {
  const st = order?.status;
  if (st === "Completed" || st === "Order Completed") {
    return false;
  }
  return String(import.meta.env.VITE_HIDE_PRICE_AMOUNTS ?? "").toLowerCase() !== "false";
}
