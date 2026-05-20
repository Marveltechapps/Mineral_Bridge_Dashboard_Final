/** Date-range helpers for Financial & Reporting (data-driven dropdown + filters). */

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function parseFinancialDate(input: unknown): Date | null {
  if (input == null) return null;
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? null : input;
  const s = String(input).trim();
  if (!s || s === "—") return null;
  const iso = new Date(s);
  if (!Number.isNaN(iso.getTime())) return iso;
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) return new Date(parsed);
  return null;
}

export function transactionRecordDate(tx: { date?: string; createdAt?: string }): Date | null {
  return parseFinancialDate(tx.createdAt) ?? parseFinancialDate(tx.date);
}

export function orderRecordDate(order: {
  createdAt?: string;
  createdAtIso?: string;
  updatedAt?: string;
}): Date | null {
  return (
    parseFinancialDate(order.createdAtIso) ??
    parseFinancialDate(order.createdAt) ??
    parseFinancialDate(order.updatedAt)
  );
}

export type FinancialDateRangeOption = { value: string; label: string };

/** Build dropdown options from dates present in transactions and orders. */
export function buildFinancialDateRangeOptions(dates: Date[]): FinancialDateRangeOption[] {
  const now = new Date();
  const options: FinancialDateRangeOption[] = [{ value: "all", label: "All time" }];

  if (dates.length === 0) {
    const y = now.getFullYear();
    options.push({ value: `ytd:${y}`, label: `YTD ${y}` });
    return options;
  }

  const years = new Set<number>();
  const months = new Set<string>();

  for (const d of dates) {
    if (Number.isNaN(d.getTime())) continue;
    years.add(d.getFullYear());
    months.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }

  const sortedYears = [...years].sort((a, b) => b - a);
  const currentYear = now.getFullYear();

  if (sortedYears.includes(currentYear)) {
    options.push({ value: `ytd:${currentYear}`, label: `YTD ${currentYear}` });
  }

  for (const y of sortedYears) {
    options.push({ value: `year:${y}`, label: `Full year ${y}` });
  }

  const sortedMonths = [...months].sort().reverse();
  for (const key of sortedMonths) {
    const [yStr, mStr] = key.split("-");
    const y = Number(yStr);
    const mo = Number(mStr);
    if (!y || !mo) continue;
    options.push({
      value: `month:${key}`,
      label: `${MONTH_SHORT[mo - 1] ?? mStr} ${y}`,
    });
  }

  return options;
}

export function isDateInFinancialRange(date: Date | null, rangeKey: string): boolean {
  if (!rangeKey || rangeKey === "all") return true;
  if (!date || Number.isNaN(date.getTime())) return false;

  const y = date.getFullYear();
  const m = date.getMonth();
  const now = new Date();

  if (rangeKey.startsWith("ytd:")) {
    const ty = Number(rangeKey.slice(4));
    if (!ty) return true;
    if (y !== ty) return false;
    return date <= now;
  }

  if (rangeKey.startsWith("year:")) {
    const ty = Number(rangeKey.slice(5));
    return !ty || y === ty;
  }

  if (rangeKey.startsWith("month:")) {
    const ym = rangeKey.slice(6);
    const [ys, ms] = ym.split("-");
    const ty = Number(ys);
    const mo = Number(ms);
    if (!ty || !mo) return true;
    return y === ty && m === mo - 1;
  }

  if (rangeKey === "jan2026") return y === 2026 && m === 0;
  if (rangeKey === "feb2026") return y === 2026 && m === 1;
  if (rangeKey === "ytd") return y === now.getFullYear() && date <= now;

  return true;
}

export function collectFinancialDatesFromStore(state: {
  transactions: { date?: string; createdAt?: string; orderId?: string }[];
  buyOrders: { createdAt?: string; createdAtIso?: string; updatedAt?: string; id: string }[];
  sellOrders: { createdAt?: string; createdAtIso?: string; updatedAt?: string; id: string }[];
}): Date[] {
  const dates: Date[] = [];
  const orderDates = new Map<string, Date>();

  for (const o of [...state.buyOrders, ...state.sellOrders]) {
    const d = orderRecordDate(o);
    if (d) orderDates.set(o.id, d);
  }

  for (const tx of state.transactions) {
    const d = transactionRecordDate(tx) ?? (tx.orderId ? orderDates.get(tx.orderId) : null);
    if (d) dates.push(d);
  }

  for (const d of orderDates.values()) dates.push(d);

  return dates;
}
