import { useState, useEffect, useRef, useMemo } from "react";
import { MessageSquare, Send, ArrowLeft, Search, Clock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import { Avatar, AvatarFallback } from "../ui/avatar";
import { ScrollArea } from "../ui/scroll-area";
import {
  fetchChatConversations,
  fetchChatMessages,
  sendChatMessage,
  type ApiChatConversation,
  type ApiChatMessage,
} from "../../lib/dashboardApi";
import { toast } from "sonner";

export function ChatManagement() {
  const [conversations, setConversations] = useState<ApiChatConversation[]>([]);
  const [messages, setMessages] = useState<ApiChatMessage[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [msgLoading, setMsgLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLoading(true);
    fetchChatConversations()
      .then(setConversations)
      .catch(() => toast.error("Failed to load conversations"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedOrderId) return;
    setMsgLoading(true);
    fetchChatMessages(selectedOrderId)
      .then(setMessages)
      .catch(() => toast.error("Failed to load messages"))
      .finally(() => setMsgLoading(false));
  }, [selectedOrderId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async () => {
    if (!text.trim() || !selectedOrderId) return;
    setSending(true);
    try {
      const msg = await sendChatMessage(selectedOrderId, text.trim());
      setMessages((prev) => [...prev, msg]);
      setText("");
      setConversations((prev) =>
        prev.map((c) =>
          c.orderId === selectedOrderId
            ? { ...c, messageCount: c.messageCount + 1, lastText: msg.text, lastSender: msg.senderName, lastAt: msg.createdAt }
            : c
        )
      );
    } catch {
      toast.error("Failed to send message");
    } finally {
      setSending(false);
    }
  };

  const filtered = useMemo(
    () =>
      conversations.filter(
        (c) =>
          !search.trim() ||
          c.orderId.toLowerCase().includes(search.toLowerCase()) ||
          c.lastSender.toLowerCase().includes(search.toLowerCase())
      ),
    [conversations, search]
  );

  const selectedConvo = conversations.find((c) => c.orderId === selectedOrderId);

  const formatTime = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + " " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    } catch {
      return iso;
    }
  };

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col md:flex-row bg-slate-50 dark:bg-slate-950">
      {/* Conversation list */}
      <div className="w-full md:w-80 lg:w-96 border-r border-border/50 bg-white dark:bg-slate-900 flex flex-col">
        <div className="p-4 border-b border-border/50">
          <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-emerald-600" />
            Order Chats
          </h2>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by order ID..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8 h-9" />
          </div>
        </div>

        <ScrollArea className="flex-1">
          {loading ? (
            <div className="p-8 text-center text-muted-foreground text-sm">Loading conversations...</div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground text-sm">
              {conversations.length === 0 ? "No chat conversations yet" : "No results found"}
            </div>
          ) : (
            filtered.map((c) => (
              <button
                key={c.orderId}
                onClick={() => setSelectedOrderId(c.orderId)}
                className={`w-full text-left p-4 border-b border-border/30 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors ${
                  selectedOrderId === c.orderId ? "bg-emerald-50 dark:bg-emerald-900/20 border-l-2 border-l-emerald-500" : ""
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-medium text-sm truncate">Order #{c.orderId.slice(-8)}</span>
                  <Badge variant="outline" className="text-[10px] ml-2 shrink-0">{c.messageCount} msgs</Badge>
                </div>
                <p className="text-xs text-muted-foreground truncate">{c.lastSender}: {c.lastText}</p>
                <p className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1">
                  <Clock className="w-3 h-3" /> {formatTime(c.lastAt)}
                </p>
              </button>
            ))
          )}
        </ScrollArea>
      </div>

      {/* Chat panel */}
      <div className="flex-1 flex flex-col bg-white dark:bg-slate-900">
        {!selectedOrderId ? (
          <div className="flex-1 flex items-center justify-center text-muted-foreground">
            <div className="text-center">
              <MessageSquare className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="text-sm">Select a conversation to view messages</p>
            </div>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="p-4 border-b border-border/50 flex items-center gap-3">
              <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setSelectedOrderId(null)}>
                <ArrowLeft className="w-4 h-4" />
              </Button>
              <div>
                <h3 className="font-semibold text-sm">Order #{selectedOrderId.slice(-8)}</h3>
                {selectedConvo && (
                  <p className="text-xs text-muted-foreground">{selectedConvo.messageCount} messages</p>
                )}
              </div>
            </div>

            {/* Messages */}
            <ScrollArea className="flex-1 p-4" ref={scrollRef}>
              {msgLoading ? (
                <div className="text-center text-muted-foreground text-sm py-8">Loading messages...</div>
              ) : messages.length === 0 ? (
                <div className="text-center text-muted-foreground text-sm py-8">No messages in this conversation</div>
              ) : (
                <div className="space-y-4">
                  {messages.map((m) => {
                    const isTeam = m.senderRole === "team";
                    return (
                      <div key={m.id} className={`flex gap-3 ${isTeam ? "flex-row-reverse" : ""}`}>
                        <Avatar className="w-8 h-8 shrink-0">
                          <AvatarFallback className={isTeam ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300" : "bg-slate-100 dark:bg-slate-800"}>
                            {m.senderName?.[0]?.toUpperCase() || "?"}
                          </AvatarFallback>
                        </Avatar>
                        <div className={`max-w-[70%] ${isTeam ? "text-right" : ""}`}>
                          <div className={`rounded-xl px-3 py-2 text-sm ${
                            isTeam
                              ? "bg-emerald-600 text-white rounded-tr-sm"
                              : "bg-slate-100 dark:bg-slate-800 rounded-tl-sm"
                          }`}>
                            {m.text}
                          </div>
                          <p className="text-[10px] text-muted-foreground mt-1">
                            {m.senderName} · {formatTime(m.createdAt)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </ScrollArea>

            {/* Input */}
            <div className="p-4 border-t border-border/50">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="flex gap-2"
              >
                <Input
                  placeholder="Type a message..."
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  disabled={sending}
                  className="flex-1"
                />
                <Button type="submit" disabled={sending || !text.trim()} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                  <Send className="w-4 h-4" />
                </Button>
              </form>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
