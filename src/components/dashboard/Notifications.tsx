import { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { 
  Bell, 
  Check, 
  AlertTriangle, 
  Info, 
  X, 
  Clock, 
  Package, 
  UserPlus, 
  CreditCard, 
  FileText,
  ShieldAlert,
  Search,
  MoreVertical,
  CheckCircle2,
  ArrowLeft,
  ExternalLink,
} from "lucide-react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import {
  fetchNotifications,
  markNotificationRead,
  deleteNotification,
  ApiNotification,
} from "../../lib/dashboardApi";
import { useDashboardStore, type Order } from "../../store/dashboardStore";

type NotificationType = "order" | "user" | "system" | "payment" | "security" | "info" | "compliance" | "dispute";

export interface NotificationsProps {
  onViewChange?: (view: string) => void;
  onNavigate?: (view: string, params?: { selectedOrderId?: string; selectedUserId?: string }) => void;
  onOpenOrder?: (orderId: string, type: "buy" | "sell") => void;
  onOpenUser?: (userId: string) => void;
}

function getNotificationMessage(n: ApiNotification): string {
  return (n.message ?? n.body ?? "").trim();
}

function extractOrderRef(text: string): string | undefined {
  const match = text.match(/\b(?:MB-ORDER-|B-ORD-|S-ORD-|ORD-)[A-Z0-9-]+\b/i);
  return match?.[0];
}

