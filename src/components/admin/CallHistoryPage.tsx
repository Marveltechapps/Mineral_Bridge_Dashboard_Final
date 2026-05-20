import { Fragment, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Phone, Search, Mail, ArrowLeft, Trash2, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button as BaseButton } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Input } from "../ui/input";
import { Card, CardContent } from "../ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { ScrollArea } from "../ui/scroll-area";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { useDashboardStore, normalizePhone, getRegistryUserName } from "../../store/dashboardStore";
import type { CallHistoryEntry, Order } from "../../store/dashboardStore";
import {
  fetchCallHistory,
  createCallHistory,
  updateCallHistory,
  deleteCallHistory,
  type ApiCallHistoryEntry,
} from "../../lib/dashboardApi";
import { getToken, uploadFile } from "../../lib/api";
import { toast } from "sonner";
import { UserEmailLink } from "../common/UserEmailLink";
import { Badge } from "../ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import { cn } from "../ui/utils";

/** Show phone only in table (strip " · email" and similar from stored `phoneNumber`). */
function callHistoryPhoneDisplay(phoneNumber?: string): string {
  if (!phoneNumber?.trim()) return "—";
  const first = phoneNumber.split(/\s*·\s*/)[0]?.trim() ?? "";
  if (!first) return "—";
  if (first.includes("@")) return "—";
  return first;
}

const LOOKS_LIKE_OBJECT_ID = /^[a-f0-9]{24}$/i;

/** Prefer admin label; avoid showing raw Mongo-style IDs in team column. */
function callHistoryTeamMemberDisplay(ch: CallHistoryEntry): string {
  if (ch.admin?.trim()) return ch.admin.trim();
  const human = (ch.teamMembers ?? []).find((m) => m?.trim() && !LOOKS_LIKE_OBJECT_ID.test(m.trim()));
  if (human?.trim()) return human.trim();
  return "—";
}

function callHistoryAdminName(): string {
  try {
    const t = getToken();
    if (!t) return "Admin";
    const p = JSON.parse(atob(t.split(".")[1]));
    return String(p.name || p.email || "Admin");
  } catch {
    return "Admin";
  }
}

function resolveOrderByRef(
  orderRef: string,
  buyOrders: Order[],
  sellOrders: Order[],
): Order | undefined {
  const ref = orderRef.trim();
  if (!ref) return undefined;
  return (
    buyOrders.find((o) => o.id === ref || o.orderId === ref) ??
    sellOrders.find((o) => o.id === ref || o.orderId === ref)
  );
}

function mapApiCallHistory(c: ApiCallHistoryEntry): CallHistoryEntry {
  return {
    id: c.id,
    phoneNumber: c.phoneNumber,
    normalizedPhone: c.normalizedPhone,
    orderId: c.orderId,
    userId: c.userId,
    userName: c.userName,
    contextLabel: c.contextLabel,
    at: c.at,
    note: c.note,
    admin: c.admin,
    teamMembers: c.teamMembers,
    conversationScenario: c.conversationScenario,
    callRecordingUrl: c.callRecordingUrl,
    contactMethod: c.contactMethod,
    type: c.type,
    status: c.status,
    conversationHistory: c.conversationHistory,
  };
}

function CallHistoryListPagination({
  totalListEntries,
  listRangeStart,
  listRangeEnd,
  safeListPage,
  totalListPages,
  setListPage,
  className,
}: {
  totalListEntries: number;
  listRangeStart: number;
  listRangeEnd: number;
  safeListPage: number;
  totalListPages: number;
  setListPage: Dispatch<SetStateAction<number>>;
  className?: string;
}) {
  if (totalListEntries <= 0) return null;
  const pageNumbers = Array.from({ length: totalListPages }, (_, i) => i + 1).filter((n) => {
    if (totalListPages <= 7) return true;
    if (n === 1 || n === totalListPages) return true;
    if (Math.abs(n - safeListPage) <= 1) return true;
    return false;
  });
  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between", className)}>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        <span className="tabular-nums font-medium text-slate-800 dark:text-slate-200">
          {listRangeStart}–{listRangeEnd}
        </span>
        <span className="text-muted-foreground"> of </span>
        <span className="tabular-nums font-medium text-slate-800 dark:text-slate-200">{totalListEntries}</span>
        <span className="text-muted-foreground"> entries</span>
        {totalListPages > 1 ? (
          <span className="text-muted-foreground hidden sm:inline"> · </span>
        ) : null}
        {totalListPages > 1 ? (
          <span className="text-muted-foreground sm:inline block sm:mt-0 mt-0.5">
            Page <span className="tabular-nums font-medium text-slate-700 dark:text-slate-300">{safeListPage}</span> /{" "}
            <span className="tabular-nums">{totalListPages}</span>
          </span>
        ) : null}
      </p>
      {totalListPages > 1 ? (
        <nav
          className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200/90 bg-white p-1 shadow-sm dark:border-slate-600 dark:bg-slate-950"
          aria-label="Pagination"
        >
          <BaseButton
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            disabled={safeListPage <= 1}
            onClick={() => setListPage((p) => Math.max(1, p - 1))}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </BaseButton>
          <div className="flex items-center gap-0.5 border-x border-slate-200/80 px-1 dark:border-slate-700">
            {pageNumbers.map((n, idx, arr) => {
              const prev = arr[idx - 1];
              const showEllipsis = prev !== undefined && n - prev > 1;
              return (
                <span key={n} className="flex items-center">
                  {showEllipsis ? (
                    <span className="flex h-9 w-7 items-center justify-center text-muted-foreground text-sm select-none">…</span>
                  ) : null}
                  <button
                    type="button"
                    className={cn(
                      "h-9 min-w-9 px-2.5 text-sm font-medium tabular-nums transition-colors",
                      safeListPage === n
                        ? "rounded bg-emerald-600 text-white hover:bg-emerald-600"
                        : "rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800",
                    )}
                    onClick={() => setListPage(n)}
                  >
                    {n}
                  </button>
                </span>
              );
            })}
          </div>
          <BaseButton
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            disabled={safeListPage >= totalListPages}
            onClick={() => setListPage((p) => Math.min(totalListPages, p + 1))}
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </BaseButton>
        </nav>
      ) : null}
    </div>
  );
}

