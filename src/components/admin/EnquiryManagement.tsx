import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { 
  Search, 
  MessageSquare,
  Paperclip,
  Send,
  MoreHorizontal,
  Archive,
  Phone,
  MessageCircle,
  Lock,
} from "lucide-react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Avatar, AvatarFallback } from "../ui/avatar";
import { ScrollArea } from "../ui/scroll-area";
import { Textarea } from "../ui/textarea";
import { StatusBadge } from "../ui/status-badge";
import { useDashboardStore, getRegistryUserName } from "../../store/dashboardStore";
import { toast } from "sonner";
import {
  fetchChatConversations,
  fetchChatMessages,
  sendChatMessage,
  updateCallback,
  updateSupportRequest,
  fetchOrder,
  type ApiCallback,
  type ApiSupportRequest,
  type ApiChatConversation,
  type ApiChatMessage,
} from "../../lib/dashboardApi";
import { findOrderByHint } from "../../lib/resolveOrder";

export interface EnquirySupportManagementProps {
  initialUserId?: string;
  initialOrderId?: string;
  onNavigateToCallHistory?: (params: { orderId?: string; phone?: string }) => void;
  /** When "chats", open User Chats tab and auto-select the conversation for initialUserId (if any). */
  initialOpenTab?: "tickets" | "chats";
}

type TicketFilter = "all" | "Open" | "Resolved" | "Callback";
const CHAT_POLL_INTERVAL_MS = 3000;

function apiTicketToEnquiry(t: ApiCallback | ApiSupportRequest): import("../../store/dashboardStore").Enquiry {
  return {
    id: t.id,
    userId: t.userId,
    userPhone: (t as ApiCallback).userPhone,
    callHistoryId: (t as ApiCallback).callHistoryId,
    orderId: t.orderId || "",
    subject: t.subject || "Support ticket",
    preview: t.preview || "—",
    status: t.status === "Resolved" ? "Resolved" : t.status === "In Progress" ? "In Progress" : "Open",
    priority: t.type === "Callback" ? "High" : "Medium",
    time: (t as { time?: string }).time || "—",
    type: t.type || "Support",
    replies: Array.isArray(t.replies) ? t.replies : [],
  };
}

async function persistEnquiryUpdate(
  enquiry: import("../../store/dashboardStore").Enquiry,
  body: { status?: string; replies?: { admin: string; text: string; at: string }[] },
) {
  if (enquiry.type === "Callback") {
    return updateCallback(enquiry.id, body);
  }
  return updateSupportRequest(enquiry.id, body);
}

