import { useState, useEffect, useMemo, useRef } from "react";
import { UserX, Search, CheckCircle2, XCircle, RefreshCw, AlertTriangle, Clock, Trash2 } from "lucide-react";
import { Card, CardContent } from "../ui/card";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Input } from "../ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "../ui/alert-dialog";
import { StatusBadge } from "../ui/status-badge";
import {
  fetchAccountDeletions,
  fetchAccountDeletionMetrics,
  updateAccountDeletion,
  deleteUser,
  type ApiAccountDeletion,
  type ApiAccountDeletionMetrics,
} from "../../lib/dashboardApi";
import { toast } from "sonner";

type StatusFilter = "all" | "pending" | "approved" | "rejected";

export function AccountDeletionsManagement() {
  const [deletions, setDeletions] = useState<ApiAccountDeletion[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [confirmAction, setConfirmAction] = useState<{ id: string; status: string } | null>(null);
  const [deleteUserTarget, setDeleteUserTarget] = useState<{ userId: string; userName: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkTargetCount, setBulkTargetCount] = useState(0);
  /** Radix AlertDialog can close and clear state before async delete runs — keep a stable copy. */
  const pendingDeleteRef = useRef<{ userId: string; userName: string } | null>(null);
  const pendingBulkUserIdsRef = useRef<string[]>([]);

  const [metrics, setMetrics] = useState<ApiAccountDeletionMetrics | null>(null);

  const loadDeletions = () => {
    setLoading(true);
    Promise.all([fetchAccountDeletions(), fetchAccountDeletionMetrics().catch(() => null)])
      .then(([d, m]) => {
        if (Array.isArray(d)) setDeletions(d);
        if (m && typeof m === "object") setMetrics(m);
      })
      .catch(() => toast.error("Failed to load account deletion requests"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDeletions();
  }, []);

  useEffect(() => {
    setSelectedUserIds((prev) => prev.filter((uid) => deletions.some((d) => String(d.userId || "").trim() === uid)));
  }, [deletions]);

  const handleAction = async () => {
    if (!confirmAction) return;
    try {
      const res = await updateAccountDeletion(confirmAction.id, { status: confirmAction.status });
      const updated = res.deletion;
      setDeletions((prev) =>
        prev.map((d) =>
          d.id === confirmAction.id
            ? updated
              ? { ...d, ...updated }
              : { ...d, status: confirmAction.status }
            : d
        )
      );
      fetchAccountDeletionMetrics()
        .then((m) => m && setMetrics(m))
        .catch(() => {});
      toast.success("Request updated", {
        description: `Account deletion ${confirmAction.status === "approved" ? "approved" : "rejected"}.`,
      });
    } catch {
      toast.error("Failed to update request");
    } finally {
      setConfirmAction(null);
    }
  };

  const handleDeleteUser = async () => {
    const target = pendingDeleteRef.current ?? deleteUserTarget;
    const userId = target?.userId?.trim();
    if (!userId) return;
    setDeleting(true);
    try {
      await deleteUser(userId);
      setDeletions((prev) => prev.filter((d) => String(d.userId || "").trim() !== userId));
      fetchAccountDeletionMetrics()
        .then((m) => m && setMetrics(m))
        .catch(() => {});
      toast.success("User deleted", {
        description: "The user and their data have been permanently removed.",
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to delete user";
      toast.error("Failed to delete user", { description: msg });
    } finally {
      setDeleting(false);
      pendingDeleteRef.current = null;
      setDeleteUserTarget(null);
      setSelectedUserIds((prev) => prev.filter((id) => id !== userId));
    }
  };

  const filtered = useMemo(() => {
    return deletions.filter((d) => {
      const st = (d.status || "pending") as string;
      const matchStatus = statusFilter === "all" || st === statusFilter;
      if (!matchStatus) return false;
      if (!search.trim()) return true;
      const s = search.toLowerCase();
      return (
        d.id?.toLowerCase().includes(s) ||
        String(d.userId || "").toLowerCase().includes(s) ||
        String(d.reason || "").toLowerCase().includes(s) ||
        String(d.userName || d.userEmail || "").toLowerCase().includes(s)
      );
    });
  }, [deletions, search, statusFilter]);

  const filteredUserIds = useMemo(() => {
    const ids = filtered
      .map((d) => String(d.userId || "").trim())
      .filter(Boolean);
    return [...new Set(ids)];
  }, [filtered]);

  const toggleUserIdSelected = (userId: string) => {
    setSelectedUserIds((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]));
  };

  const toggleSelectAllVisible = () => {
    if (filteredUserIds.length === 0) return;
    const allSelected = filteredUserIds.every((id) => selectedUserIds.includes(id));
    if (allSelected) {
      setSelectedUserIds((prev) => prev.filter((id) => !filteredUserIds.includes(id)));
    } else {
      setSelectedUserIds((prev) => [...new Set([...prev, ...filteredUserIds])]);
    }
  };

  const handleBulkDelete = async () => {
    const ids = pendingBulkUserIdsRef.current.length
      ? pendingBulkUserIdsRef.current
      : [...new Set(selectedUserIds)];
    const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
    if (unique.length === 0) return;
    setDeleting(true);
    const removed = new Set<string>();
    const errors: string[] = [];
    try {
      const results = await Promise.allSettled(unique.map((userId) => deleteUser(userId)));
      results.forEach((r, i) => {
        const uid = unique[i];
        if (r.status === "fulfilled") removed.add(uid);
        else errors.push(`${uid.slice(-8)}: ${r.reason instanceof Error ? r.reason.message : "Failed"}`);
      });
      if (removed.size > 0) {
        setDeletions((prev) => prev.filter((d) => !removed.has(String(d.userId || "").trim())));
        setSelectedUserIds((prev) => prev.filter((id) => !removed.has(id)));
      }
      if (removed.size === unique.length) {
        toast.success(`${removed.size} user(s) deleted`, {
          description: "Selected accounts and their data have been permanently removed.",
        });
      } else if (removed.size > 0) {
        toast.warning(`Deleted ${removed.size} of ${unique.length}`, {
          description: errors.slice(0, 3).join(" · ") + (errors.length > 3 ? " …" : ""),
        });
      } else {
        toast.error("Bulk delete failed", {
          description: errors.slice(0, 3).join(" · ") || "No users could be deleted.",
        });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Bulk delete failed";
      toast.error("Bulk delete failed", { description: msg });
    } finally {
      setDeleting(false);
      pendingBulkUserIdsRef.current = [];
      setBulkDeleteOpen(false);
    }
  };

  const openBulkDeleteDialog = () => {
    const ids = [...new Set(selectedUserIds.map((x) => x.trim()).filter(Boolean))];
    if (ids.length === 0) return;
    pendingBulkUserIdsRef.current = ids;
    setBulkTargetCount(ids.length);
    setBulkDeleteOpen(true);
  };

  const allVisibleSelected =
    filteredUserIds.length > 0 && filteredUserIds.every((id) => selectedUserIds.includes(id));
  const someVisibleSelected = filteredUserIds.some((id) => selectedUserIds.includes(id));

  const statusCounts = useMemo(() => {
    if (metrics) {
      return {
        all: metrics.all,
        pending: metrics.pending,
        approved: metrics.approved,
        rejected: metrics.rejected,
      };
    }
    const counts = { all: deletions.length, pending: 0, approved: 0, rejected: 0 };
    deletions.forEach((d) => {
      const st = (d.status || "pending") as keyof typeof counts;
      if (st in counts) counts[st]++;
    });
    return counts;
  }, [deletions, metrics]);

  const formatDate = (val: unknown) => {
    if (!val) return "—";
    try {
      const d = new Date(val as string);
      return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) + " " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    } catch {
      return String(val);
    }
  };

  const statusFilters: { label: string; value: StatusFilter; icon: typeof AlertTriangle }[] = [
    { label: "All", value: "all", icon: Clock },
    { label: "Pending", value: "pending", icon: AlertTriangle },
    { label: "Approved", value: "approved", icon: CheckCircle2 },
    { label: "Rejected", value: "rejected", icon: XCircle },
  ];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <UserX className="w-6 h-6 text-red-500" />
            Account Deletion Requests
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Review and process user account deletion requests</p>
        </div>
        <Button variant="outline" size="sm" onClick={loadDeletions} disabled={loading}>
          <RefreshCw className={`w-4 h-4 mr-1 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {statusFilters.map((f) => (
          <Card
            key={f.value}
            className={`cursor-pointer transition-all ${statusFilter === f.value ? "ring-2 ring-emerald-500" : "hover:shadow-md"}`}
            onClick={() => setStatusFilter(f.value)}
          >
            <CardContent className="p-4 flex items-center gap-3">
              <f.icon className={`w-5 h-5 ${
                f.value === "pending" ? "text-amber-500" : f.value === "approved" ? "text-emerald-500" : f.value === "rejected" ? "text-red-500" : "text-muted-foreground"
              }`} />
              <div>
                <p className="text-2xl font-bold">{statusCounts[f.value]}</p>
                <p className="text-xs text-muted-foreground">{f.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Search requests..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8 h-9" />
      </div>

      {!loading && filtered.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={selectedUserIds.length === 0 || deleting}
            onClick={openBulkDeleteDialog}
          >
            <Trash2 className="w-4 h-4 mr-2" />
            Delete selected ({selectedUserIds.length})
          </Button>
          {selectedUserIds.length > 0 ? (
            <Button type="button" variant="ghost" size="sm" disabled={deleting} onClick={() => setSelectedUserIds([])}>
              Clear selection
            </Button>
          ) : null}
        </div>
      ) : null}

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 text-center text-muted-foreground text-sm">Loading deletion requests...</div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground text-sm">
              {deletions.length === 0 ? "No account deletion requests" : "No requests match your filters"}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10 pr-0">
                    <Checkbox
                      disabled={filteredUserIds.length === 0 || deleting}
                      checked={
                        allVisibleSelected ? true : someVisibleSelected ? "indeterminate" : false
                      }
                      onCheckedChange={() => toggleSelectAllVisible()}
                      aria-label="Select all visible rows"
                    />
                  </TableHead>
                  <TableHead>ID</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Requested</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((del) => {
                  const isPending = (del.status || "pending") === "pending";
                  const rowUserId = String(del.userId || "").trim();
                  const rowSelected = rowUserId.length > 0 && selectedUserIds.includes(rowUserId);
                  return (
                    <TableRow key={del.id}>
                      <TableCell className="w-10 pr-0 align-middle">
                        <Checkbox
                          disabled={!rowUserId || deleting}
                          checked={rowSelected}
                          onCheckedChange={() => rowUserId && toggleUserIdSelected(rowUserId)}
                          aria-label={`Select ${String(del.userName || del.userEmail || "user")}`}
                        />
                      </TableCell>
                      <TableCell className="font-mono text-xs">{del.id.slice(-8)}</TableCell>
                      <TableCell className="text-sm">
                        <div>
                          <p className="font-medium">{String(del.userName || del.userEmail || "—")}</p>
                          {del.userId && <p className="text-xs text-muted-foreground">{String(del.userId).slice(-8)}</p>}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm max-w-[250px] truncate">{String(del.reason || "No reason provided")}</TableCell>
                      <TableCell className="text-sm">{formatDate(del.createdAt)}</TableCell>
                      <TableCell>
                        <StatusBadge status={del.status || "pending"} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex gap-1 justify-end flex-wrap">
                          {isPending && (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                className="text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                                onClick={() => setConfirmAction({ id: del.id, status: "approved" })}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Approve
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                className="text-red-600 border-red-200 hover:bg-red-50"
                                onClick={() => setConfirmAction({ id: del.id, status: "rejected" })}
                              >
                                <XCircle className="w-3.5 h-3.5 mr-1" /> Reject
                              </Button>
                            </>
                          )}
                          {del.userId && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                              onClick={() => {
                                const uid = String(del.userId || "").trim();
                                const payload = { userId: uid, userName: String(del.userName || del.userEmail || "this user") };
                                pendingDeleteRef.current = payload;
                                setDeleteUserTarget(payload);
                              }}
                            >
                              <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete
                            </Button>
                          )}
                          {!isPending && !del.userId && (
                            <span className="text-xs text-muted-foreground">Processed</span>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Approve / Reject confirmation dialog */}
      <AlertDialog open={!!confirmAction} onOpenChange={(open) => !open && setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction?.status === "approved" ? "Approve Account Deletion?" : "Reject Deletion Request?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction?.status === "approved"
                ? "This will mark the account for deletion. The user's data will be scheduled for removal. This action cannot be undone."
                : "This will reject the deletion request. The user's account will remain active."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleAction}
              className={confirmAction?.status === "approved" ? "bg-red-600 hover:bg-red-700" : "bg-emerald-600 hover:bg-emerald-700"}
            >
              {confirmAction?.status === "approved" ? "Approve Deletion" : "Reject Request"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk delete confirmation */}
      <AlertDialog
        open={bulkDeleteOpen}
        onOpenChange={(open) => {
          if (!open) {
            if (!deleting) pendingBulkUserIdsRef.current = [];
            setBulkDeleteOpen(false);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Permanently delete {bulkTargetCount} user(s)?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove each selected account and their data (profiles, addresses, orders, KYC, etc.).
              This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleBulkDelete();
              }}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700"
            >
              {deleting ? "Deleting…" : `Delete ${bulkTargetCount} user(s)`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete user confirmation dialog */}
      <AlertDialog
        open={!!deleteUserTarget}
        onOpenChange={(open) => {
          if (!open) {
            if (!deleting) pendingDeleteRef.current = null;
            setDeleteUserTarget(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Permanently delete this user?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete {deleteUserTarget?.userName} and all their data (profile, addresses, orders, KYC, etc.). This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleDeleteUser();
              }}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700"
            >
              {deleting ? "Deleting…" : "Delete user"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
