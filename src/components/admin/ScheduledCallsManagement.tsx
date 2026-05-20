import React, { useState, useEffect, useMemo } from "react";
import { Phone, Search, Clock, CheckCircle2, XCircle, RefreshCw, Mail, Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { StatusBadge } from "../ui/status-badge";
import {
  fetchScheduledCalls,
  updateScheduledCall,
  type ApiScheduledCall,
  type ApiScheduledCallContactEntry,
} from "../../lib/dashboardApi";
import { toast } from "sonner";

type StatusFilter = "all" | "pending" | "completed" | "cancelled" | "acknowledged";

export function ScheduledCallsManagement() {
  const [calls, setCalls] = useState<ApiScheduledCall[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [addContactCall, setAddContactCall] = useState<ApiScheduledCall | null>(null);
  const [addContactMethod, setAddContactMethod] = useState<"Mobile" | "Email">("Mobile");
  const [addContactNote, setAddContactNote] = useState("");
  const [addContactConversation, setAddContactConversation] = useState("");
  const [addContactAdmin, setAddContactAdmin] = useState("Admin");
  const [addContactSaving, setAddContactSaving] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadCalls = () => {
    setLoading(true);
    fetchScheduledCalls()
      .then(setCalls)
      .catch(() => toast.error("Failed to load scheduled calls"))
      .finally(() => setLoading(false));
  };

  useEffect(loadCalls, []);

  const handleStatusUpdate = async (id: string, status: string) => {
    try {
      await updateScheduledCall(id, { status });
      setCalls((prev) => prev.map((c) => (c.id === id ? { ...c, status } : c)));
      toast.success("Call updated", { description: `Status set to ${status}` });
    } catch {
      toast.error("Failed to update call");
    }
  };

  const handleVerify = async (call: ApiScheduledCall) => {
    try {
      await updateScheduledCall(call.id, { verified: true });
      setCalls((prev) => prev.map((c) => (c.id === call.id ? { ...c, verified: true, verifiedAt: new Date().toISOString() } : c)));
      toast.success("Verified", { description: "Contact details verified. Order will show Verified in Sell/Buy management." });
    } catch {
      toast.error("Failed to verify");
    }
  };

  const handleAddContactSubmit = async () => {
    if (!addContactCall) return;
    setAddContactSaving(true);
    try {
      const res = await updateScheduledCall(addContactCall.id, {
        contact: {
          contactMethod: addContactMethod,
          note: addContactNote,
          conversationScenario: addContactConversation,
          admin: addContactAdmin,
        },
      });
      const newEntry: ApiScheduledCallContactEntry = {
        at: new Date().toISOString(),
        contactMethod: addContactMethod,
        note: addContactNote,
        conversationScenario: addContactConversation,
        admin: addContactAdmin,
      };
      setCalls((prev) => prev.map((c) => (c.id === addContactCall.id ? { ...c, contactHistory: [...(c.contactHistory || []), newEntry] } : c)));
      toast.success("Contact logged", { description: "Added to history. It will show in Sell management → Order progress → Awaiting team contact." });
      setAddContactCall(null);
      setAddContactNote("");
      setAddContactConversation("");
    } catch {
      toast.error("Failed to add contact");
    } finally {
      setAddContactSaving(false);
    }
  };

  const filtered = useMemo(() => {
    return calls.filter((c) => {
      const matchStatus = statusFilter === "all" || (c.status || "pending") === statusFilter;
      if (!matchStatus) return false;
      if (!search.trim()) return true;
      const s = search.toLowerCase();
      return (
        c.id?.toLowerCase().includes(s) ||
        String(c.orderId || "").toLowerCase().includes(s) ||
        String(c.userId || "").toLowerCase().includes(s) ||
        String(c.reason || "").toLowerCase().includes(s) ||
        String(c.userName || "").toLowerCase().includes(s)
      );
    });
  }, [calls, search, statusFilter]);

  const statusCounts = useMemo(() => {
    const counts = { all: calls.length, pending: 0, completed: 0, cancelled: 0, acknowledged: 0 };
    calls.forEach((c) => {
      const st = (c.status || "pending") as keyof typeof counts;
      if (st in counts) counts[st]++;
    });
    return counts;
  }, [calls]);

  const formatDate = (val: unknown) => {
    if (!val) return "—";
    try {
      const d = new Date(val as string);
      return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) + " " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    } catch {
      return String(val);
    }
  };

  const statusFilters: { label: string; value: StatusFilter }[] = [
    { label: "All", value: "all" },
    { label: "Pending", value: "pending" },
    { label: "Completed", value: "completed" },
    { label: "Cancelled", value: "cancelled" },
    { label: "Acknowledged", value: "acknowledged" },
  ];

  const formatContactDate = (val: unknown) => {
    if (!val) return "—";
    try {
      const d = new Date(val as string);
      return d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    } catch {
      return String(val);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Phone className="w-6 h-6 text-emerald-600" />
            Scheduled Calls
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Manage and track scheduled call requests. Log each phone/email contact; history shows in Sell management → Order progress → Awaiting team contact.</p>
        </div>
        <Button variant="outline" size="sm" onClick={loadCalls} disabled={loading}>
          <RefreshCw className={`w-4 h-4 mr-1 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {statusFilters.map((f) => (
          <Card
            key={f.value}
            className={`cursor-pointer transition-all ${statusFilter === f.value ? "ring-2 ring-emerald-500" : "hover:shadow-md"}`}
            onClick={() => setStatusFilter(f.value)}
          >
            <CardContent className="p-4 text-center">
              <p className="text-2xl font-bold">{statusCounts[f.value]}</p>
              <p className="text-xs text-muted-foreground">{f.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Search calls..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8 h-9" />
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 text-center text-muted-foreground text-sm">Loading scheduled calls...</div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground text-sm">
              {calls.length === 0 ? "No scheduled calls yet" : "No calls match your filters"}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Order / User</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Date/Time</TableHead>
                  <TableHead>Contacts</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((call) => (
                  <React.Fragment key={call.id}>
                    <TableRow>
                      <TableCell className="font-mono text-xs">{call.id.slice(-8)}</TableCell>
                      <TableCell className="text-sm">
                        <div>{call.orderId && <span className="font-mono text-emerald-600">Order {String(call.orderId).slice(-8)}</span>}</div>
                        <div className="text-muted-foreground">{String(call.userName || call.userId || "—")}</div>
                      </TableCell>
                      <TableCell className="text-sm max-w-[200px] truncate">
                        {String(call.reason || "—")}
                      </TableCell>
                      <TableCell className="text-sm">{formatDate(call.date || call.scheduledAt || call.createdAt)}</TableCell>
                      <TableCell>
                        <span className="text-xs">{(call.contactHistory || []).length}</span>
                        {(call.contactHistory || []).length > 0 && (
                          <Button variant="ghost" size="sm" className="h-6 ml-1" onClick={() => setExpandedId(expandedId === call.id ? null : call.id)}>
                            {expandedId === call.id ? "Hide" : "View"}
                          </Button>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1 flex-wrap">
                          <StatusBadge status={call.status || "pending"} />
                          {call.verified && <Badge variant="outline" className="text-emerald-700 border-emerald-500 text-xs">Verified</Badge>}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm">Update</Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => { setAddContactCall(call); setAddContactNote(""); setAddContactConversation(""); }}>
                              <Plus className="w-4 h-4 mr-2" /> Add contact (phone/email)
                            </DropdownMenuItem>
                            {call.orderId && !call.verified && (
                              <DropdownMenuItem onClick={() => handleVerify(call)}>
                                <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600" /> Verify contact
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem onClick={() => handleStatusUpdate(call.id, "completed")}>
                              <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600" /> Mark Completed
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleStatusUpdate(call.id, "acknowledged")}>
                              <Clock className="w-4 h-4 mr-2 text-blue-600" /> Acknowledge
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleStatusUpdate(call.id, "cancelled")}>
                              <XCircle className="w-4 h-4 mr-2 text-red-600" /> Cancel
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                    {expandedId === call.id && (call.contactHistory || []).length > 0 && (
                      <TableRow>
                        <TableCell colSpan={7} className="bg-slate-50 dark:bg-slate-800/50 p-4">
                          <Label className="text-xs text-muted-foreground">Contact / chat history (old + new)</Label>
                          <ul className="mt-2 space-y-2">
                            {(call.contactHistory || []).map((entry, idx) => (
                              <li key={idx} className="rounded border border-slate-200 dark:border-slate-700 p-2 text-xs">
                                <div className="flex flex-wrap gap-x-2">
                                  <span>{entry.contactMethod}</span>
                                  <span className="text-muted-foreground">{entry.admin}</span>
                                  <span className="text-muted-foreground">{formatContactDate(entry.at)}</span>
                                </div>
                                {entry.note && <p className="mt-1">{entry.note}</p>}
                                {entry.conversationScenario && <pre className="mt-1 font-mono whitespace-pre-wrap text-muted-foreground">{entry.conversationScenario}</pre>}
                              </li>
                            ))}
                          </ul>
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Add contact dialog */}
      <Dialog open={!!addContactCall} onOpenChange={(open) => { if (!open) setAddContactCall(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Log contact (phone or email)</DialogTitle>
            <DialogDescription>Add this contact to history. It will show in Sell/Buy management → Order progress → Awaiting team contact. Old and new entries are kept.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>Contact method</Label>
              <div className="flex gap-2 mt-2">
                <Button type="button" variant={addContactMethod === "Mobile" ? "secondary" : "outline"} size="sm" className="gap-1.5" onClick={() => setAddContactMethod("Mobile")}>
                  <Phone className="h-3.5 w-3.5" /> Phone
                </Button>
                <Button type="button" variant={addContactMethod === "Email" ? "secondary" : "outline"} size="sm" className="gap-1.5" onClick={() => setAddContactMethod("Email")}>
                  <Mail className="h-3.5 w-3.5" /> Email
                </Button>
              </div>
            </div>
            <div>
              <Label>Details / note</Label>
              <Input value={addContactNote} onChange={(e) => setAddContactNote(e.target.value)} placeholder="Brief note" className="mt-2" />
            </div>
            <div>
              <Label>Conversation / chat content</Label>
              <Textarea value={addContactConversation} onChange={(e) => setAddContactConversation(e.target.value)} placeholder="What was discussed (e.g. amount, next steps)" rows={4} className="resize-none mt-2" />
            </div>
            <div>
              <Label>Team member (admin)</Label>
              <Input value={addContactAdmin} onChange={(e) => setAddContactAdmin(e.target.value)} placeholder="Admin" className="mt-2" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddContactCall(null)}>Cancel</Button>
            <Button className="bg-emerald-600 hover:bg-emerald-700" disabled={addContactSaving} onClick={handleAddContactSubmit}>
              {addContactSaving ? "Saving…" : "Add to history"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
