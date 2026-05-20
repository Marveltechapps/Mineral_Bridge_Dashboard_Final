import { useEffect, useState } from "react";
import {
  HelpCircle,
  FileText,
  Users,
  ShoppingCart,
  TrendingUp,
  MessageSquare,
  ShieldCheck,
  DollarSign,
  Gem,
  Truck,
  BarChart3,
  Settings,
  ClipboardList,
  Phone,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../ui/accordion";
import { fetchHelpFaqs, fetchHelpQuickLinks, type ApiHelpFaq, type ApiHelpQuickLink } from "../../lib/dashboardApi";

const QUICK_LINK_ICONS: Record<string, LucideIcon> = {
  Gem,
  DollarSign,
  MessageSquare,
  ShieldCheck,
  Users,
  FileText,
  Truck,
  BarChart3,
};

const SECTIONS = [
  {
    icon: Users,
    title: "User Management",
    color: "text-blue-600",
    bg: "bg-blue-50",
    description: "View and manage all registered users on the Mineral Bridge platform.",
    points: [
      "Search users by name, email, or phone number",
      "View user profile, KYC status, and artisanal profile",
      "Approve or reject KYC document requests",
      "Send notifications directly to a user",
      "View user addresses and payment methods",
      "Switch between All Users and Artisanal Sellers tabs",
    ],
  },
  {
    icon: Gem,
    title: "Buy Management",
    color: "text-emerald-600",
    bg: "bg-emerald-50",
    description: "Manage the mineral catalog and all buy orders placed by buyers.",
    points: [
      "Mineral Catalog tab — add, edit, delete minerals available for purchase",
      "Import minerals from master sheet",
      "Buy Orders tab — view all buy orders with status, buyer, and amount",
      "Click any order row to open full order detail with tabs: Overview, Progress, Financial, Activity, Logistics",
      "Approve minerals to make them visible in the buyer app",
    ],
  },
  {
    icon: ShoppingCart,
    title: "Sell Management",
    color: "text-violet-600",
    bg: "bg-violet-50",
    description: "Manage mineral sell submissions and sell orders from sellers.",
    points: [
      "Submissions tab — review seller submissions for new mineral listings",
      "Sell Orders tab — view all active sell orders with status and seller info",
      "Click any sell order to open full detail: Overview, Progress, Financial, Activity, Logistics",
      "Approve or reject sell submissions",
      "View seller's artisanal profile and certifications from the order detail",
    ],
  },
  {
    icon: TrendingUp,
    title: "Orders & Settlements",
    color: "text-amber-600",
    bg: "bg-amber-50",
    description: "Central view of all buy and sell orders and their settlement status.",
    points: [
      "Filter between Buy Orders and Sell Orders",
      "View order status: Pending, In Progress, Completed, Cancelled",
      "Click View Order to open full order detail",
      "Settlements tab shows financial settlement status per order",
      "Export order data to CSV",
    ],
  },
  {
    icon: MessageSquare,
    title: "Enquiry & Support",
    color: "text-sky-600",
    bg: "bg-sky-50",
    description: "Handle support tickets and live chat conversations from users.",
    points: [
      "Support Tickets tab — view callback requests and support enquiries",
      "User Chats tab — view and reply to live chat messages from users",
      "Click any ticket to open the conversation pane on the right",
      "Reply to messages directly from the dashboard",
      "Callback requests show user phone number and requested time",
    ],
  },
  {
    icon: DollarSign,
    title: "Financial & Reporting",
    color: "text-green-600",
    bg: "bg-green-50",
    description: "View financial transactions, revenue, and payment flows.",
    points: [
      "Filter by month to see revenue for that period",
      "Buy Orders and Sell Orders tabs show individual transaction amounts",
      "Click View Flow to see the full payment flow for an order",
      "Send QR or payment link directly to a user from here",
      "Export financial data to CSV for accounting",
    ],
  },
  {
    icon: FileText,
    title: "Content & Marketing",
    color: "text-pink-600",
    bg: "bg-pink-50",
    description: "Manage app content shown to users — banners, videos, market insights.",
    points: [
      "Banners & Ads — upload and manage home screen banners with image cropping",
      "Videos — add educational or promotional videos visible in the app",
      "Push Notifications — send broadcast notifications to all users or segments",
      "Market Insights — publish mineral market updates visible in the app",
      "Terms & Privacy — update legal content shown in the app",
    ],
  },
  {
    icon: BarChart3,
    title: "Analytics & Insights",
    color: "text-indigo-600",
    bg: "bg-indigo-50",
    description: "Platform-wide trading analytics and performance metrics.",
    points: [
      "Filter by Last 7 Days, Last 30 Days, or Last 90 Days",
      "View total orders, revenue, active trades, and pending payments",
      "Trading volume chart shows buy vs sell over time",
      "Top users section shows highest-value traders",
      "Regional breakdown shows which countries are most active",
      "Export analytics data to CSV",
    ],
  },
  {
    icon: ShieldCheck,
    title: "Compliance & Verification",
    color: "text-teal-600",
    bg: "bg-teal-50",
    description: "Review KYC/KYB verification status of all users and entities.",
    points: [
      "View all users who have submitted KYC documents",
      "Filter by status: Approved, Pending, Flagged, Rejected",
      "Approve or Reject a user's KYC directly from the table",
      "Escalate flagged cases using the action menu",
      "Compliance score shown per user based on document completeness",
      "Active compliance alerts shown at the top when issues exist",
    ],
  },
  {
    icon: Truck,
    title: "Logistics Management",
    color: "text-orange-600",
    bg: "bg-orange-50",
    description: "Track and manage shipments linked to mineral orders.",
    points: [
      "View all shipments with current status and carrier info",
      "Link a shipment to a specific buy or sell order",
      "Update shipment status as it progresses",
      "Edit shipment details including tracking number and carrier",
      "Send shipment notifications to buyers or sellers",
    ],
  },
  {
    icon: ClipboardList,
    title: "Partner & Vendor Management",
    color: "text-cyan-600",
    bg: "bg-cyan-50",
    description: "Manage third-party testing labs and testing orders for mineral verification.",
    points: [
      "Fetch a sell order by ID to initiate a testing request",
      "Select a testing lab and test type from configured options",
      "Fill internal details: agent name, visit date, company",
      "Save internal details first, then send notifications to the seller",
      "Send via App, Email, or Both channels",
      "Track active testing orders and certification reports",
    ],
  },
  {
    icon: Trash2,
    title: "Account Deletions",
    color: "text-red-600",
    bg: "bg-red-50",
    description: "Review and process user account deletion requests.",
    points: [
      "Users who request account deletion appear here",
      "Filter by Pending, Approved, or Rejected",
      "Approve deletion to permanently remove the user",
      "Reject deletion to keep the account active",
      "All deletion actions are logged in the Audit Log",
    ],
  },
  {
    icon: ClipboardList,
    title: "Audit & Activity Log",
    color: "text-slate-600",
    bg: "bg-slate-100",
    description: "Full audit trail of all admin actions taken on the dashboard.",
    points: [
      "Every admin action is recorded with timestamp and user",
      "Filter by action type or search by user, description, or order",
      "Use this to track who approved, rejected, or modified any record",
      "Exportable for compliance and regulatory reporting",
    ],
  },
  {
    icon: Phone,
    title: "Call History",
    color: "text-purple-600",
    bg: "bg-purple-50",
    description: "Log and track all calls and emails made to buyers or sellers.",
    points: [
      "View all logged calls and emails with date, contact, and order reference",
      "Filter by Calls or Emails",
      "Search by phone number, name, order, or notes",
      "Log calls or emails from an order (Log call / Log email)",
      "Link call logs to specific orders for traceability",
      "Edit or delete entries and mark contacts as verified",
    ],
  },
  {
    icon: Settings,
    title: "Settings",
    color: "text-gray-600",
    bg: "bg-gray-100",
    description: "Configure platform settings, admin users, and integrations.",
    points: [
      "General tab — update platform name, support email, currency, and timezone",
      "Admin Users tab — add or remove admin accounts and assign roles",
      "Security & Logs tab — view login history and security alerts",
      "Integrations tab — manage third-party service connections",
      "Notifications tab — configure notification preferences",
      "Save Changes button activates only when a field is modified",
    ],
  },
];

export function HelpPage() {
  const [faqs, setFaqs] = useState<ApiHelpFaq[]>([]);
  const [quickLinks, setQuickLinks] = useState<ApiHelpQuickLink[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const [faqRes, linksRes] = await Promise.all([
          fetchHelpFaqs().catch(() => [] as ApiHelpFaq[]),
          fetchHelpQuickLinks().catch(() => [] as ApiHelpQuickLink[]),
        ]);
        if (cancelled) return;
        setFaqs(Array.isArray(faqRes) ? faqRes : []);
        setQuickLinks(Array.isArray(linksRes) ? linksRes : []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-6 lg:p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <div className="w-9 h-9 rounded-xl bg-purple-100 flex items-center justify-center dark:bg-purple-950/50">
              <HelpCircle className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            </div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Help & Documentation</h1>
          </div>
          <p className="text-sm text-slate-500 ml-11">
            FAQs and quick links load from the server. Section guides describe each area of the dashboard.
          </p>
        </div>

        {quickLinks.length > 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">Quick links</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {quickLinks.map((link) => {
                const Icon = (link.icon && QUICK_LINK_ICONS[link.icon]) || FileText;
                return (
                  <div
                    key={link.id}
                    className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="w-9 h-9 rounded-lg bg-white dark:bg-slate-900 flex items-center justify-center shrink-0 border border-slate-100 dark:border-slate-700">
                      <Icon className="w-4 h-4 text-emerald-600" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{link.label}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{link.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {loading ? (
          <p className="text-sm text-muted-foreground text-center py-4">Loading FAQs…</p>
        ) : faqs.length > 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-6">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">Frequently asked questions</h2>
            <Accordion type="single" collapsible className="w-full">
              {faqs.map((faq) => (
                <AccordionItem key={faq.id} value={faq.id}>
                  <AccordionTrigger className="text-left text-sm font-medium">{faq.q}</AccordionTrigger>
                  <AccordionContent className="text-sm text-slate-600 dark:text-slate-400">{faq.a}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        ) : null}

        <div className="space-y-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white px-1">Dashboard sections</h2>
          {SECTIONS.map((section) => (
            <div key={section.title} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-6">
              <div className="flex items-start gap-4">
                <div className={`w-10 h-10 rounded-xl ${section.bg} dark:bg-slate-800 flex items-center justify-center shrink-0`}>
                  <section.icon className={`w-5 h-5 ${section.color}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">{section.title}</h3>
                  <p className="text-sm text-slate-500 mb-3">{section.description}</p>
                  <ul className="space-y-1.5">
                    {section.points.map((point, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-400">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-300 mt-2 shrink-0" />
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-5 text-center">
          <p className="text-sm text-slate-500">
            Need more help? Contact your system administrator or check Settings for the platform support email.
          </p>
        </div>
      </div>
    </div>
  );
}
