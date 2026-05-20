import { useMemo, useState } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "../ui/breadcrumb";
import { Button } from "../ui/button";
import { Card, CardContent } from "../ui/card";
import { Label } from "../ui/label";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { Badge } from "../ui/badge";
import { Separator } from "../ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import {
  Gem,
  Camera,
  ShieldCheck,
  History,
  Lock,
  AlertTriangle,
  Maximize2,
  ImageIcon,
  Plus,
  User,
  ExternalLink,
} from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import { format } from "date-fns";
import { toast } from "sonner";
import { useDashboardStore, type AppActivity } from "../../store/dashboardStore";
import { updateListing } from "../../lib/dashboardApi";
import type { MineralSubmission } from "../../types/sellSubmissions";

const AUDIT_ACTORS = ["System", "Admin", "Seller"] as const;

export interface SellSubmissionDetailPageProps {
  submissionId: string;
  onBack: () => void;
  onNavigateToAuditLog?: () => void;
}

function getStatusColor(status: string) {
  switch (status) {
    case "Approved":
    case "Sold":
    case "Settled":
      return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400";
    case "In Review":
      return "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400";
    case "Submitted":
      return "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400";
    case "Rejected":
      return "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400";
    default:
      return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400";
  }
}

export function SellSubmissionDetailPage({ submissionId, onBack, onNavigateToAuditLog }: SellSubmissionDetailPageProps) {
  const { state, dispatch } = useDashboardStore();
  const submission = useMemo(
    () => state.mineralSubmissions.find((s) => s.id === submissionId),
    [state.mineralSubmissions, submissionId]
  );
  const [newAuditAction, setNewAuditAction] = useState("");
  const [newAuditActor, setNewAuditActor] = useState<"System" | "Admin" | "Seller">("Admin");

  const handleUpdateSubmission = async (updates: Partial<MineralSubmission>) => {
    if (!submission) return;
    const current = state.mineralSubmissions.find((s) => s.id === submission.id);
    if (!current) return;
    const updated: MineralSubmission = { ...current, ...updates };
    if ("status" in updates && (updates.status === "Approved" || updates.status === "Rejected")) {
      updated.verificationSource = "manual";
      updated.lastVerifiedAt = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
      dispatch({
        type: "RECORD_VERIFICATION",
        payload: {
          id: `ver-${Date.now()}`,
          at: new Date().toISOString(),
          source: "manual",
          kind: "submission_review",
          entityId: current.id,
          entityType: "submission",
          result: updates.status === "Approved" ? "approved" : "rejected",
          label: `Submission ${updates.status}`,
          actor: "Admin",
        },
      });
    }
    try {
      const statusMap: Record<string, string> = { Approved: "approved", Rejected: "rejected", "In Review": "pending", Submitted: "draft", Sold: "sold", Settled: "settled" };
      const apiStatus = "status" in updates && updates.status ? statusMap[updates.status] ?? String(updates.status).toLowerCase() : undefined;
      const body: Record<string, unknown> = {};
      if (apiStatus) body.status = apiStatus;
      if ("quantity" in updates && updates.quantity != null) body.quantity = updates.quantity;
      if (Object.keys(body).length > 0) {
        await updateListing(current.id, body);
      }
    } catch {
      // Fallback: still update local state on API failure
    }
    dispatch({ type: "UPDATE_MINERAL_SUBMISSION", payload: updated });
  };

  if (!submission) {
    return (
      <div style={{ maxWidth: "912px", margin: "0 auto", padding: "24px" }} className="space-y-6">
        <Breadcrumb className="mb-2">
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <button type="button" onClick={onBack} className="text-xs font-medium text-muted-foreground hover:text-emerald-600 transition-colors">
                  Sell Management
                </button>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage className="text-xs font-medium text-slate-900 dark:text-white">{submissionId}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <Card className="border-none shadow-sm">
          <CardContent className="py-12 text-center text-muted-foreground">
            Submission not found. It may have been removed.
            <div className="mt-4">
              <Button variant="outline" onClick={onBack}>Back to Sell Management</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const selectedSubmission = submission;

  return (
    <div style={{ maxWidth: "912px", margin: "0 auto", padding: "24px" }} className="space-y-6">
      <Breadcrumb className="mb-2">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <button
                type="button"
                onClick={onBack}
                className="text-xs font-medium text-muted-foreground hover:text-emerald-600 transition-colors"
              >
                Sell Management
              </button>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage className="text-xs font-medium text-slate-900 dark:text-white">{selectedSubmission.id}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      {/* Title + colored quick status chips */}
      <div className="space-y-2">
        <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">{selectedSubmission.id}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className={`font-medium ${getStatusColor(selectedSubmission.status)}`}>
            Status: {selectedSubmission.status}
          </Badge>
          <Badge variant="outline" className="bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-900/20 dark:text-violet-300 dark:border-violet-800">
            Category: {selectedSubmission.mineralCategory || "—"}
          </Badge>
          <Badge variant="outline" className="bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-900/20 dark:text-cyan-300 dark:border-cyan-800">
            Seller: {selectedSubmission.sellerName || "—"}
          </Badge>
        </div>
      </div>

      <div className="space-y-8">
        {/* Seller & status – editable, same style as mineral section (dashboard ↔ app) */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <User className="h-5 w-5 text-slate-500" />
            <h3 className="font-semibold text-lg">Seller & status</h3>
          </div>
          <Card className="border-none shadow-sm">
            <CardContent className="p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground uppercase tracking-wider">Seller name</Label>
                  <Input
                    value={selectedSubmission.sellerName}
                    onChange={(e) => handleUpdateSubmission({ sellerName: e.target.value })}
                    placeholder="Seller name"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground uppercase tracking-wider">Seller ID</Label>
                  <Input
                    value={selectedSubmission.sellerId}
                    onChange={(e) => handleUpdateSubmission({ sellerId: e.target.value })}
                    placeholder="e.g. SEL-8821"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground uppercase tracking-wider">Seller company</Label>
                  <Input
                    value={selectedSubmission.sellerCompany}
                    onChange={(e) => handleUpdateSubmission({ sellerCompany: e.target.value })}
                    placeholder="Company name"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs text-muted-foreground uppercase tracking-wider">Status</Label>
                  <Select value={selectedSubmission.status} onValueChange={(val: MineralSubmission["status"]) => handleUpdateSubmission({ status: val })}>
                    <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Submitted">Submitted</SelectItem>
                      <SelectItem value="In Review">In Review</SelectItem>
                      <SelectItem value="Approved">Approved</SelectItem>
                      <SelectItem value="Rejected">Rejected</SelectItem>
                      <SelectItem value="Sold">Sold</SelectItem>
                      <SelectItem value="Settled">Settled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>
        </section>

        {/* 1. Mineral details (from app / dashboard) – read-only */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <Gem className="h-5 w-5 text-blue-500" />
            <h3 className="font-semibold text-lg">Mineral details</h3>
          </div>
          <Card className="border-none shadow-sm">
            <CardContent className="p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Mineral name</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {selectedSubmission.mineralName ?? selectedSubmission.mineralType ?? "—"}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Category</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {selectedSubmission.mineralCategory ?? "—"}
                  </p>
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Description</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 whitespace-pre-wrap">
                    {selectedSubmission.mineralDescription?.trim() || "—"}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Mineral type</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{selectedSubmission.mineralType || "—"}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Form</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{selectedSubmission.form?.trim() || "—"}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Quantity</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{selectedSubmission.quantity ?? 0}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Unit</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{selectedSubmission.unit || "—"}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Extraction year</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{selectedSubmission.extractionYear || "—"}</p>
                </div>
                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground uppercase tracking-wider">City</p>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{selectedSubmission.location.city || "—"}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground uppercase tracking-wider">Region</p>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{selectedSubmission.location.region || "—"}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground uppercase tracking-wider">Country</p>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{selectedSubmission.location.country || "—"}</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </section>

        {/* 2. Photo Evidence – read-only */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <Camera className="h-5 w-5 text-purple-500" />
            <h3 className="font-semibold text-lg">Photo Evidence</h3>
          </div>
          <Card className="border-none shadow-sm">
            <CardContent className="p-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                {selectedSubmission.photos.map((photo) => (
                  <div key={photo.id} className="relative aspect-video bg-slate-100 dark:bg-slate-800 rounded-md overflow-hidden border">
                    <img src={photo.url} alt="Mineral Evidence" className="w-full h-full object-cover" />
                    <div className="absolute top-2 right-2 bg-black/70 text-white text-[10px] px-2 py-0.5 rounded-full backdrop-blur-sm">
                      Score: {photo.qualityScore}%
                    </div>
                    {photo.flags.length > 0 && (
                      <div className="absolute bottom-2 left-2 flex flex-col gap-1">
                        {photo.flags.map((flag) => (
                          <Badge key={flag} variant="destructive" className="text-[10px] px-1.5 h-5 flex items-center gap-1">
                            <AlertTriangle className="h-3 w-3" /> {flag}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {selectedSubmission.photos.length === 0 && (
                  <div className="col-span-2 h-32 flex flex-col items-center justify-center text-muted-foreground bg-slate-50 dark:bg-slate-900 rounded-md border border-dashed">
                    <ImageIcon className="h-8 w-8 mb-2 opacity-50" />
                    <span>No photos available.</span>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </section>

        {/* 3. Verification Pipeline */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
            <ShieldCheck className="h-5 w-5 text-emerald-500" />
            <h3 className="font-semibold text-lg">Verification Pipeline</h3>
          </div>
          <Card className="border-none shadow-sm">
            <CardContent className="p-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>AI Confidence Score (0–100)</Label>
                  <div className="flex items-center gap-3">
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      className="w-24"
                      value={selectedSubmission.aiConfidenceScore === 0 ? "" : selectedSubmission.aiConfidenceScore}
                      onChange={(e) => handleUpdateSubmission({ aiConfidenceScore: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })}
                      placeholder="0"
                    />
                    <span className="text-muted-foreground">%</span>
                    <div className="flex-1 h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden min-w-[80px]">
                      <div
                        className={`h-full ${selectedSubmission.aiConfidenceScore > 80 ? "bg-emerald-500" : selectedSubmission.aiConfidenceScore > 50 ? "bg-amber-500" : "bg-slate-400"}`}
                        style={{ width: `${selectedSubmission.aiConfidenceScore}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
              <div className="space-y-2 col-span-2">
                <Label>Reviewer Notes</Label>
                <Textarea
                  placeholder="Add notes about this submission..."
                  value={selectedSubmission.reviewerNotes}
                  onChange={(e) => handleUpdateSubmission({ reviewerNotes: e.target.value })}
                  className="min-h-[80px]"
                />
              </div>
            </CardContent>
          </Card>
        </section>

        {/* 5. Audit & Activity Log – add entries (connected to main Audit & Activity Log) */}
        <section className="space-y-3 pb-8">
          <div className="flex flex-wrap items-center gap-2 text-slate-900 dark:text-slate-100">
            <History className="h-5 w-5 text-slate-500 shrink-0" />
            <h3 className="font-semibold text-lg">Audit & Activity Log</h3>
            {onNavigateToAuditLog && (
              <button
                type="button"
                onClick={onNavigateToAuditLog}
                className="text-sm font-medium text-[#A855F7] hover:underline inline-flex items-center gap-1"
              >
                View in Audit & Activity Log
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <p className="text-muted-foreground text-sm">Entries here also appear in the main Audit & Activity Log.</p>
          <Card className="border border-slate-200 dark:border-slate-700 shadow-sm">
            <CardContent className="p-4 space-y-4">
              <div className="flex flex-wrap gap-2 items-end">
                <div className="flex-1 min-w-[200px] space-y-2">
                  <Label className="text-xs text-muted-foreground">Add audit entry</Label>
                  <Input
                    value={newAuditAction}
                    onChange={(e) => setNewAuditAction(e.target.value)}
                    placeholder="e.g. Price updated, Document received"
                  />
                </div>
                <div className="w-32 space-y-2">
                  <Label className="text-xs text-muted-foreground">Actor</Label>
                  <Select value={newAuditActor} onValueChange={(v) => setNewAuditActor(v as "System" | "Admin" | "Seller")}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {AUDIT_ACTORS.map((a) => (
                        <SelectItem key={a} value={a}>{a}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const action = newAuditAction.trim();
                    if (!action) {
                      toast.error("Enter an action", { description: "e.g. Price updated, Document received" });
                      return;
                    }
                    const newEntry = {
                      id: `log-${Date.now()}`,
                      timestamp: new Date(),
                      action,
                      actor: newAuditActor,
                      immutable: false,
                    };
                    const currentLog = selectedSubmission.auditLog ?? [];
                    handleUpdateSubmission({ auditLog: [...currentLog, newEntry] });
                    const activityUserId = newAuditActor === "Seller" ? selectedSubmission.sellerId : newAuditActor === "Admin" ? "1" : "system";
                    const appActivity: AppActivity = {
                      id: `submission-audit-${Date.now()}`,
                      userId: activityUserId,
                      type: "submission_audit",
                      description: action,
                      at: newEntry.timestamp.toISOString(),
                      metadata: { submissionId: selectedSubmission.id },
                    };
                    dispatch({ type: "ADD_APP_ACTIVITY", payload: appActivity });
                    setNewAuditAction("");
                    toast.success("Audit entry added", { description: action });
                  }}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add
                </Button>
              </div>
              <Separator />
              <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50 dark:bg-slate-900/50">
                      <TableHead className="font-semibold">Time</TableHead>
                      <TableHead className="font-semibold">Actor</TableHead>
                      <TableHead className="font-semibold">Description</TableHead>
                      <TableHead className="w-8" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(selectedSubmission.auditLog ?? []).map((log) => (
                      <TableRow key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/30">
                        <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                          {format(log.timestamp, "MMM d, yyyy HH:mm")}
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="font-normal">
                            {log.actor}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-medium">{log.action}</TableCell>
                        <TableCell>
                          {log.immutable && <Lock className="h-3 w-3 text-slate-400 shrink-0" />}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {(selectedSubmission.auditLog ?? []).length === 0 && (
                <p className="text-sm text-muted-foreground py-6 text-center">No audit entries yet. Add one above.</p>
              )}
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}