function findOrderByRef(allOrders: Order[], ref: string): Order | undefined {
  const normalized = ref.replace(/^#/, "").trim();
  if (!normalized) return undefined;
  return allOrders.find(
    (o) =>
      o.id === normalized ||
      o.orderId === normalized ||
      (o.orderId != null && o.orderId.toLowerCase() === normalized.toLowerCase()),
  );
}

function timeAgo(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes > 1 ? "s" : ""} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours > 1 ? "s" : ""} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days > 1 ? "s" : ""} ago`;
}

function formatFullDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return dateStr;
  }
}

function formatTypeLabel(type: string): string {
  const t = type?.toLowerCase() || "info";
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function getRelatedActionLabel(notification: ApiNotification): string | null {
  const type = (notification.type || "info").toLowerCase();
  const text = `${notification.title} ${getNotificationMessage(notification)}`;
  const orderRef =
    notification.data?.orderId ??
    notification.orderId ??
    extractOrderRef(text);
  const userId =
    notification.targetUserId ??
    notification.data?.userId ??
    notification.userId;

  if (orderRef) return "Open order";
  switch (type) {
    case "order":
      return "Open orders";
    case "user":
      return userId ? "Open user" : "Open users";
    case "payment":
      return "Open finance";
    case "security":
    case "compliance":
      return "Open compliance";
    case "system":
      return "Open settings";
    default:
      return userId ? "Open user" : null;
  }
}

export function Notifications({
  onViewChange,
  onNavigate,
  onOpenOrder,
  onOpenUser,
}: NotificationsProps = {}) {
  const { state } = useDashboardStore();
  const allOrders = useMemo(
    () => [...state.buyOrders, ...state.sellOrders],
    [state.buyOrders, state.sellOrders],
  );
  const [notifications, setNotifications] = useState<ApiNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [typeFilter, setTypeFilter] = useState<NotificationType | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedNotification, setSelectedNotification] = useState<ApiNotification | null>(null);

  useEffect(() => {
    setLoading(true);
    fetchNotifications()
      .then(setNotifications)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const unreadCount = notifications.filter(n => !n.read).length;

  const handleMarkAsRead = async (id: string) => {
    try {
      await markNotificationRead(id);
      setNotifications(prev => prev.map(n =>
        n.id === id ? { ...n, read: true, readAt: new Date().toISOString() } : n
      ));
    } catch (err) {
      console.error("Failed to mark notification as read", err);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      const unread = notifications.filter(n => !n.read);
      await Promise.all(unread.map(n => markNotificationRead(n.id)));
      setNotifications(prev => prev.map(n => ({ ...n, read: true, readAt: new Date().toISOString() })));
    } catch (err) {
      console.error("Failed to mark all as read", err);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteNotification(id);
      setNotifications(prev => prev.filter(n => n.id !== id));
      setSelectedNotification((prev) => (prev?.id === id ? null : prev));
    } catch (err) {
      console.error("Failed to delete notification", err);
    }
  };

  const getIcon = (type: NotificationType) => {
    switch (type) {
      case "order": return <Package className="h-5 w-5 text-blue-500" />;
      case "user": return <UserPlus className="h-5 w-5 text-emerald-500" />;
      case "payment": return <CreditCard className="h-5 w-5 text-purple-500" />;
      case "security": return <ShieldAlert className="h-5 w-5 text-red-500" />;
      case "info": return <Info className="h-5 w-5 text-slate-500" />;
      case "system": return <Bell className="h-5 w-5 text-orange-500" />;
      case "compliance": return <FileText className="h-5 w-5 text-amber-500" />;
      default: return <Bell className="h-5 w-5 text-slate-500" />;
    }
  };

  const filteredNotifications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notifications.filter((n) => {
      if (filter === "unread" && n.read) return false;
      if (typeFilter !== "all" && n.type?.toLowerCase() !== typeFilter) return false;
      if (!q) return true;
      const haystack = [
        n.title,
        getNotificationMessage(n),
        n.type,
        n.data?.orderId,
        n.orderId,
        n.targetUserId,
        n.userId,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [notifications, filter, typeFilter, searchQuery]);

  const openNotificationDetail = async (notification: ApiNotification) => {
    if (!notification.read) {
      await handleMarkAsRead(notification.id);
    }
    setSelectedNotification({ ...notification, read: true });
  };

  const handleOpenRelated = (notification: ApiNotification) => {
    const text = `${notification.title} ${getNotificationMessage(notification)}`;
    const orderRef =
      notification.data?.orderId ??
      notification.orderId ??
      extractOrderRef(text);

    if (orderRef && onOpenOrder) {
      const order = findOrderByRef(allOrders, String(orderRef));
      if (order) {
        onOpenOrder(order.id, order.type === "Buy" ? "buy" : "sell");
        return;
      }
    }

    const userId =
      notification.targetUserId ??
      notification.data?.userId ??
      notification.userId;

    const type = (notification.type || "info").toLowerCase();

    switch (type) {
      case "order":
        onViewChange?.("orders");
        break;
      case "user":
        if (userId && onOpenUser) onOpenUser(String(userId));
        else onViewChange?.("users");
        break;
      case "payment":
        onViewChange?.("finance");
        break;
      case "security":
      case "compliance":
        onViewChange?.("compliance");
        break;
      case "dispute":
        if (orderRef) onViewChange?.("orders");
        else onViewChange?.("enquiries");
        break;
      case "system":
        onViewChange?.("settings");
        break;
      default:
        if (orderRef) {
          onViewChange?.("orders");
          toast.info("Could not find a matching order", {
            description: "Opened Orders & Settlements instead.",
          });
        } else if (userId && onOpenUser) {
          onOpenUser(String(userId));
        } else if (type === "info") {
          break;
        } else {
          toast.info("No linked page for this notification");
        }
    }
    setSelectedNotification(null);
  };

  const selectedMessage = selectedNotification
    ? getNotificationMessage(selectedNotification)
    : "";
  const relatedActionLabel = selectedNotification
    ? getRelatedActionLabel(selectedNotification)
    : null;

  if (selectedNotification) {
    return (
      <div className="p-6 max-w-3xl mx-auto space-y-6 min-h-[calc(100vh-4rem)]">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 gap-2 text-slate-600 dark:text-slate-300"
          onClick={() => setSelectedNotification(null)}
        >
          <ArrowLeft className="h-4 w-4" />
          Back to notifications
        </Button>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex gap-4">
            <div className="flex-shrink-0 w-12 h-12 rounded-full flex items-center justify-center bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700">
              {getIcon(selectedNotification.type as NotificationType)}
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
                  {selectedNotification.title}
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
                <Badge variant="outline" className="capitalize">
                  {formatTypeLabel(selectedNotification.type)}
                </Badge>
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {formatFullDate(selectedNotification.createdAt)}
                </span>
                <span className="text-slate-400">({timeAgo(selectedNotification.createdAt)})</span>
              </div>
            </div>
          </div>

          <div className="p-6">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-3">
              Message
            </h2>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700 p-5">
              <p className="text-base text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
                {selectedMessage || "No message content."}
              </p>
            </div>
          </div>

          <div className="px-6 pb-6 flex flex-wrap gap-2">
            {relatedActionLabel && (
              <Button
                className="bg-emerald-600 hover:bg-emerald-700"
                onClick={() => handleOpenRelated(selectedNotification)}
              >
                <ExternalLink className="h-4 w-4 mr-2" />
                {relatedActionLabel}
              </Button>
            )}
            <Button
              variant="outline"
              className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30"
              onClick={() => handleDelete(selectedNotification.id)}
            >
              <X className="h-4 w-4 mr-2" />
              Delete
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            Notifications
            {unreadCount > 0 && (
              <Badge variant="secondary" className="bg-red-100 text-red-600 hover:bg-red-200 dark:bg-red-900/30 dark:text-red-400">
                {unreadCount} New
              </Badge>
            )}
          </h1>
          <p className="text-slate-500 dark:text-slate-400 mt-1">
            Manage your alerts and system updates
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleMarkAllAsRead} disabled={unreadCount === 0}>
            <CheckCircle2 className="h-4 w-4 mr-2" />
            Mark all read
          </Button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-2 sm:pb-0">
          <Button 
            variant={filter === "all" ? "default" : "ghost"} 
            size="sm" 
            onClick={() => setFilter("all")}
            className={filter === "all" ? "bg-emerald-600 hover:bg-emerald-700" : ""}
          >
            All
          </Button>
          <Button 
            variant={filter === "unread" ? "default" : "ghost"} 
            size="sm" 
            onClick={() => setFilter("unread")}
            className={filter === "unread" ? "bg-emerald-600 hover:bg-emerald-700" : ""}
          >
            Unread
          </Button>
          <div className="h-6 w-px bg-slate-200 dark:bg-slate-700 mx-2" />
          <select 
            className="bg-transparent text-sm font-medium text-slate-600 dark:text-slate-300 focus:outline-none cursor-pointer"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as NotificationType | "all")}
          >
            <option value="all">All Types</option>
            <option value="order">Orders</option>
            <option value="user">Users</option>
            <option value="payment">Payments</option>
            <option value="security">Security</option>
            <option value="system">System</option>
            <option value="compliance">Compliance</option>
          </select>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search notifications..."
            className="pl-9 h-9"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search notifications"
          />
        </div>
      </div>

      <div className="space-y-4">
        {filteredNotifications.length === 0 ? (
          <div className="text-center py-12 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
            <Bell className="h-12 w-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-lg font-medium text-slate-900 dark:text-white">No notifications found</h3>
            <p className="text-slate-500 text-sm">You're all caught up!</p>
          </div>
        ) : (
          filteredNotifications.map((notification) => (
            <div 
              key={notification.id}
              role="button"
              tabIndex={0}
              onClick={() => openNotificationDetail(notification)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  openNotificationDetail(notification);
                }
              }}
              className={`
                relative group flex gap-4 p-4 rounded-xl border transition-all duration-200 cursor-pointer
                hover-interactive hover:border-slate-300 dark:hover:border-slate-600
                ${notification.read 
                  ? "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800" 
                  : "bg-blue-50/50 dark:bg-slate-800/50 border-blue-100 dark:border-slate-700 shadow-sm"
                }
              `}
            >
              <div className={`
                flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center
                bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 shadow-sm
              `}>
                {getIcon(notification.type as NotificationType)}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h4 className={`text-sm font-semibold ${notification.read ? 'text-slate-700 dark:text-slate-300' : 'text-slate-900 dark:text-white'}`}>
                        {notification.title}
                      </h4>
                      {!notification.read && (
                        <span className="w-2 h-2 rounded-full bg-blue-500" />
                      )}
                    </div>
                    <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                      {getNotificationMessage(notification) || "Tap to view message"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-xs text-slate-400 flex items-center">
                      <Clock className="h-3 w-3 mr-1" />
                      {timeAgo(notification.createdAt)}
                    </span>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-slate-400 hover:text-slate-600"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                        {!notification.read && (
                          <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleMarkAsRead(notification.id); }}>
                            <Check className="h-4 w-4 mr-2" />
                            Mark as read
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleDelete(notification.id); }} className="text-red-600">
                          <X className="h-4 w-4 mr-2" />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
                
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