export interface CallHistoryPageProps {
  onBack: () => void;
  /** Pre-filter by this phone number. */
  initialPhone?: string;
  /** Pre-filter to call history entries linked to this order (internal `order.id`). */
  initialOrderId?: string;
  /** When user clicks an order id, open order detail. */
  onOpenOrder?: (orderId: string, type: "buy" | "sell") => void;
}

type TypeFilter = "all" | "call" | "email";

const CALL_HISTORY_PAGE_SIZE = 10;

export function CallHistoryPage({ onBack, initialPhone = "", initialOrderId = "", onOpenOrder }: CallHistoryPageProps) {
  const { state, dispatch } = useDashboardStore();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await fetchCallHistory();
        if (cancelled || !Array.isArray(list)) return;
        dispatch({ type: "SET_CALL_HISTORY", payload: list.map(mapApiCallHistory) });
      } catch {
        /* keep store data from initial hydrate */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dispatch]);
  const [listSearch, setListSearch] = useState(initialPhone);
  const [orderIdFilter, setOrderIdFilter] = useState(initialOrderId);

  useEffect(() => {
    setListSearch(initialPhone);
  }, [initialPhone]);

  useEffect(() => {
    setOrderIdFilter(initialOrderId);
  }, [initialOrderId]);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [viewEntry, setViewEntry] = useState<CallHistoryEntry | null>(null);
  const [modalMode, setModalMode] = useState<"view" | "edit">("view");
  useEffect(() => {
    setModalMode("view");
  }, [viewEntry]);
  const [editNote, setEditNote] = useState("");
  const [editConversation, setEditConversation] = useState("");
  const [editCallRecordingUrl, setEditCallRecordingUrl] = useState("");
  const [editStatus, setEditStatus] = useState<"pending" | "verified">("pending");
  const [editSaving, setEditSaving] = useState(false);
  const [listPage, setListPage] = useState(1);
  const [selectedEntryIds, setSelectedEntryIds] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleteCount, setBulkDeleteCount] = useState(0);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const pendingBulkDeleteIdsRef = useRef<string[]>([]);

  const [addLogOpen, setAddLogOpen] = useState(false);
  const [addLogType, setAddLogType] = useState<"call" | "email">("call");
  const [addLogPhone, setAddLogPhone] = useState("");
  const [addLogOrderRef, setAddLogOrderRef] = useState("");
  const [addLogUserName, setAddLogUserName] = useState("");
  const [addLogNote, setAddLogNote] = useState("");
  const [addLogConversation, setAddLogConversation] = useState("");
  const [addLogStatus, setAddLogStatus] = useState<"pending" | "verified">("pending");
  const [addLogAdmin, setAddLogAdmin] = useState(() => callHistoryAdminName());
  const [addLogSaving, setAddLogSaving] = useState(false);

  const orderIdTrim = orderIdFilter.trim();
  const linkedOrder = useMemo(
    () => resolveOrderByRef(orderIdTrim, state.buyOrders, state.sellOrders),
    [orderIdTrim, state.buyOrders, state.sellOrders],
  );
  const orderIdMatchSet = useMemo(() => {
    if (!orderIdTrim) return null;
    const ids = new Set<string>([orderIdTrim]);
    if (linkedOrder) {
      ids.add(linkedOrder.id);
      if (linkedOrder.orderId) ids.add(linkedOrder.orderId);
    }
    return ids;
  }, [orderIdTrim, linkedOrder]);

  const filteredEntries = useMemo(() => {
    let list = state.callHistory;
    if (orderIdMatchSet) list = list.filter((e) => e.orderId && orderIdMatchSet.has(e.orderId));
    if (typeFilter === "call") list = list.filter((e) => e.type === "call");
    if (typeFilter === "email") list = list.filter((e) => e.type === "email");
    const q = listSearch.trim().toLowerCase();
    if (q) {
      const qDigits = q.replace(/\D/g, "");
      list = list.filter((e) => {
        const textHay = [
          e.phoneNumber,
          e.userName,
          e.orderId,
          e.contextLabel,
          e.note,
          e.admin,
          ...(e.teamMembers ?? []),
          e.conversationScenario,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (qDigits.length >= 2) {
          return (
            e.normalizedPhone.includes(qDigits) ||
            textHay.includes(q) ||
            String(e.phoneNumber ?? "").replace(/\D/g, "").includes(qDigits)
          );
        }
        return textHay.includes(q);
      });
    }
    return list;
  }, [state.callHistory, listSearch, orderIdMatchSet, typeFilter]);

  const orderFilterLabel = useMemo(() => {
    if (!orderIdTrim) return "";
    return linkedOrder ? `${linkedOrder.orderId || linkedOrder.id}` : orderIdTrim;
  }, [orderIdTrim, linkedOrder]);

  const openAddContactLog = () => {
    const order =
      linkedOrder ?? resolveOrderByRef(addLogOrderRef, state.buyOrders, state.sellOrders);
    const user = order?.userId
      ? state.registryUsers.find((u) => u.id === order.userId)
      : undefined;
    const defaultType: "call" | "email" =
      typeFilter === "email" ? "email" : typeFilter === "call" ? "call" : "call";
    const phone =
      defaultType === "email"
        ? (order?.contactInfo?.email?.trim() ??
          user?.email?.trim() ??
          (listSearch.trim().includes("@") ? listSearch.trim() : ""))
        : (order?.contactInfo?.phone?.trim() ??
          user?.phone?.trim() ??
          (listSearch.trim() && !listSearch.includes("@") ? listSearch.trim() : ""));
    setAddLogType(defaultType);
    setAddLogPhone(phone);
    setAddLogOrderRef(order ? order.id : orderIdTrim);
    setAddLogUserName(
      order?.contactInfo?.name?.trim() ??
        (order?.userId ? getRegistryUserName(state.registryUsers, order.userId) : "") ??
        "",
    );
    setAddLogNote("");
    setAddLogConversation("");
    setAddLogStatus("pending");
    setAddLogAdmin(callHistoryAdminName());
    setAddLogOpen(true);
  };

  const handleAddContactSubmit = async () => {
    const order = resolveOrderByRef(addLogOrderRef, state.buyOrders, state.sellOrders);
    const user = order?.userId
      ? state.registryUsers.find((u) => u.id === order.userId)
      : undefined;
    let phone = addLogPhone.trim();
    if (!phone && addLogType === "email") {
      phone =
        user?.email?.trim() ??
        order?.contactInfo?.email?.trim() ??
        "";
    }
    if (!phone) {
      toast.error(addLogType === "email" ? "Email address is required" : "Phone number is required");
      return;
    }
    const admin = addLogAdmin.trim() || callHistoryAdminName();
    const userName =
      addLogUserName.trim() ||
      (order?.userId ? getRegistryUserName(state.registryUsers, order.userId) : "") ||
      "Contact";
    const orderMongoId = order?.id ?? (addLogOrderRef.trim() || undefined);
    setAddLogSaving(true);
    try {
      const created = await createCallHistory({
        phoneNumber: phone,
        orderId: orderMongoId,
        userId: order?.userId,
        userName,
        contextLabel: order
          ? `${order.orderId || order.id} (${userName})`
          : addLogOrderRef.trim() || undefined,
        note: addLogNote.trim() || (addLogType === "call" ? "Call logged" : "Email logged"),
        admin,
        teamMembers: [admin],
        conversationScenario: addLogConversation.trim(),
        contactMethod: addLogType === "email" ? "Email" : "Mobile",
        type: addLogType,
        status: addLogStatus,
      });
      const entry: CallHistoryEntry = {
        ...mapApiCallHistory(created),
        normalizedPhone: created.normalizedPhone || normalizePhone(phone),
      };
      dispatch({ type: "ADD_CALL_HISTORY", payload: entry });
      setTypeFilter(addLogType);
      if (orderMongoId && !orderIdTrim) setOrderIdFilter(orderMongoId);
      setAddLogOpen(false);
      toast.success("Contact log added", {
        description: "It will appear in this list and on the order Contact History.",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add contact log");
    } finally {
      setAddLogSaving(false);
    }
  };

  /** Only **call**-type entries count toward the "3+ calls" pending badge. */
  const callCountByOrderId = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of state.callHistory) {
      if (e.orderId && e.type === "call") map.set(e.orderId, (map.get(e.orderId) ?? 0) + 1);
    }
    return map;
  }, [state.callHistory]);

  useEffect(() => {
    const valid = new Set(filteredEntries.map((e) => e.id));
    setSelectedEntryIds((prev) => prev.filter((id) => valid.has(id)));
  }, [filteredEntries]);

  useEffect(() => {
    setListPage(1);
  }, [listSearch, orderIdTrim, typeFilter]);

  const sortedEntriesForView = useMemo(() => {
    return [...filteredEntries].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  }, [filteredEntries]);

  const totalListEntries = sortedEntriesForView.length;
  const totalListPages = Math.max(1, Math.ceil(totalListEntries / CALL_HISTORY_PAGE_SIZE));
  const safeListPage = Math.min(Math.max(1, listPage), totalListPages);

  useEffect(() => {
    if (listPage > totalListPages) setListPage(totalListPages);
  }, [listPage, totalListPages]);

  const pagedEntries = useMemo(() => {
    const start = (safeListPage - 1) * CALL_HISTORY_PAGE_SIZE;
    return sortedEntriesForView.slice(start, start + CALL_HISTORY_PAGE_SIZE);
  }, [sortedEntriesForView, safeListPage]);

  const listRangeStart = totalListEntries === 0 ? 0 : (safeListPage - 1) * CALL_HISTORY_PAGE_SIZE + 1;
  const listRangeEnd = Math.min(safeListPage * CALL_HISTORY_PAGE_SIZE, totalListEntries);
  const rawPhone = viewEntry?.phoneNumber || "";
  const phoneOnly = rawPhone.includes("·") ? rawPhone.split("·")[0].trim() : rawPhone;
  const emailOnly = rawPhone.includes("·") ? rawPhone.split("·")[1]?.trim() || "" : "";

  const pagedIds = useMemo(() => pagedEntries.map((e) => e.id), [pagedEntries]);
  const allPageSelected = pagedIds.length > 0 && pagedIds.every((id) => selectedEntryIds.includes(id));
  const somePageSelected = pagedIds.some((id) => selectedEntryIds.includes(id));

  const toggleEntrySelected = (id: string) => {
    setSelectedEntryIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAllOnPage = () => {
    if (pagedIds.length === 0) return;
    if (allPageSelected) {
      setSelectedEntryIds((prev) => prev.filter((id) => !pagedIds.includes(id)));
    } else {
      setSelectedEntryIds((prev) => [...new Set([...prev, ...pagedIds])]);
    }
  };

  const openBulkDeleteDialog = () => {
    const ids = [...new Set(selectedEntryIds)];
    if (ids.length === 0) return;
    pendingBulkDeleteIdsRef.current = ids;
    setBulkDeleteCount(ids.length);
    setBulkDeleteOpen(true);
  };

  const runBulkDelete = async () => {
    const ids = pendingBulkDeleteIdsRef.current;
    if (ids.length === 0) return;
    setBulkDeleting(true);
    try {
      const results = await Promise.allSettled(ids.map((id) => deleteCallHistory(id)));
      const removed: string[] = [];
      results.forEach((r, i) => {
        const id = ids[i];
        if (r.status === "fulfilled") {
          removed.push(id);
          dispatch({ type: "REMOVE_CALL_HISTORY", payload: id });
        }
      });
      setSelectedEntryIds((prev) => prev.filter((id) => !removed.includes(id)));
      const failed = ids.length - removed.length;
      if (removed.length === ids.length) {
        toast.success(`Deleted ${removed.length} contact log${removed.length === 1 ? "" : "s"}`);
      } else if (removed.length > 0) {
        toast.warning(`Deleted ${removed.length} of ${ids.length}`, {
          description: failed > 0 ? `${failed} could not be removed. Try again or delete individually.` : undefined,
        });
      } else {
        toast.error("Could not delete selected logs", { description: "Check your connection and try again." });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Bulk delete failed";
      toast.error("Bulk delete failed", { description: msg });
    } finally {
      setBulkDeleting(false);
      pendingBulkDeleteIdsRef.current = [];
      setBulkDeleteOpen(false);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors -ml-2 mb-2 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            onClick={onBack}
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Call history</h1>
          <p className="text-muted-foreground text-sm mt-1">
            {orderIdTrim ? (
              <span className="font-medium text-slate-800 dark:text-slate-200">
                Call history for order <span className="font-mono text-emerald-600 dark:text-emerald-400">{orderFilterLabel}</span>. Use <strong>Clear order filter</strong> below to search all contacts by phone.
              </span>
            ) : (
              <>All contacts (calls and emails) by phone number. Search by number to see history for a specific contact.</>
            )}
          </p>
        
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {orderIdTrim ? (
          <div className="flex-1 min-w-[200px] max-w-md text-sm text-slate-700 dark:text-slate-300 py-2 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/40">
            Showing calls for Order:{" "}
            <span className="font-mono font-medium text-slate-900 dark:text-slate-100">{orderFilterLabel || orderIdTrim}</span>
          </div>
        ) : null}
        <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={orderIdTrim ? "Search this order's logs…" : "Search phone, name, order, note…"}
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
              className="pl-9"
            />
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {(["all", "call", "email"] as const).map((t) => (
            <button
              key={t}
              type="button"
              className={cn(
                "px-3 py-1 text-xs font-medium rounded-full cursor-pointer capitalize transition-colors",
                typeFilter === t
                  ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                  : "border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800",
              )}
              onClick={() => setTypeFilter(t)}
            >
              {t === "all" ? "All" : t === "call" ? "Calls" : "Emails"}
            </button>
          ))}
          <button
            type="button"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-full bg-emerald-600 text-white hover:bg-emerald-700 transition-colors ml-0.5"
            onClick={openAddContactLog}
          >
            <Plus className="h-3.5 w-3.5" />
            Add contact log
          </button>
        </div>
        {orderIdTrim && linkedOrder && onOpenOrder ? (
          <button
            type="button"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
            onClick={() =>
              onOpenOrder(
                linkedOrder.id,
                state.buyOrders.some((o) => o.id === linkedOrder.id) ? "buy" : "sell",
              )
            }
          >
            Go to order
          </button>
        ) : null}
        {orderIdTrim ? (
          <button
            type="button"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            onClick={() => setOrderIdFilter("")}
          >
            Clear order filter
          </button>
        ) : null}
      </div>

      {filteredEntries.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200/80 bg-slate-50/60 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900/40">
          {selectedEntryIds.length > 0 ? (
            <button
              type="button"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md bg-red-600 hover:bg-red-700 text-white transition-colors disabled:opacity-50"
              disabled={bulkDeleting}
              onClick={openBulkDeleteDialog}
            >
              <Trash2 className="h-4 w-4" />
              Delete selected ({selectedEntryIds.length})
            </button>
          ) : null}
          {selectedEntryIds.length > 0 ? (
            <button
              type="button"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              disabled={bulkDeleting}
              onClick={() => setSelectedEntryIds([])}
            >
              Clear selection
            </button>
          ) : null}
          <span className="text-xs text-muted-foreground hidden sm:inline sm:ml-1">
            Select rows on any page, then delete in one step.
          </span>
        </div>
      ) : null}

      {/* Edit entry panel: conversation + call recording (inline on page, not modal) */}

      {filteredEntries.length === 0 ? (
        <Card className="border-slate-200 dark:border-slate-700">
          <CardContent className="py-12 text-center">
            <Phone className="h-12 w-12 mx-auto text-slate-400 mb-3" />
            <p className="text-muted-foreground">
              {listSearch.trim() || orderIdTrim
                ? "No entries match your search or filters."
                : "No call history yet. Use Add contact log above, or log from an order (Log call / Log email)."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-slate-200 dark:border-slate-700 overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10 pr-0">
                    <Checkbox
                      disabled={pagedIds.length === 0 || bulkDeleting}
                      checked={allPageSelected ? true : somePageSelected ? "indeterminate" : false}
                      onCheckedChange={() => toggleSelectAllOnPage()}
                      aria-label="Select all on this page"
                    />
                  </TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Order ID</TableHead>
                  <TableHead>User name</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Team member(s)</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Details (note)</TableHead>
                  <TableHead className="min-w-[200px]">Date & time</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedEntries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                      No entries on this page.
                    </TableCell>
                  </TableRow>
                ) : (
                  pagedEntries.map((ch) => (
                    <Fragment key={ch.id}>
                      <TableRow
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        onClick={() => setViewEntry(ch)}
                      >
                        <TableCell className="w-10 pr-0 align-middle" onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                            disabled={bulkDeleting}
                            checked={selectedEntryIds.includes(ch.id)}
                            onCheckedChange={() => toggleEntrySelected(ch.id)}
                            aria-label={`Select log ${ch.id.slice(-8)}`}
                          />
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="capitalize gap-1 font-normal">
                            {ch.type === "call" ? <Phone className="h-3 w-3" /> : <Mail className="h-3 w-3" />}
                            {ch.type}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-sm" onClick={(e) => e.stopPropagation()}>
                          {ch.orderId && onOpenOrder ? (
                            <button
                              type="button"
                              className="text-[#A855F7] hover:underline"
                              onClick={() => onOpenOrder(ch.orderId!, (state.buyOrders.some((o) => o.id === ch.orderId) ? "buy" : "sell"))}
                            >
                              {ch.contextLabel || ch.orderId}
                            </button>
                          ) : (
                            ch.contextLabel || ch.orderId || "—"
                          )}
                        </TableCell>
                        <TableCell>{ch.userName || state.registryUsers.find((u) => u.phone && normalizePhone(u.phone) === ch.normalizedPhone)?.name || "—"}</TableCell>
                        <TableCell className="font-mono text-sm">{callHistoryPhoneDisplay(ch.phoneNumber)}</TableCell>
                        <TableCell className="text-sm">{callHistoryTeamMemberDisplay(ch)}</TableCell>
                        <TableCell>
                          <Badge variant={ch.status === "verified" ? "default" : "secondary"} className="capitalize">
                            {ch.status === "verified" ? "Verified" : (ch.orderId && (callCountByOrderId.get(ch.orderId) ?? 0) >= 3 ? "Pending (3+ calls)" : "Pending")}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[180px] text-sm text-muted-foreground truncate" title={ch.note}>{ch.note || "—"}</TableCell>
                        <TableCell className="text-xs text-muted-foreground" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                            <span>
                              {new Date(ch.at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                            </span>
                            <button
                              type="button"
                              className="inline-flex items-center justify-center h-8 w-8 shrink-0 rounded-md text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                              onClick={async (e) => {
                                e.stopPropagation();
                                try {
                                  await deleteCallHistory(ch.id);
                                  dispatch({ type: "REMOVE_CALL_HISTORY", payload: ch.id });
                                  setSelectedEntryIds((prev) => prev.filter((id) => id !== ch.id));
                                  toast.success("Contact log deleted");
                                } catch {
                                  toast.error("Failed to delete contact log");
                                }
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </TableCell>
                      </TableRow>
                    </Fragment>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <CallHistoryListPagination
            totalListEntries={totalListEntries}
            listRangeStart={listRangeStart}
            listRangeEnd={listRangeEnd}
            safeListPage={safeListPage}
            totalListPages={totalListPages}
            setListPage={setListPage}
            className="px-4 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30"
          />
        </Card>
      )}

      <AlertDialog
        open={bulkDeleteOpen}
        onOpenChange={(open) => {
          if (!open) {
            if (!bulkDeleting) pendingBulkDeleteIdsRef.current = [];
            setBulkDeleteOpen(false);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {bulkDeleteCount} contact log{bulkDeleteCount === 1 ? "" : "s"}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the selected entries from call history. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              disabled={bulkDeleting}
              onClick={(e) => {
                e.preventDefault();
                void runBulkDelete();
              }}
            >
              {bulkDeleting ? "Deleting…" : `Delete ${bulkDeleteCount}`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>


      <Dialog
        open={!!viewEntry}
        onOpenChange={(open) => {
          if (!open) setViewEntry(null);
        }}
      >
        <DialogContent
          className="flex flex-col w-full max-w-lg p-0 gap-0 overflow-hidden max-h-[min(90vh,720px)]"
        >
          <div className="flex shrink-0 items-center justify-between px-5 py-3 border-b border-slate-200 dark:border-slate-700">
            <div className="flex items-center gap-2">
              {viewEntry?.type === "call" ? (
                <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center dark:bg-emerald-950/50">
                  <Phone className="h-4 w-4 text-emerald-600" />
                </div>
              ) : (
                <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center dark:bg-blue-950/50">
                  <Mail className="h-4 w-4 text-blue-600" />
                </div>
              )}
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {modalMode === "edit"
                    ? "Edit contact log"
                    : viewEntry?.type === "call"
                      ? "Call Details"
                      : "Email Details"}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {modalMode === "view" &&
                    viewEntry &&
                    new Date(viewEntry.at).toLocaleString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                </p>
              </div>
            </div>
          </div>

          <ScrollArea className="flex-1 min-h-0 max-h-[calc(min(90vh,720px)-8.5rem)]">
          <div className="px-5 py-3">
          {modalMode === "view" && viewEntry && (
            <div>
              <div className="px-5 pt-4 pb-3 border-b border-slate-200 dark:border-slate-700">
                <div className="space-y-2">
                  <div className="flex justify-between items-center gap-4">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide shrink-0 w-28">Order</p>
                  <p className="text-sm font-medium font-mono text-slate-900 dark:text-slate-100 text-right truncate">
                    {viewEntry.orderId || viewEntry.contextLabel || "—"}
                  </p>
                </div>
                  <div className="flex justify-between items-center gap-4">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide shrink-0 w-28">User</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 text-right">
                    {viewEntry.userName || "—"}
                  </p>
                </div>
                  <div className="flex justify-between items-center gap-4">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide shrink-0 w-28">Phone</p>
                  <p className="text-sm font-medium font-mono text-slate-900 dark:text-slate-100 text-right">
                    {phoneOnly || "—"}
                  </p>
                </div>
                {emailOnly && (
                    <div className="flex justify-between items-center gap-4">
                    <p className="text-xs text-muted-foreground uppercase tracking-wide shrink-0 w-28">Email</p>
                    <UserEmailLink
                      email={emailOnly}
                      className="text-sm font-medium text-slate-900 dark:text-slate-100 text-right"
                    />
                  </div>
                )}
                  <div className="flex justify-between items-center gap-4">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide shrink-0 w-28">Team Member</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 text-right">
                    {viewEntry.admin || "—"}
                  </p>
                </div>
                  <div className="flex justify-between items-center gap-4">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide shrink-0 w-28">Status</p>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                    viewEntry.status === "verified"
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-slate-100 text-slate-700"
                  }`}>
                    {viewEntry.status === "verified" ? "✓ Verified" : "Pending"}
                  </span>
                </div>
                  <div className="flex justify-between items-center gap-4">
                  <p className="text-xs text-muted-foreground uppercase tracking-wide shrink-0 w-28">Type</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 text-right capitalize">
                    {viewEntry.type || "—"}
                  </p>
                </div>
              </div>
              </div>

              <div className="space-y-4">
              <div className="border-t border-slate-200 dark:border-slate-700" />

              {viewEntry.note && (
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Note</p>
                  <p className="text-sm text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 rounded-md px-3 py-2 border border-slate-200 dark:border-slate-700">
                    {viewEntry.note}
                  </p>
                </div>
              )}

              {viewEntry.conversationScenario && (
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Conversation</p>
                  <div
                    className="w-full text-sm text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 rounded-md px-3 py-2 border border-slate-200 dark:border-slate-700 max-h-24 overflow-y-auto"
                    style={{
                      wordBreak: "break-all",
                      overflowWrap: "break-word",
                      whiteSpace: "normal",
                      overflowX: "hidden"
                    }}
                  >
                    {viewEntry.conversationScenario}
                  </div>
                </div>
              )}

              {viewEntry.callRecordingUrl && (
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Call Recording</p>
                  <div className="space-y-1">
                    <audio controls src={viewEntry.callRecordingUrl} className="w-full h-8" />
                    <a
                      href={viewEntry.callRecordingUrl}
                      download
                      className="text-xs text-emerald-600 hover:underline"
                    >
                      Download recording
                    </a>
                  </div>
                </div>
              )}

              {!viewEntry.note && !viewEntry.conversationScenario && !viewEntry.callRecordingUrl && (
                <p className="text-sm text-muted-foreground text-center py-2 italic">No additional details for this entry.</p>
              )}
              </div>
            </div>
          )}

          {modalMode === "edit" && viewEntry && (
            <div className="space-y-4">
              <p className="text-xs text-muted-foreground rounded-md border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/50">
                {[viewEntry.userName, phoneOnly, viewEntry.orderId || viewEntry.contextLabel, viewEntry.admin]
                  .filter(Boolean)
                  .join(" · ") || "Contact log"}
              </p>
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide mb-2">Status</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditStatus("pending")}
                    className={`px-4 py-1.5 text-sm font-medium rounded-md border transition-colors ${
                      editStatus === "pending"
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                    }`}
                  >Pending</button>
                  <button
                    type="button"
                    onClick={() => setEditStatus("verified")}
                    className={`px-4 py-1.5 text-sm font-medium rounded-md border transition-colors ${
                      editStatus === "verified"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                    }`}
                  >✓ Verified</button>
                </div>
                <p className="text-xs text-muted-foreground mt-1.5">
                  Set to Verified when contact is confirmed.
                </p>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-700" />

              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1.5">Details / Note</p>
                <textarea
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  rows={2}
                  placeholder="Add details about this contact..."
                  className="w-full text-sm rounded-md border border-slate-200 dark:border-slate-700 px-3 py-2 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500 resize-none"
                />
              </div>

              <div className="border-t border-slate-200 dark:border-slate-700" />

              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1.5">Conversation Scenario</p>
                <textarea
                  value={editConversation}
                  onChange={(e) => setEditConversation(e.target.value)}
                  rows={3}
                  placeholder="Chat-like summary or key points from the call/email..."
                  className="w-full text-sm rounded-md border border-slate-200 dark:border-slate-700 px-3 py-2 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500 resize-none font-mono"
                />
              </div>

              <div className="border-t border-slate-200 dark:border-slate-700" />

              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1.5">Call Recording</p>
                {editCallRecordingUrl && (
                  <div className="mb-2 space-y-1">
                    <audio controls src={editCallRecordingUrl} className="w-full h-8" />
                    <button
                      type="button"
                      onClick={() => setEditCallRecordingUrl("")}
                      className="text-xs text-red-500 hover:text-red-600"
                    >Remove recording</button>
                  </div>
                )}
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer transition-colors">
                  📎 Upload audio file
                  <input type="file" accept="audio/*" className="hidden" onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const { url } = await uploadFile(file, { module: "admin", category: "call-recordings", scope: "admin" });
                      setEditCallRecordingUrl(url);
                      toast.success("Recording uploaded");
                    } catch {
                      toast.error("Failed to upload recording");
                    }
                  }} />
                </label>
              </div>
            </div>
          )}
          </div>
          </ScrollArea>

          {modalMode === "view" && (
            <div className="flex shrink-0 items-center justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/50">
              <button
                type="button"
                className="inline-flex items-center px-3 py-1.5 text-sm font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
                onClick={() => setViewEntry(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="inline-flex items-center px-3 py-1.5 text-sm font-medium rounded-md bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
                onClick={() => {
                  if (viewEntry) {
                    setEditNote(viewEntry.note ?? "");
                    setEditConversation(viewEntry.conversationScenario ?? "");
                    setEditCallRecordingUrl(viewEntry.callRecordingUrl ?? "");
                    setEditStatus(viewEntry.status === "verified" ? "verified" : "pending");
                    setModalMode("edit");
                  }
                }}
              >
                Edit Entry
              </button>
            </div>
          )}

          {modalMode === "edit" && (
            <div className="flex shrink-0 items-center justify-between px-5 py-3 border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/50">
              <button
                type="button"
                onClick={() => setModalMode("view")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
              >← Back</button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    if (!viewEntry) return;
                    await deleteCallHistory(viewEntry.id);
                    setViewEntry(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md border border-red-200 bg-white text-red-600 hover:bg-red-50 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
                <button
                  type="button"
                  disabled={editSaving}
                  onClick={async () => {
                    if (!viewEntry) return;
                    setEditSaving(true);
                    try {
                      const updated = await updateCallHistory(viewEntry.id, {
                        note: editNote,
                        conversationScenario: editConversation,
                        callRecordingUrl: editCallRecordingUrl || undefined,
                        status: editStatus,
                      });
                      const mapped = mapApiCallHistory(updated);
                      dispatch({
                        type: "UPDATE_CALL_HISTORY",
                        payload: {
                          id: viewEntry.id,
                          updates: {
                            note: mapped.note,
                            conversationScenario: mapped.conversationScenario,
                            callRecordingUrl: mapped.callRecordingUrl,
                            status: mapped.status,
                            admin: mapped.admin,
                            teamMembers: mapped.teamMembers,
                            conversationHistory: mapped.conversationHistory,
                          },
                        },
                      });
                      toast.success("Contact log updated");
                      setViewEntry(null);
                      setModalMode("view");
                    } catch (err) {
                      toast.error((err as Error).message || "Failed to save");
                    } finally {
                      setEditSaving(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md bg-emerald-600 hover:bg-emerald-700 text-white transition-colors disabled:opacity-50"
                >
                  {editSaving ? "Saving..." : "Save"}
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={addLogOpen} onOpenChange={setAddLogOpen}>
        <DialogContent className="call-history-add-contact-dialog !flex w-[calc(100vw-1rem)] max-w-md flex-col gap-0 overflow-hidden p-0 sm:w-full max-h-[min(92dvh,calc(100vh-1rem))]">
          <DialogHeader className="shrink-0 space-y-0 border-b border-slate-200 px-3 py-2 pr-10 dark:border-slate-700">
            <DialogTitle className="text-base">Add contact log</DialogTitle>
            <DialogDescription className="text-left text-xs leading-snug">
              Call or email — saved to this list and order Contact History.
            </DialogDescription>
          </DialogHeader>
          <div className="call-history-add-contact-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-3 py-2">
            <div className="min-w-0 space-y-2">
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Type</Label>
                <div className="flex gap-1.5">
                  <BaseButton
                    type="button"
                    variant={addLogType === "call" ? "secondary" : "outline"}
                    size="sm"
                    className="gap-1.5"
                    onClick={() => setAddLogType("call")}
                  >
                    <Phone className="h-3.5 w-3.5" />
                    Call
                  </BaseButton>
                  <BaseButton
                    type="button"
                    variant={addLogType === "email" ? "secondary" : "outline"}
                    size="sm"
                    className="gap-1.5"
                    onClick={() => setAddLogType("email")}
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Email
                  </BaseButton>
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="add-log-contact" className="text-xs">
                  {addLogType === "email" ? "Email" : "Phone number"}
                </Label>
                <Input
                  id="add-log-contact"
                  value={addLogPhone}
                  onChange={(e) => setAddLogPhone(e.target.value)}
                  placeholder={addLogType === "email" ? "contact@example.com" : "+1 555 000 0000"}
                  className="h-8 w-full min-w-0 text-sm"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="add-log-order" className="text-xs">
                  Order ID (optional)
                </Label>
                <Input
                  id="add-log-order"
                  value={addLogOrderRef}
                  onChange={(e) => {
                    const ref = e.target.value;
                    setAddLogOrderRef(ref);
                    const o = resolveOrderByRef(ref, state.buyOrders, state.sellOrders);
                    if (o) {
                      const u = o.userId
                        ? state.registryUsers.find((ru) => ru.id === o.userId)
                        : undefined;
                      if (!addLogPhone.trim()) {
                        setAddLogPhone(
                          addLogType === "email"
                            ? (o.contactInfo?.email?.trim() ?? u?.email?.trim() ?? "")
                            : (o.contactInfo?.phone?.trim() ?? u?.phone?.trim() ?? ""),
                        );
                      }
                      if (!addLogUserName.trim()) {
                        setAddLogUserName(
                          o.contactInfo?.name?.trim() ??
                            (o.userId ? getRegistryUserName(state.registryUsers, o.userId) : "") ??
                            "",
                        );
                      }
                    }
                  }}
                  placeholder="MB-ORDER-… or internal order id"
                  className="h-8 w-full min-w-0 font-mono text-sm"
                />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="add-log-name" className="text-xs">
                    Contact name
                  </Label>
                  <Input
                    id="add-log-name"
                    value={addLogUserName}
                    onChange={(e) => setAddLogUserName(e.target.value)}
                    placeholder="Customer name"
                    className="h-8 w-full min-w-0 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="add-log-note" className="text-xs">
                    Note
                  </Label>
                  <Input
                    id="add-log-note"
                    value={addLogNote}
                    onChange={(e) => setAddLogNote(e.target.value)}
                    placeholder="Brief summary"
                    className="h-8 w-full min-w-0 text-sm"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="add-log-conversation" className="text-xs">
                  Conversation / details
                </Label>
                <Textarea
                  id="add-log-conversation"
                  value={addLogConversation}
                  onChange={(e) => setAddLogConversation(e.target.value)}
                  placeholder="What was discussed…"
                  rows={2}
                  className="min-h-[3.25rem] max-h-20 w-full min-w-0 resize-none py-1.5 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="add-log-status" className="text-xs">
                    Status
                  </Label>
                  <select
                    id="add-log-status"
                    value={addLogStatus}
                    onChange={(e) =>
                      setAddLogStatus(e.target.value === "verified" ? "verified" : "pending")
                    }
                    className="flex h-8 w-full min-w-0 rounded-md border border-input bg-transparent px-2 text-sm shadow-sm"
                  >
                    <option value="pending">Pending</option>
                    <option value="verified">Verified</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="add-log-admin" className="text-xs">
                    Team member
                  </Label>
                  <Input
                    id="add-log-admin"
                    value={addLogAdmin}
                    onChange={(e) => setAddLogAdmin(e.target.value)}
                    placeholder="Admin"
                    className="h-8 w-full min-w-0 text-sm"
                  />
                </div>
              </div>
            </div>
          </div>
          <DialogFooter className="shrink-0 gap-1.5 border-t border-slate-200 bg-slate-50/80 px-3 py-2 dark:border-slate-700 dark:bg-slate-900/50">
            <BaseButton type="button" variant="outline" size="sm" onClick={() => setAddLogOpen(false)}>
              Cancel
            </BaseButton>
            <BaseButton
              type="button"
              size="sm"
              className="bg-emerald-600 hover:bg-emerald-700"
              disabled={addLogSaving}
              onClick={handleAddContactSubmit}
            >
              {addLogSaving ? "Saving…" : "Add to history"}
            </BaseButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