export function EnquirySupportManagement({
  initialUserId,
  initialOrderId,
  onNavigateToCallHistory,
  initialOpenTab,
}: EnquirySupportManagementProps = {}) {
  const { state, dispatch } = useDashboardStore();
  const [activeTab, setActiveTab] = useState<"tickets" | "chats">(initialOpenTab === "chats" ? "chats" : "tickets");

  useEffect(() => {
    if (initialOpenTab === "chats") setActiveTab("chats");
  }, [initialOpenTab]);
  const [selectedTicket, setSelectedTicket] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replySending, setReplySending] = useState(false);
  const [orderNavLoading, setOrderNavLoading] = useState(false);
  const [typeFilter, setTypeFilter] = useState<TicketFilter>("all");

  // User Chats state
  const [conversations, setConversations] = useState<ApiChatConversation[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [messages, setMessages] = useState<ApiChatMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [chatReplyText, setChatReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!initialUserId) return;
    if (initialOpenTab === "chats") return; // handled below for User Chats
    const first = state.enquiries.find((e) => e.userId === initialUserId);
    if (first) setSelectedTicket(first.id);
  }, [initialUserId, initialOpenTab, state.enquiries]);

  // When opening from User Management "Open chat with user": select this user's chat (by matching order userId)
  const orderUserId = useCallback((orderId: string) => {
    const buy = state.buyOrders.find((o) => o.id === orderId);
    if (buy?.userId) return buy.userId;
    const sell = state.sellOrders.find((o) => o.id === orderId);
    return sell?.userId;
  }, [state.buyOrders, state.sellOrders]);

  useEffect(() => {
    if (initialOpenTab !== "chats" || !initialUserId || conversations.length === 0) return;
    const forUser = conversations.find((c) => orderUserId(c.orderId) === initialUserId);
    if (forUser) setSelectedOrderId(forUser.orderId);
  }, [initialOpenTab, initialUserId, conversations, orderUserId]);

  useEffect(() => {
    if (initialOrderId) {
      setActiveTab("chats");
      setSelectedOrderId(initialOrderId);
    }
  }, [initialOrderId, setActiveTab, setSelectedOrderId]);

  const filteredChats = useMemo(() => {
    const baseChats = selectedOrderId
      ? conversations.filter((c) => c.orderId === selectedOrderId)
      : conversations;
    const query = searchQuery.trim().toLowerCase();
    if (!query) return baseChats;
    return baseChats.filter((c) => {
      const orderIdMatch = c.orderId.toLowerCase().includes(query);
      const lastSenderMatch = (c.lastSender || "").toLowerCase().includes(query);
      const lastTextMatch = (c.lastText || "").toLowerCase().includes(query);
      const linkedUserIdMatch = (orderUserId(c.orderId) || "").toLowerCase().includes(query);
      return orderIdMatch || lastSenderMatch || lastTextMatch || linkedUserIdMatch;
    });
  }, [selectedOrderId, conversations, searchQuery, orderUserId]);

  // Load chat conversations when User Chats tab is active
  const loadConversations = useCallback(async () => {
    if (activeTab !== "chats") return;
    setConversationsLoading(true);
    try {
      const list = await fetchChatConversations();
      setConversations(list);
    } catch {
      toast.error("Failed to load user chats");
    } finally {
      setConversationsLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  // Load messages for selected chat + poll for real-time updates (app → dashboard and dashboard → app)
  const loadMessages = useCallback(async (orderId: string) => {
    try {
      const list = await fetchChatMessages(orderId);
      setMessages(list);
    } catch {
      toast.error("Failed to load messages");
    }
  }, []);

  useEffect(() => {
    if (activeTab !== "chats" || !selectedOrderId) {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
      setMessages([]);
      return;
    }
    setMessagesLoading(true);
    loadMessages(selectedOrderId).finally(() => setMessagesLoading(false));
    pollRef.current = setInterval(() => {
      loadMessages(selectedOrderId);
    }, CHAT_POLL_INTERVAL_MS);
    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [activeTab, selectedOrderId, loadMessages]);

  const handleSendChatReply = async () => {
    if (!selectedOrderId || !chatReplyText.trim() || sending) return;
    const text = chatReplyText.trim();
    setChatReplyText("");
    setSending(true);
    try {
      const newMsg = await sendChatMessage(selectedOrderId, text);
      setMessages((prev) => [...prev, { ...newMsg, createdAt: new Date(newMsg.createdAt).toISOString() }]);
      toast.success("Reply sent", { description: "User will see your message in the app." });
    } catch {
      toast.error("Failed to send reply");
      setChatReplyText(text);
    } finally {
      setSending(false);
    }
  };

  const selectedEnquiry = useMemo(
    () => (selectedTicket ? state.enquiries.find((e) => e.id === selectedTicket) : null),
    [state.enquiries, selectedTicket]
  );

  const handleGoToOrderAndLogCall = useCallback(async () => {
    if (!selectedEnquiry) return;
    if (!onNavigateToCallHistory) {
      toast.error("Navigation unavailable");
      return;
    }

    const rawOrderId = (selectedEnquiry.orderId || "").trim();
    const isHelpSupport = !rawOrderId || rawOrderId === "help-support";

    if (isHelpSupport) {
      const registryPhone = selectedEnquiry.userId
        ? state.registryUsers.find((u) => u.id === selectedEnquiry.userId)?.phone?.trim()
        : "";
      const phone = (selectedEnquiry.userPhone || registryPhone || "").trim();
      if (!phone) {
        toast.error("Cannot log call", { description: "No phone number on this help request." });
        return;
      }
      onNavigateToCallHistory({ phone });
      return;
    }

    let order = findOrderByHint(rawOrderId, state.buyOrders, state.sellOrders);
    if (!order && /^[a-f0-9]{24}$/i.test(rawOrderId)) {
      setOrderNavLoading(true);
      try {
        const apiOrder = await fetchOrder(rawOrderId);
        onNavigateToCallHistory({ orderId: apiOrder.id });
      } catch {
        toast.error("Order not found", { description: "Could not load this order from the server." });
      } finally {
        setOrderNavLoading(false);
      }
      return;
    }

    if (!order) {
      toast.error("Order not found", { description: "Refresh the dashboard or verify the order still exists." });
      return;
    }

    onNavigateToCallHistory({ orderId: order.id });
  }, [selectedEnquiry, state.buyOrders, state.sellOrders, state.registryUsers, onNavigateToCallHistory]);

  const callbackCount = useMemo(
    () => state.enquiries.filter((e) => e.type === "Callback" && e.status !== "Resolved").length,
    [state.enquiries]
  );

  const tickets = useMemo(
    () =>
      state.enquiries
        .filter((e) => {
          if (typeFilter === "all") return true;
          if (typeFilter === "Callback") return e.type === "Callback";
          return e.status === typeFilter;
        })
        .map((e) => ({
          id: e.id,
          user: getRegistryUserName(state.registryUsers, e.userId) || "—",
          subject: e.subject,
          preview: e.preview,
          status: e.status,
          priority: e.priority,
          time: e.time,
          type: e.type,
        })),
    [state.enquiries, state.registryUsers, typeFilter]
  );

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col bg-slate-50 dark:bg-slate-950">
      {/* Tab: Support Tickets | User Chats */}
      <div className="shrink-0 flex border-b border-border/50 bg-white dark:bg-slate-900 px-4 pt-2 gap-1">
        <Button
          variant={activeTab === "tickets" ? "secondary" : "ghost"}
          size="sm"
          className="gap-2"
          onClick={() => setActiveTab("tickets")}
        >
          <MessageSquare className="w-4 h-4" />
          Support Tickets
        </Button>
        <Button
          variant={activeTab === "chats" ? "secondary" : "ghost"}
          size="sm"
          className="gap-2"
          onClick={() => setActiveTab("chats")}
        >
          <MessageCircle className="w-4 h-4" />
          User Chats
        </Button>
      </div>

      <div className="flex-1 flex flex-col md:flex-row min-h-0">
      {activeTab === "tickets" ? (
        <>
      {/* Ticket List Sidebar */}
      <div className="w-full md:w-80 lg:w-96 border-r border-border/50 bg-white dark:bg-slate-900 flex flex-col min-h-0">
        <div className="p-4 border-b border-border/50">
          <h2 className="text-lg font-semibold mb-4">Support Tickets</h2>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search tickets..."
              className="pl-9 bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <div className="flex gap-2 mt-2 overflow-x-auto pb-1">
            <Badge
              variant={typeFilter === "all" ? "secondary" : "outline"}
              className={`cursor-pointer ${typeFilter === "all" ? "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800" : ""}`}
              onClick={() => setTypeFilter("all")}
            >
              All
            </Badge>
            <Badge
              variant={typeFilter === "Open" ? "secondary" : "outline"}
              className={`cursor-pointer ${typeFilter === "Open" ? "bg-slate-100 dark:bg-slate-800" : ""}`}
              onClick={() => setTypeFilter("Open")}
            >
              Open
            </Badge>
            <Badge
              variant={typeFilter === "Resolved" ? "secondary" : "outline"}
              className={`cursor-pointer ${typeFilter === "Resolved" ? "bg-slate-100 dark:bg-slate-800" : ""}`}
              onClick={() => setTypeFilter("Resolved")}
            >
              Resolved
            </Badge>
            <Badge
              variant={typeFilter === "Callback" ? "secondary" : "outline"}
              className={`cursor-pointer gap-1 ${typeFilter === "Callback" ? "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300" : ""}`}
              onClick={() => setTypeFilter("Callback")}
            >
              <Phone className="w-3 h-3" />
              Callback {callbackCount > 0 && `(${callbackCount})`}
            </Badge>
          </div>
        </div>
        
        <ScrollArea className="flex-1">
          <div className="divide-y divide-border/50">
            {tickets.map((ticket) => (
              <div 
                key={ticket.id}
                onClick={() => setSelectedTicket(ticket.id)}
                className={`p-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors ${
                  selectedTicket === ticket.id ? 'bg-blue-50 dark:bg-blue-900/10' : ''
                }`}
              >
                <div className="flex justify-between items-start mb-1">
                  <span className="font-semibold text-sm truncate pr-2">{ticket.user}</span>
                  <span className="text-xs text-muted-foreground whitespace-nowrap">{ticket.time}</span>
                </div>
                <h4 className="text-sm font-medium text-slate-900 dark:text-slate-100 mb-1 flex items-center gap-1.5">
                  {ticket.type === "Callback" && <Phone className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" title="Request callback from app" />}
                  {ticket.subject}
                </h4>
                <p className="text-xs text-muted-foreground line-clamp-2 mb-2">{ticket.preview}</p>
                <div className="flex gap-2">
                  <StatusBadge status={ticket.status} className="h-5 px-1.5 text-[10px]" />
                  <Badge variant="outline" className={`text-[10px] h-5 px-1.5 ${ticket.type === "Callback" ? "border-amber-300 text-amber-700 dark:border-amber-700 dark:text-amber-400" : ""}`}>
                    {ticket.type === "Callback" ? "Request callback" : ticket.type}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </div>

      {/* Ticket Detail View */}
      <div className="flex-1 flex flex-col min-w-0 bg-slate-50 dark:bg-slate-950">
        {selectedEnquiry ? (
          <>
            <div className="p-6 border-b border-border/50 bg-white dark:bg-slate-900 flex justify-between items-start">
              <div className="flex items-start gap-4">
                <Avatar className="h-10 w-10">
                  <AvatarFallback className="bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300">
                    {(getRegistryUserName(state.registryUsers, selectedEnquiry.userId) || "?").slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    {selectedEnquiry.type === "Callback" && <Phone className="w-5 h-5 text-amber-600 dark:text-amber-400" title="Request callback from app" />}
                    {selectedEnquiry.subject}
                  </h2>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="text-sm text-muted-foreground">Ticket #{selectedEnquiry.id}</span>
                    <span className="text-sm text-muted-foreground">•</span>
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{getRegistryUserName(state.registryUsers, selectedEnquiry.userId) || "—"}</span>
                    {selectedEnquiry.type === "Callback" && (
                      <>
                        <span className="text-sm text-muted-foreground">•</span>
                        <span className="text-sm text-amber-600 dark:text-amber-400 font-medium">Request callback from app</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2"
                  disabled={orderNavLoading}
                  onClick={() => void handleGoToOrderAndLogCall()}
                >
                  <Phone className="w-4 h-4" />
                  {orderNavLoading ? "Loading…" : "Go to Order & Log Call"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2"
                  onClick={async () => {
                    try {
                      const saved = await persistEnquiryUpdate(selectedEnquiry, { status: "Resolved" });
                      dispatch({ type: "UPDATE_ENQUIRY", payload: apiTicketToEnquiry(saved) });
                      setSelectedTicket(null);
                      toast.success("Ticket closed");
                    } catch {
                      toast.error("Failed to close ticket");
                    }
                  }}
                  disabled={selectedEnquiry.status === "Resolved"}
                >
                  <Archive className="w-4 h-4" />
                  Close Ticket
                </Button>
                <Button variant="outline" size="icon" className="h-9 w-9">
                  <MoreHorizontal className="w-4 h-4" />
                </Button>
              </div>
            </div>

            <ScrollArea className="flex-1 p-6">
              <div className="space-y-6 max-w-3xl mx-auto">
                {/* User Message */}
                <div className="flex gap-4">
                  <Avatar className="h-8 w-8 mt-1">
                    <AvatarFallback className="bg-slate-100 text-slate-600">
                      {(getRegistryUserName(state.registryUsers, selectedEnquiry.userId) || "?").slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="space-y-1">
                    <div className="flex items-baseline gap-2">
                      <span className="font-semibold text-sm">{getRegistryUserName(state.registryUsers, selectedEnquiry.userId) || "—"}</span>
                      <span className="text-xs text-muted-foreground">{selectedEnquiry.time}</span>
                    </div>
                    <div className="bg-white dark:bg-slate-900 p-4 rounded-lg rounded-tl-none shadow-sm border border-border/50 text-sm">
                      <p>{selectedEnquiry.preview}</p>
                    </div>
                  </div>
                </div>

                {/* AI Suggested Response — locked until future release */}
                <Card className="bg-slate-50/80 border-slate-200 dark:bg-slate-900/40 dark:border-slate-700 opacity-90">
                  <CardHeader className="py-3 px-4">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2 text-slate-500 dark:text-slate-400">
                      <Lock className="w-4 h-4 shrink-0" aria-hidden />
                      AI Suggested Response
                      <Badge variant="secondary" className="ml-auto text-[10px] font-medium uppercase tracking-wide">
                        Coming soon
                      </Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="py-0 px-4 pb-3">
                    <p className="text-sm text-muted-foreground mb-3">
                      Smart reply suggestions based on ticket and order context will be available in a future update.
                    </p>
                    <div className="flex gap-2">
                      <Button size="sm" className="h-8" disabled title="Coming in a future update">
                        Use Response
                      </Button>
                      <Button size="sm" variant="outline" className="h-8" disabled title="Coming in a future update">
                        Dismiss
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* Admin Replies */}
                {(selectedEnquiry.replies ?? []).map((r, i) => (
                  <div key={i} className="flex gap-4 flex-row-reverse">
                    <Avatar className="h-8 w-8 mt-1">
                      <AvatarFallback className="bg-emerald-600 text-white">AD</AvatarFallback>
                    </Avatar>
                    <div className="space-y-1">
                      <div className="flex items-baseline gap-2 justify-end">
                        <span className="font-semibold text-sm">{r.admin}</span>
                        <span className="text-xs text-muted-foreground">{r.at}</span>
                      </div>
                      <div className="bg-emerald-50 dark:bg-emerald-900/20 p-4 rounded-lg rounded-tr-none shadow-sm border border-emerald-100 dark:border-emerald-900/30 text-sm">
                        <p className="whitespace-pre-wrap">{r.text}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>

            <div className="p-4 border-t border-border/50 bg-white dark:bg-slate-900">
              <div className="max-w-3xl mx-auto space-y-3">
                <Textarea
                  placeholder="Type your reply..."
                  className="min-h-[100px] resize-none"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                />
                <div className="flex justify-between items-center">
                  <div className="flex gap-2">
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground">
                      <Paperclip className="w-4 h-4" />
                    </Button>
                  </div>
                  <Button
                    className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
                    onClick={async () => {
                      if (!replyText.trim()) return;
                      setReplySending(true);
                      try {
                        const newReply = {
                          admin: "Admin",
                          text: replyText.trim(),
                          at: new Date().toISOString(),
                        };

                        const nextStatus =
                          selectedEnquiry.status === "Open" ? "In Progress" : selectedEnquiry.status;
                        const saved = await persistEnquiryUpdate(selectedEnquiry, {
                          replies: [...(selectedEnquiry.replies ?? []), newReply],
                          status: nextStatus,
                        });

                        if (
                          selectedEnquiry.type === "Callback" &&
                          selectedEnquiry.orderId &&
                          selectedEnquiry.orderId !== "help-support"
                        ) {
                          try {
                            await sendChatMessage(selectedEnquiry.orderId, replyText.trim());
                          } catch (err) {
                            console.error("Failed to send callback reply to app:", err);
                          }
                        }

                        dispatch({ type: "UPDATE_ENQUIRY", payload: apiTicketToEnquiry(saved) });
                        dispatch({
                          type: "ADD_APP_ACTIVITY",
                          payload: {
                            id: `act-${Date.now()}`,
                            userId: "1",
                            type: "enquiry_replied",
                            description: `Reply sent: ${selectedEnquiry.subject}`,
                            at: new Date().toISOString(),
                            metadata: { enquiryId: selectedEnquiry.id, userId: selectedEnquiry.userId },
                          },
                        });
                        setReplyText("");
                        toast.success("Reply sent and saved");
                      } catch {
                        toast.error("Failed to send reply");
                      } finally {
                        setReplySending(false);
                      }
                    }}
                    disabled={!replyText.trim() || selectedEnquiry.status === "Resolved" || replySending}
                  >
                    <Send className="w-4 h-4" />
                    {replySending ? "Sending..." : "Send Reply"}
                  </Button>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground">
            <MessageSquare className="w-12 h-12 mb-4 opacity-20" />
            <p>Select a ticket to view conversation</p>
          </div>
        )}
      </div>
        </>
      ) : (
        /* User Chats: list on left, messages on right, real-time via polling */
        <>
          <div className="w-full md:w-80 lg:w-96 border-r border-border/50 bg-white dark:bg-slate-900 flex flex-col min-h-0">
            <div className="p-4 border-b border-border/50">
              <h2 className="text-lg font-semibold mb-2">User Chats</h2>
              <p className="text-xs text-muted-foreground">Messages from app users. Replies appear in the app in real time.</p>
              <div className="mt-3 space-y-2">
                <input
                  type="text"
                  placeholder="Search order ID or user..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full px-3 py-2 text-sm border rounded bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700"
                />
                {selectedOrderId && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => setSelectedOrderId(null)}
                  >
                    Show all chats
                  </Button>
                )}
              </div>
            </div>
            <ScrollArea className="flex-1">
              {conversationsLoading ? (
                <div className="p-4 text-sm text-muted-foreground">Loading…</div>
              ) : (
                <div className="divide-y divide-border/50">
                  {filteredChats.map((c) => (
                    <div
                      key={c.orderId}
                      onClick={() => setSelectedOrderId(c.orderId)}
                      className={`p-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors ${
                        selectedOrderId === c.orderId
                          ? "bg-blue-50 dark:bg-blue-900/10 ring-1 ring-blue-200 dark:ring-blue-800"
                          : ""
                      }`}
                    >
                      <div className="flex justify-between items-start mb-1">
                        <span className="font-mono text-xs text-muted-foreground">#{c.orderId}</span>
                        <span className="text-xs text-muted-foreground">
                          {typeof c.lastAt === "string" ? new Date(c.lastAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : ""}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{c.lastSender}</p>
                      <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{c.lastText}</p>
                      <span className="text-[10px] text-muted-foreground">{c.messageCount} message{c.messageCount !== 1 ? "s" : ""}</span>
                    </div>
                  ))}
                </div>
              )}
              {!conversationsLoading && filteredChats.length === 0 && (
                <div className="p-4 text-sm text-muted-foreground">No user chats yet. Messages from the app will appear here.</div>
              )}
            </ScrollArea>
          </div>

          <div className="flex-1 flex flex-col min-w-0 bg-slate-50 dark:bg-slate-950">
            {selectedOrderId ? (
              <>
                <div className="p-4 border-b border-border/50 bg-white dark:bg-slate-900">
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Chat #{selectedOrderId}</h2>
                  <p className="text-xs text-muted-foreground mt-1">Updates every few seconds. Your replies are sent to the app in real time.</p>
                </div>
                <ScrollArea className="flex-1 p-4">
                  {messagesLoading && messages.length === 0 ? (
                    <div className="py-8 text-center text-muted-foreground">Loading messages…</div>
                  ) : (
                    <div className="space-y-4 max-w-2xl">
                      {messages.map((m) => (
                        <div
                          key={m.id}
                          className={`flex gap-3 ${m.senderRole === "team" ? "flex-row-reverse" : ""}`}
                        >
                          <Avatar className="h-8 w-8 shrink-0">
                            <AvatarFallback className={m.senderRole === "team" ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"}>
                              {m.senderRole === "team" ? "D" : (m.senderName || "?").slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className={`space-y-0.5 min-w-0 ${m.senderRole === "team" ? "items-end" : ""}`}>
                            <div className="flex items-baseline gap-2">
                              <span className="text-xs font-medium">{m.senderName}</span>
                              <span className="text-[10px] text-muted-foreground">
                                {new Date(m.createdAt).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}
                              </span>
                            </div>
                            <div
                              className={`rounded-lg px-3 py-2 text-sm ${
                                m.senderRole === "team"
                                  ? "bg-emerald-100 dark:bg-emerald-900/30 text-slate-900 dark:text-slate-100 rounded-tr-none"
                                  : "bg-white dark:bg-slate-800 border border-border/50 rounded-tl-none"
                              }`}
                            >
                              <p className="whitespace-pre-wrap break-words">{m.text}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </ScrollArea>
                <div className="p-4 border-t border-border/50 bg-white dark:bg-slate-900">
                  <div className="flex gap-2 max-w-2xl">
                    <Textarea
                      placeholder="Type your reply… (sent to user in app)"
                      className="min-h-[80px] resize-none flex-1"
                      value={chatReplyText}
                      onChange={(e) => setChatReplyText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleSendChatReply();
                        }
                      }}
                    />
                    <Button
                      className="shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
                      onClick={handleSendChatReply}
                      disabled={!chatReplyText.trim() || sending}
                    >
                      <Send className="w-4 h-4" />
                      Send
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground">
                <MessageCircle className="w-12 h-12 mb-4 opacity-20" />
                <p>Select a chat to view messages and reply</p>
                <p className="text-xs mt-1">New messages from the app appear automatically</p>
              </div>
            )}
          </div>
        </>
      )}
      </div>
    </div>
  );
}