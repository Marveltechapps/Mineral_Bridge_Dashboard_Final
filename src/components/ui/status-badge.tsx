import { cn } from "./utils";

/** Consistent status badge styles across the dashboard. */
type StatusVariant = "success" | "pending" | "error" | "info" | "neutral" | "inProgress";

const variantClasses: Record<StatusVariant, string> = {
  success: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border-emerald-200/50 dark:border-emerald-800/50",
  pending: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-amber-200/50 dark:border-amber-800/50",
  error: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 border-red-200/50 dark:border-red-800/50",
  info: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border-blue-200/50 dark:border-blue-800/50",
  inProgress: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border-blue-200/50 dark:border-blue-800/50",
  neutral: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400 border-slate-200/50 dark:border-slate-700/50",
};

const statusToVariant: Record<string, StatusVariant> = {
  Verified: "success",
  Resolved: "success",
  Approved: "success",
  Success: "success",
  Sold: "success",
  Settled: "success",
  Completed: "success",
  "Order Completed": "success",
  Open: "success",
  Reconciled: "success",
  Pending: "pending",
  "In Review": "pending",
  "Under Review": "pending",
  Submitted: "info",
  "In Progress": "inProgress",
  "Order Submitted": "info",
  "Awaiting Team Contact": "pending",
  "Price Confirmed": "info",
  "Payment Initiated": "inProgress",
  testing: "pending",
  "price-confirmed": "info",
  Failed: "error",
  Rejected: "error",
  Suspended: "error",
  Escalated: "error",
};

const SELL_STATUS_STYLES: Record<string, { bg: string; color: string; dot: string; label: string }> = {
  Submitted: { bg: "#fefce8", color: "#d97706", dot: "#d97706", label: "Awaiting Contact" },
  "Order Submitted": { bg: "#fefce8", color: "#d97706", dot: "#d97706", label: "Awaiting Contact" },
  "Awaiting Team Contact": { bg: "#eff6ff", color: "#2563eb", dot: "#2563eb", label: "Contacted" },
  "Dashboard Contacted": { bg: "#eff6ff", color: "#2563eb", dot: "#2563eb", label: "Contacted" },
  "Sample Test Required": { bg: "#eff6ff", color: "#2563eb", dot: "#2563eb", label: "Contact Confirmed" },
  "Testing Scheduled": { bg: "#f5f3ff", color: "#7c3aed", dot: "#7c3aed", label: "Testing Assigned" },
  "Testing Confirmed": { bg: "#dcfce7", color: "#16a34a", dot: "#16a34a", label: "Testing Confirmed" },
  "Price Confirmed": { bg: "#f5f3ff", color: "#7c3aed", dot: "#7c3aed", label: "Price Confirmed" },
  "Payment Initiated": { bg: "#eff6ff", color: "#2563eb", dot: "#2563eb", label: "LC / Payment Issued" },
  "Logistics In Progress": { bg: "#fff7ed", color: "#ea580c", dot: "#ea580c", label: "Logistics In Progress" },
  "Order Completed": { bg: "#dcfce7", color: "#16a34a", dot: "#16a34a", label: "Completed" },
  Completed: { bg: "#dcfce7", color: "#16a34a", dot: "#16a34a", label: "Completed" },
  Cancelled: { bg: "#fef2f2", color: "#ef4444", dot: "#ef4444", label: "Cancelled" },
};

function sellStatusConfig(status: string | undefined): { bg: string; color: string; dot: string; label: string } | null {
  if (!status) return null;
  if (SELL_STATUS_STYLES[status]) return SELL_STATUS_STYLES[status];
  return null;
}

export function StatusBadge({
  status,
  variant,
  className,
  children,
  orderType,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  status?: string;
  variant?: StatusVariant;
  /** When "Sell", uses fixed sell-order status → label + colors (Buy unchanged). */
  orderType?: "Buy" | "Sell";
}) {
  const sellCfg = orderType === "Sell" ? sellStatusConfig(status) : null;
  if (sellCfg) {
    return (
      <span
        className={cn("inline-flex items-center gap-2 rounded-[20px] px-2.5 py-1 text-[11px] font-semibold border-0", className)}
        style={{ backgroundColor: sellCfg.bg, color: sellCfg.color }}
        {...props}
      >
        <span className="h-[5px] w-[5px] shrink-0 rounded-full" style={{ backgroundColor: sellCfg.dot }} />
        {children ?? sellCfg.label}
      </span>
    );
  }
  const resolvedVariant = variant ?? (status ? statusToVariant[status] ?? "neutral" : "neutral");
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
        variantClasses[resolvedVariant],
        className,
      )}
      {...props}
    >
      {children ?? status ?? ""}
    </span>
  );
}
