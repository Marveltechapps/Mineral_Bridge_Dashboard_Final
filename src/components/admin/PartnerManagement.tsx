import React, { useState, useEffect, useMemo, useCallback } from "react";
import { 
  Shield, 
  Globe, 
  Database, 
  FileText, 
  FileEdit,
  Activity, 
  DollarSign, 
  ChevronRight, 
  Download, 
  Search, 
  MoreHorizontal, 
  Clock, 
  AlertCircle, 
  CheckCircle2, 
  MapPin, 
  Mail, 
  Phone, 
  ExternalLink,
  ChevronDown,
  ArrowUpRight,
  ArrowDownRight,
  Layers,
  FlaskConical,
  Scale,
  Truck,
  Zap,
  MoreVertical,
  Calendar,
  Eye,
  Trash2,
  Share2,
  FileCheck,
  TrendingUp,
  History,
  Info,
  Upload,
  Link2,
  Lock,
  Bell,
  MessageSquare,
  User,
  X,
  ArrowLeft,
  Send,
  RefreshCw,
  Plus
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "../ui/card";
import { GreenButton as Button } from "../ui/GreenButton";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "../ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import { Progress } from "../ui/progress";
import { Label } from "../ui/label";
import { toast } from "sonner@2.0.3";
import { motion } from "motion/react";
import { ImageWithFallback } from "../figma/ImageWithFallback";
import { useDashboardStore, getRegistryUserName, getUserDetails, getVerificationLogForEntity, getKycVerificationResult, testingApiDocToRecord, type PartnerThirdPartyEntry, type PartnerThirdPartyStatus, type ActiveTestingOrder, type Order, type TestingDetailRecord } from "../../store/dashboardStore";
import { hidePriceAmounts } from "../../lib/pricingFlags";
import {
  fetchTestingLabs,
  createTestingLab,
  fetchTestingTestTypes,
  createTestingTestType,
  fetchActiveTests,
  fetchPartnerMetrics,
  fetchCertificationReports,
  fetchPartnerProfiles,
  fetchPartnerRegions,
  fetchPartnerThirdPartyLogistics,
  upsertPartnerThirdPartyLogistics,
  createTestingOrder,
  updateTestingOrder,
  updateOrder as apiUpdateOrder,
  fetchOrder,
  fetchOrderForThirdPartyTesting,
  uploadTestingReportFile,
  uploadTestingAdditionalReportFile,
  sendNotificationToUser,
  type ApiOrderThirdPartyTesting,
  type ApiTestingLab,
  type ApiTestingOrder,
  type ApiPartnerMetrics,
  type ApiCertificationReport,
  type ApiPartnerProfile,
  type ApiPartnerRegion,
  type ApiOrder,
} from "../../lib/dashboardApi";
import { deliverUserMessage, describeDeliveryResult } from "../../lib/userChannelDelivery";
import { orderDetailRouteId } from "../../lib/resolveOrder";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "../ui/sheet";

function formatActiveTestingDetailTimestamp(val: unknown): string {
  if (val === null || val === undefined) return "—";
  const s = String(val).trim();
  if (!s) return "—";
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

function isoToDatetimeLocalValue(iso: string | number | Date | undefined | null): string {
  if (iso === undefined || iso === null || iso === "") return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const h = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${day}T${h}:${min}`;
}

function datetimeLocalToIso(local: string): string {
  if (!local.trim()) return "";
  const d = new Date(local);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

import { Checkbox } from "../ui/checkbox";
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  AreaChart, 
  Area,
  BarChart,
  Bar,
  Cell
} from "recharts";
import { Textarea } from "../ui/textarea";
import { StatusBadge } from "../ui/status-badge";
import { getToken, uploadFile } from "../../lib/api";
function getDashboardAdminName(): string {
  try {
    const t = getToken();
    if (!t) return "Admin";
    const p = JSON.parse(atob(t.split(".")[1]));
    return String(p.name || p.email || p.adminId || "Admin");
  } catch {
    return "Admin";
  }
}

function getTimelineBaseForOrder(orderId: string, tpSnap: ApiOrder | null, sellOrders: Order[]): Record<string, unknown>[] {
  const sell = sellOrders.find((o) => o.id === orderId);
  const fromSell = Array.isArray(sell?.timeline) ? [...sell.timeline] as Record<string, unknown>[] : [];
  const fromSnap = Array.isArray((tpSnap as { timeline?: unknown[] })?.timeline)
    ? ([...((tpSnap as { timeline: unknown[] }).timeline)] as Record<string, unknown>[])
    : [];
  return fromSell.length >= fromSnap.length ? fromSell : fromSnap;
}

function timelineHasStep(timeline: Record<string, unknown>[], step: string): boolean {
  return timeline.some((e) => e && String((e as { step?: string }).step) === step);
}

function tpBuildDefaultResultMessage(orderId: string, status: string, grade: string, ref: string) {
  let m = `Your mineral testing for order ${orderId} is complete. Result: ${status}.`;
  if (grade.trim()) m += ` ${grade.trim()}.`;
  if (ref.trim()) m += ` Certificate ref: ${ref.trim()}.`;
  return m;
}

/** Report row from API (certification reports). */
export type ReportRow = ApiCertificationReport;

/** Test request row for display – mapped from ApiTestingOrder or created locally. */
export interface TestRequestRow {
  id: string; orderId: string; mineral: string; type: string; status: string; progress: number;
  location: string; priority: string; requested: string; remaining: string;
}

type TestingPartner = "SGS" | "Other";

export interface PartnerManagementProps {
  /** Navigate to Compliance & Verification (e.g. after batch verification). */
  onNavigateToCompliance?: () => void;
  /** Open Logistics page, optionally for a specific order. */
  onNavigateToLogistics?: (orderId?: string) => void;
  /** Open Orders & Settlements (Transactions) page, optionally for a transaction. */
  onNavigateToTransactions?: (transactionId?: string) => void;
  /** Open order detail (Buy or Sell). */
  onOpenOrderDetail?: (orderId: string, type: "buy" | "sell") => void;
  /** Deep link: open 3rd party tab and prefill order id (Mongo id or display). */
  prefillThirdPartyOrderId?: string;
}

export function PartnerManagement({
  onNavigateToCompliance,
  onNavigateToLogistics,
  onNavigateToTransactions,
  onOpenOrderDetail,
  prefillThirdPartyOrderId,
}: PartnerManagementProps = {}) {
  const { state, dispatch } = useDashboardStore();
  const dispatchDashboard = dispatch;
  const [activeTab, setActiveTab] = useState("third-party");
  const [selectedPartner, setSelectedPartner] = useState<TestingPartner>("SGS");
  const [otherPartnerName, setOtherPartnerName] = useState("");
  const [selectedRequest, setSelectedRequest] = useState<TestRequestRow | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [regionFilter, setRegionFilter] = useState("all");
  const [testingStatusFilter, setTestingStatusFilter] = useState("all");
  const [thirdPartyLogisticsErrors, setThirdPartyLogisticsErrors] = useState<Record<string, string>>({});
  const [apiReports, setApiReports] = useState<ReportRow[]>([]);
  const [isNewTestRequestOpen, setIsNewTestRequestOpen] = useState(false);
  const [newTestForm, setNewTestForm] = useState({
    orderId: "",
    mineral: "",
    type: "Purity + Weight",
    location: "Mumbai Lab",
    priority: "Medium" as const,
    partner: "SGS" as TestingPartner,
    otherPartnerName: "",
  });
  const [selectedReport, setSelectedReport] = useState<ReportRow | null>(null);
  const [reportSelection, setReportSelection] = useState<Set<string>>(new Set());
  const [performanceChartView, setPerformanceChartView] = useState<"score" | "volume">("score");
  const [slaExpandDialogOpen, setSlaExpandDialogOpen] = useState(false);
  const [capacityAuditDialogOpen, setCapacityAuditDialogOpen] = useState(false);
  const [batchVerificationDialogOpen, setBatchVerificationDialogOpen] = useState(false);
  const [selectedTestingOrder, setSelectedTestingOrder] = useState<ActiveTestingOrder | null>(null);
  const [testingOrderDetailOpen, setTestingOrderDetailOpen] = useState(false);
  const [selectedTestingOrderForDetail, setSelectedTestingOrderForDetail] = useState<ActiveTestingOrder | null>(null);
  const [testingOrderDetailTab, setTestingOrderDetailTab] = useState("overview");
  const [activeTestingSearch, setActiveTestingSearch] = useState("");

  /** Active testing order detail — editable sections (single-page view). */
  type AtoCompanyDraft = {
    labName: string;
    registration: string;
    contact: string;
    phone: string;
    email: string;
    address: string;
  };
  type AtoDeliveryDraft = {
    sampleReceived: string;
    testingStart: string;
    testingStatus: string;
    certificationStatus: string;
  };
  type AtoFinanceDraft = { fee: string; payStatus: string; currency: string };
  type AtoDocKey = "assay" | "invoice" | "lab" | "cert" | "compliance";
  type AtoLastEdited = { at: string; by: string };

  const [atoEditCompany, setAtoEditCompany] = useState(false);
  const [atoEditDelivery, setAtoEditDelivery] = useState(false);
  const [atoEditDocs, setAtoEditDocs] = useState(false);
  const [atoEditFinance, setAtoEditFinance] = useState(false);
  const [atoCompanyDraft, setAtoCompanyDraft] = useState<AtoCompanyDraft | null>(null);
  const [atoDeliveryDraft, setAtoDeliveryDraft] = useState<AtoDeliveryDraft | null>(null);
  const [atoFinanceDraft, setAtoFinanceDraft] = useState<AtoFinanceDraft | null>(null);
  const [atoDocDraft, setAtoDocDraft] = useState<Partial<Record<AtoDocKey, string>> | null>(null);
  const [atoDocFiles, setAtoDocFiles] = useState<Partial<Record<AtoDocKey, File | null>>>({});
  const [atoLastCompany, setAtoLastCompany] = useState<AtoLastEdited | null>(null);
  const [atoLastDelivery, setAtoLastDelivery] = useState<AtoLastEdited | null>(null);
  const [atoLastDocs, setAtoLastDocs] = useState<AtoLastEdited | null>(null);
  const [atoLastFinance, setAtoLastFinance] = useState<AtoLastEdited | null>(null);
  const [atoWarnResendCompany, setAtoWarnResendCompany] = useState(false);
  const [atoWarnResendDelivery, setAtoWarnResendDelivery] = useState(false);
  const [atoWarnResendDocs, setAtoWarnResendDocs] = useState(false);
  const [atoWarnResendFinance, setAtoWarnResendFinance] = useState(false);
  const [atoSaveBusy, setAtoSaveBusy] = useState(false);

  const [apiLabs, setApiLabs] = useState<ApiTestingLab[]>([]);
  const [apiActiveTests, setApiActiveTests] = useState<ApiTestingOrder[]>([]);
  const [partnerMetrics, setPartnerMetrics] = useState<ApiPartnerMetrics | null>(null);
  const [apiPartnerProfiles, setApiPartnerProfiles] = useState<ApiPartnerProfile[]>([]);
  const [apiRegions, setApiRegions] = useState<ApiPartnerRegion[]>([]);
  const [apiLoading, setApiLoading] = useState(true);

  const thirdPartySellerTests = useMemo(
    () => apiActiveTests.filter((t) => t.workflow === "third_party_seller_testing"),
    [apiActiveTests],
  );

  useEffect(() => {
    const id = selectedTestingOrderForDetail?.id;
    if (!id) return;
    setAtoEditCompany(false);
    setAtoEditDelivery(false);
    setAtoEditDocs(false);
    setAtoEditFinance(false);
    setAtoCompanyDraft(null);
    setAtoDeliveryDraft(null);
    setAtoFinanceDraft(null);
    setAtoDocDraft(null);
    setAtoDocFiles({});
    setAtoLastCompany(null);
    setAtoLastDelivery(null);
    setAtoLastDocs(null);
    setAtoLastFinance(null);
    setAtoWarnResendCompany(false);
    setAtoWarnResendDelivery(false);
    setAtoWarnResendDocs(false);
    setAtoWarnResendFinance(false);
  }, [selectedTestingOrderForDetail?.id]);

  const [tpOrderIdInput, setTpOrderIdInput] = useState("");
  const prefillAppliedRef = React.useRef<string | null>(null);
  const [tpOrder, setTpOrder] = useState<ApiOrderThirdPartyTesting | null>(null);
  const [tpActiveId, setTpActiveId] = useState<string | null>(null);
  const [tpCompany, setTpCompany] = useState("");
  const [tpCustomLab, setTpCustomLab] = useState("");
  const [tpAgent, setTpAgent] = useState("");
  const [tpTeamMember, setTpTeamMember] = useState("");
  const [tpTestType, setTpTestType] = useState("");
  const [tpVisitDate, setTpVisitDate] = useState("");
  const [tpTestCost, setTpTestCost] = useState("");
  const [tpInvoice, setTpInvoice] = useState("");
  const [tpPayStatus, setTpPayStatus] = useState("Pending");
  const [tpAmtPaid, setTpAmtPaid] = useState("");
  const [tpPayDate, setTpPayDate] = useState("");
  const [tpInternalNotes, setTpInternalNotes] = useState("");
  const [tpReportFile, setTpReportFile] = useState<File | null>(null);
  const [tpCustCompany, setTpCustCompany] = useState("");
  const [tpCustAgent, setTpCustAgent] = useState("");
  const [tpCustVisit, setTpCustVisit] = useState("");
  const [tpCustTestType, setTpCustTestType] = useState("");
  const [tpCustLocation, setTpCustLocation] = useState("");
  const [tpCustMessage, setTpCustMessage] = useState("");
  const [tpFieldErrors, setTpFieldErrors] = useState<Record<string, string>>({});
  const [tpLookupLoading, setTpLookupLoading] = useState(false);
  /** True when Fetch Order matched an existing third_party_seller_testing row from API (PATCH on save). */
  const [tpLoadedExistingTestingRecord, setTpLoadedExistingTestingRecord] = useState(false);
  const [tpSaveLoading, setTpSaveLoading] = useState(false);
  const [apiCustomTestTypes, setApiCustomTestTypes] = useState<string[]>([]);
  const [tpAddLabOpen, setTpAddLabOpen] = useState(false);
  const [tpNewLabName, setTpNewLabName] = useState("");
  const [tpNewLabLocation, setTpNewLabLocation] = useState("");
  const [tpAddTypeOpen, setTpAddTypeOpen] = useState(false);
  const [tpNewTypeName, setTpNewTypeName] = useState("");
  const [tpAddLabLoading, setTpAddLabLoading] = useState(false);
  const [tpAddTypeLoading, setTpAddTypeLoading] = useState(false);
  const [tpTestingRecordsRefreshing, setTpTestingRecordsRefreshing] = useState(false);
  const [testingDetailPanelOpen, setTestingDetailPanelOpen] = useState(false);
  const [testingDetailPanelRow, setTestingDetailPanelRow] = useState<ApiTestingOrder | null>(null);
  const [testingDetailPanelOrder, setTestingDetailPanelOrder] = useState<ApiOrderThirdPartyTesting | null>(null);
  const tpInternalDetailsRef = React.useRef<HTMLDivElement | null>(null);
  const [resultStatus, setResultStatus] = useState("");
  const [resultRef, setResultRef] = useState("");
  const [resultGrade, setResultGrade] = useState("");
  const [resultWeight, setResultWeight] = useState("");
  const [resultNotes, setResultNotes] = useState("");
  const [resultFiles, setResultFiles] = useState<(File | null)[]>([null]);
  const [resultSaving, setResultSaving] = useState(false);
  const [resultMessage, setResultMessage] = useState("");
  const [resultSentViaChannels, setResultSentViaChannels] = useState<string[]>([]);

  /** Send to Lab (UI + mailto/sms; no new API). */
  const [tpLabEmail, setTpLabEmail] = useState("");
  const [tpLabMobile, setTpLabMobile] = useState("");
  const [tpLabSendLog, setTpLabSendLog] = useState<{ channel: "email" | "sms"; at: string }[]>([]);
  const [tpLabLastSentBody, setTpLabLastSentBody] = useState<string | null>(null);

  /** Edit modes: false = view; true = editing (after Edit, or while record not yet saved for internal). */
  const [tpEditInternal, setTpEditInternal] = useState(false);
  const [tpEditCustomer, setTpEditCustomer] = useState(false);
  const [tpEditTestResults, setTpEditTestResults] = useState(false);
  const tpInternalSnapshotRef = React.useRef<Record<string, string> | null>(null);
  const tpCustomerSnapshotRef = React.useRef<Record<string, string> | null>(null);
  const tpTestResultsSnapshotRef = React.useRef<Record<string, string> | null>(null);
  const [tpInternalLastEditedAt, setTpInternalLastEditedAt] = useState<string | null>(null);
  const [tpCustomerLastEditedAt, setTpCustomerLastEditedAt] = useState<string | null>(null);
  const [tpTestResultsLastEditedAt, setTpTestResultsLastEditedAt] = useState<string | null>(null);
  const [tpWarnResendLab, setTpWarnResendLab] = useState(false);
  const [tpWarnResendSellerVisit, setTpWarnResendSellerVisit] = useState(false);
  const [tpWarnResendSellerResult, setTpWarnResendSellerResult] = useState(false);

  /** Seller visit notifications: resend dedupe + history (timestamps from client). */
  const [tpSellerNotifyHistory, setTpSellerNotifyHistory] = useState<{ channel: string; at: string }[]>([]);
  const [tpSellerLastSentBody, setTpSellerLastSentBody] = useState<string | null>(null);
  const [tpResultNotifyHistory, setTpResultNotifyHistory] = useState<{ channel: string; at: string }[]>([]);
  const [tpResultLastSentBody, setTpResultLastSentBody] = useState<string | null>(null);

  const tpLabDisplayName = useMemo(
    () => (tpCompany === "Other" ? tpCustomLab.trim() : tpCompany.trim()),
    [tpCompany, tpCustomLab],
  );

  useEffect(() => {
    if (!tpLabDisplayName) {
      setTpLabEmail("");
      setTpLabMobile("");
      return;
    }
    const lab = apiLabs.find((l) => l.name === tpLabDisplayName);
    if (lab) {
      setTpLabEmail(lab.contactEmail || "");
      const ext = lab as ApiTestingLab & { contactPhone?: string; phone?: string };
      setTpLabMobile(String(ext.contactPhone ?? ext.phone ?? ""));
    } else {
      setTpLabEmail("");
      setTpLabMobile("");
    }
  }, [tpLabDisplayName, apiLabs]);

  const tpCaptureInternalSnapshot = () => ({
    tpCompany,
    tpCustomLab,
    tpAgent,
    tpTeamMember,
    tpTestType,
    tpVisitDate,
    tpTestCost,
    tpInvoice,
    tpPayStatus,
    tpAmtPaid,
    tpPayDate,
    tpInternalNotes,
  });

  const tpRestoreInternalSnapshot = (s: Record<string, string>) => {
    setTpCompany(s.tpCompany ?? "");
    setTpCustomLab(s.tpCustomLab ?? "");
    setTpAgent(s.tpAgent ?? "");
    setTpTeamMember(s.tpTeamMember ?? "");
    setTpTestType(s.tpTestType ?? "");
    setTpVisitDate(s.tpVisitDate ?? "");
    setTpTestCost(s.tpTestCost ?? "");
    setTpInvoice(s.tpInvoice ?? "");
    setTpPayStatus(s.tpPayStatus ?? "Pending");
    setTpAmtPaid(s.tpAmtPaid ?? "");
    setTpPayDate(s.tpPayDate ?? "");
    setTpInternalNotes(s.tpInternalNotes ?? "");
  };

  const tpCaptureCustomerSnapshot = () => ({
    tpCustCompany,
    tpCustAgent,
    tpCustVisit,
    tpCustTestType,
    tpCustLocation,
    tpCustMessage,
  });

  const tpRestoreCustomerSnapshot = (s: Record<string, string>) => {
    setTpCustCompany(s.tpCustCompany ?? "");
    setTpCustAgent(s.tpCustAgent ?? "");
    setTpCustVisit(s.tpCustVisit ?? "");
    setTpCustTestType(s.tpCustTestType ?? "");
    setTpCustLocation(s.tpCustLocation ?? "");
    setTpCustMessage(s.tpCustMessage ?? "");
  };

  const tpCaptureTestResultsSnapshot = () => ({
    resultStatus,
    resultRef,
    resultGrade,
    resultWeight,
    resultNotes,
    resultMessage,
  });

  const tpRestoreTestResultsSnapshot = (s: Record<string, string>) => {
    setResultStatus(s.resultStatus ?? "");
    setResultRef(s.resultRef ?? "");
    setResultGrade(s.resultGrade ?? "");
    setResultWeight(s.resultWeight ?? "");
    setResultNotes(s.resultNotes ?? "");
    setResultMessage(s.resultMessage ?? "");
    setResultFiles([null]);
  };

  const tpAcceptResultCertFile = (f: File): boolean => {
    if (f.size > 10 * 1024 * 1024) {
      toast.error("File too large", { description: "Max 10MB" });
      return false;
    }
    if (!/\.(pdf|png|jpe?g)$/i.test(f.name)) {
      toast.error("Invalid file", { description: "PDF/PNG/JPG only" });
      return false;
    }
    return true;
  };

  const tpPickResultCertFile = (onFile: (f: File) => void) => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".pdf,.png,.jpg,.jpeg";
    inp.onchange = () => {
      const f = inp.files?.[0];
      if (!f || !tpAcceptResultCertFile(f)) return;
      onFile(f);
    };
    inp.click();
  };

  const syncThirdPartyTestingToStore = React.useCallback(
    (tests: ApiTestingOrder[]) => {
      tests
        .filter((t) => t.workflow === "third_party_seller_testing")
        .forEach((t) => {
          const record = testingApiDocToRecord(
            t as unknown as Record<string, unknown>
          );
          const keys = [
            t.orderId,
            t.id,
            String((t as { _id?: string })._id || "")
          ].filter(Boolean);
          const uniqueKeys = [...new Set(keys)];
          uniqueKeys.forEach(key => {
            dispatch({
              type: "SET_TESTING_DETAILS",
              payload: { orderId: key, record }
            });
          });
        });
    },
    [dispatch],
  );

  const handleRefreshTestingRecords = async () => {
    setTpTestingRecordsRefreshing(true);
    try {
      const tests = await fetchActiveTests();
      setApiActiveTests(tests);
      syncThirdPartyTestingToStore(tests);
      toast.success("Testing records refreshed");
    } catch (e) {
      toast.error("Could not refresh", { description: e instanceof Error ? e.message : "" });
    } finally {
      setTpTestingRecordsRefreshing(false);
    }
  };

  const panelResultSentVia = useMemo(() => {
    const ext = (testingDetailPanelRow as (ApiTestingOrder & { resultSentVia?: string[] }) | null);
    return Array.isArray(ext?.resultSentVia) ? ext.resultSentVia : [];
  }, [testingDetailPanelRow]);

  const DEFAULT_TP_LAB_NAMES = useMemo(
    () => [
      "Bureau Veritas",
      "SGS Minerals Services",
      "Intertek Minerals",
      "ALS Geochemistry",
      "Alex Stewart International",
      "Actlabs",
      "OMAC Laboratories",
    ],
    [],
  );
  const DEFAULT_TEST_TYPE_NAMES = useMemo(
    () => [
      "Assay fire/wet chemistry",
      "Weight verification",
      "Quality/grade check",
      "XRF analysis",
      "Screening & sizing",
      "Full certification suite",
    ],
    [],
  );

  const tpLabOptions = useMemo(() => {
    const fromApi = apiLabs.map((l) => l.name).filter(Boolean);
    const merged = new Set<string>([...DEFAULT_TP_LAB_NAMES, ...fromApi]);
    return [...merged].sort((a, b) => a.localeCompare(b)).concat(["Other"]);
  }, [apiLabs, DEFAULT_TP_LAB_NAMES]);

  const tpTestTypeOptions = useMemo(() => {
    const custom = apiCustomTestTypes.filter((t) => !DEFAULT_TEST_TYPE_NAMES.includes(t) && t !== "Custom/other");
    const sortedCustom = [...new Set(custom)].sort((a, b) => a.localeCompare(b));
    return [...DEFAULT_TEST_TYPE_NAMES, ...sortedCustom, "Custom/other"];
  }, [apiCustomTestTypes, DEFAULT_TEST_TYPE_NAMES]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [labs, tests, metrics, reports, profiles, regions, customTypes, tpLogistics] = await Promise.all([
          fetchTestingLabs(),
          fetchActiveTests(),
          fetchPartnerMetrics(),
          fetchCertificationReports().catch(() => []),
          fetchPartnerProfiles().catch(() => []),
          fetchPartnerRegions().catch(() => []),
          fetchTestingTestTypes().catch(() => [] as string[]),
          fetchPartnerThirdPartyLogistics().catch(() => []),
        ]);
        if (cancelled) return;
        setApiLabs(labs);
        setApiCustomTestTypes(Array.isArray(customTypes) ? customTypes : []);
        setApiActiveTests(tests);
        syncThirdPartyTestingToStore(tests);
        setPartnerMetrics(metrics);
        setApiReports(Array.isArray(reports) ? reports : []);
        setApiPartnerProfiles(Array.isArray(profiles) ? profiles : []);
        setApiRegions(Array.isArray(regions) ? regions : []);
        if (Array.isArray(tpLogistics) && tpLogistics.length > 0) {
          const logisticsMap: Record<string, import("../../store/dashboardStore").LogisticsDetails> = {};
          tpLogistics.forEach((e) => {
            logisticsMap[e.orderId] = {
              orderId: e.orderId,
              carrierName: e.companyName,
              trackingNumber: e.trackingNumber,
              trackingUrl: e.trackingUrl,
              contactPhone: e.contactPhone,
              contactEmail: e.contactEmail,
              shippingAmount: e.shippingAmount,
              shippingCurrency: e.shippingCurrency,
              qrPayload: e.trackingUrl,
              updatedAt: e.submittedAt,
              shipmentId: e.shipmentId || e.id,
            };
          });
          dispatch({
            type: "HYDRATE_API",
            payload: {
              partnerThirdPartyDetails: tpLogistics as PartnerThirdPartyEntry[],
              logisticsDetails: logisticsMap,
            },
          });
        }
      } catch {
        // fallback to empty/store data
      } finally {
        if (!cancelled) setApiLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [syncThirdPartyTestingToStore]);

  const resolveSellerNameForOrder = useCallback(
    (orderId: string) => {
      const id = String(orderId || "").trim();
      if (!id) return "";
      const match = [...(state.sellOrders ?? []), ...(state.buyOrders ?? [])].find(
        (o) => String(o.id) === id || String((o as { orderId?: string }).orderId ?? "") === id,
      );
      if (!match) return "";
      const seller = (match as { seller?: { name?: string }; sellerName?: string }).seller?.name
        ?? (match as { sellerName?: string }).sellerName;
      return String(seller ?? "").trim();
    },
    [state.sellOrders, state.buyOrders],
  );

  const resolveRegionForOrder = useCallback(
    (orderId: string) => {
      const id = String(orderId || "").trim();
      const match = [...(state.sellOrders ?? []), ...(state.buyOrders ?? [])].find(
        (o) => String(o.id) === id || String((o as { orderId?: string }).orderId ?? "") === id,
      );
      const country = String(
        (match as { country?: string; region?: string; seller?: { country?: string } })?.country
          ?? (match as { region?: string })?.region
          ?? (match as { seller?: { country?: string } })?.seller?.country
          ?? "",
      ).trim();
      return country.toLowerCase();
    },
    [state.sellOrders, state.buyOrders],
  );

  const activeTestingOrders: ActiveTestingOrder[] = useMemo(() => {
    if (apiActiveTests.length === 0) return state.activeTestingOrders ?? [];
    return apiActiveTests.map((t) => {
      const ext = t as ApiTestingOrder & Record<string, unknown>;
      const labFromApi =
        String(t.company ?? "") === "Other"
          ? String(t.customLabName ?? t.labName ?? "").trim()
          : String(t.company ?? t.labName ?? "").trim();
      const pipelineStatus =
        t.status === "completed"
          ? "Completed"
          : t.status === "in_progress" || t.status === "in-progress"
            ? "In Progress"
            : "Pending";
      return {
        id: t.id,
        orderId: t.orderId,
        buyerSellerName: resolveSellerNameForOrder(t.orderId) || "—",
        mineralType: t.mineral,
        quantity: t.sampleWeight,
        labName: labFromApi || t.labName || "—",
        testingPartner: String(t.company ?? "SGS"),
        trackingNumber: "",
        courierCompany: "",
        shipmentStatus: t.status,
        expectedDeliveryDate: "",
        deliveredDate: t.completedAt ?? "",
        sampleReceivedDate: String(ext.sampleReceivedDate ?? t.submittedAt ?? ""),
        testingStartDate: String(ext.testingStartDate ?? t.visitDate ?? ""),
        testingStatus: pipelineStatus,
        certificationStatus: t.status === "completed" ? "Issued" : "Pending",
        testingFee: t.testCost != null ? String(t.testCost) : "",
        paymentStatus: String(t.payStatus ?? "Pending"),
        currency: String(ext.currency ?? "USD"),
        contactPerson: String(t.agent ?? ""),
        labPhone: String(ext.labPhone ?? ext.contactPhone ?? ""),
        labEmail: String(ext.labEmail ?? ext.contactEmail ?? ""),
        labAddress: String(t.customerLocation ?? ""),
        labRegistrationNumber: String(ext.labRegistrationNumber ?? ""),
        region: resolveRegionForOrder(t.orderId),
      } as ActiveTestingOrder;
    });
  }, [apiActiveTests, state.activeTestingOrders, resolveSellerNameForOrder, resolveRegionForOrder]);

  const filteredActiveTestingOrders = useMemo(() => {
    let list = activeTestingOrders;
    if (regionFilter !== "all") {
      const rf = regionFilter.toLowerCase();
      list = list.filter((o) => {
        const r = String((o as ActiveTestingOrder & { region?: string }).region ?? "").toLowerCase();
        if (!r) return false;
        return r === rf || r.includes(rf) || rf.includes(r);
      });
    }
    if (testingStatusFilter !== "all") {
      list = list.filter((o) => {
        const st = String(o.testingStatus ?? "").toLowerCase();
        if (testingStatusFilter === "pending") return st === "pending";
        if (testingStatusFilter === "in_progress") return st === "in progress";
        if (testingStatusFilter === "completed") return st === "completed";
        return true;
      });
    }
    const q = activeTestingSearch.trim().toLowerCase();
    if (!q) return list;
    const tokens = q.split(/\s+/).filter(Boolean);
    return list.filter((o) => {
      const haystack = [
        o.orderId,
        o.buyerSellerName,
        o.mineralType,
        o.labName,
        o.testingPartner,
        o.contactPerson,
        o.trackingNumber,
        o.courierCompany,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    });
  }, [activeTestingOrders, activeTestingSearch, regionFilter, testingStatusFilter]);

  /** Real-time test requests from API – mapped for display. */
  const displayTestRequests: TestRequestRow[] = useMemo(() => {
    return apiActiveTests.map((t) => {
      const submitted = t.submittedAt ? new Date(t.submittedAt).getTime() : Date.now();
      const daysAgo = Math.floor((Date.now() - submitted) / 86400000);
      const requested = daysAgo === 0 ? "Today" : daysAgo === 1 ? "1d ago" : `${daysAgo}d ago`;
      const statusMap: Record<string, string> = {
        completed: "Completed",
        "in_progress": "Testing",
        pending: "Awaiting Sample",
      };
      const status = statusMap[t.status] ?? t.status;
      const remaining = t.status === "completed" ? "Done" : t.progress >= 90 ? "Soon" : "—";
      return {
        id: t.id,
        orderId: t.orderId,
        mineral: t.mineral,
        type: t.testType || "Purity",
        status,
        progress: t.progress ?? (t.status === "completed" ? 100 : 50),
        location: t.labName,
        priority: "Medium",
        requested,
        remaining,
      };
    });
  }, [apiActiveTests]);

  /** Real-time performance chart data from partnerMetrics (API performanceChartData or fallback to summary). */
  const performanceDataFromApi = useMemo(() => {
    if (!partnerMetrics) return [];
    const chartData = partnerMetrics.performanceChartData;
    if (chartData && chartData.length > 0) return chartData;
    const m = partnerMetrics;
    return [
      { month: "Labs", score: m.totalLabs, tat: 0, retest: 0, volume: m.totalLabs },
      { month: "Active", score: m.activeTests, tat: 0, retest: 0, volume: m.activeTests },
      { month: "Completed", score: m.completedTests, tat: 0, retest: 0, volume: m.completedTests },
      { month: "Pending", score: m.pendingTests, tat: 0, retest: 0, volume: m.pendingTests },
    ];
  }, [partnerMetrics]);

  /** Partner logo URL from API for selected partner. */
  const selectedPartnerLogo = useMemo(() => {
    const name = selectedPartner === "SGS" ? "SGS" : otherPartnerName.trim() || "Other";
    const profile = apiPartnerProfiles.find((p) => p.name === name || p.displayName?.includes(name));
    return profile?.logoUrl ?? "https://images.unsplash.com/photo-1579389083046-e3df9c2b3325?w=200&h=200&fit=crop";
  }, [selectedPartner, otherPartnerName, apiPartnerProfiles]);

  /** Region filter options from API (real-time). */
  const regionOptions = apiRegions.length > 0
    ? apiRegions
    : [{ value: "all", label: "All Regions" }, { value: "asia", label: "Asia" }, { value: "africa", label: "Africa" }, { value: "eu", label: "EU" }];

  type FinanceEntry = { id: string; date: string; desc: string; amount: string; status: string; method: string };
  const transactionsFromStore = state.transactions.slice(0, 20).map((t) => ({
    id: t.id,
    date: t.date || "—",
    desc: `${t.mineral} — ${t.orderId || ""}`.trim() || "Transaction",
    amount: t.finalAmount || "$0",
    status: t.status === "Completed" ? "Paid" : t.status === "Failed" ? "Failed" : "Pending",
    method: t.method || "Settlement",
  })) as FinanceEntry[];
  const [financeTransactions, setFinanceTransactions] = useState<FinanceEntry[]>(transactionsFromStore);
  useEffect(() => {
    if (transactionsFromStore.length > 0) {
      setFinanceTransactions(transactionsFromStore);
    }
  }, [state.transactions]);
  const [editingFinanceId, setEditingFinanceId] = useState<string | null>(null);
  const [financeForm, setFinanceForm] = useState({ desc: "", amount: "", date: "", method: "Settlement", status: "Pending" });

  const handleFinanceRowClick = (txn: FinanceEntry) => {
    setEditingFinanceId(txn.id);
    setFinanceForm({
      desc: txn.desc,
      amount: txn.amount.replace(/^\$/, ""),
      date: txn.date,
      method: txn.method,
      status: txn.status,
    });
  };

  const saveFinanceDetail = () => {
    const trimmedDesc = financeForm.desc.trim();
    const trimmedAmount = financeForm.amount.trim();
    const trimmedDate = financeForm.date.trim();
    if (!trimmedDesc || !trimmedAmount || !trimmedDate) {
      toast.error("Missing fields", { description: "Please fill Description, Amount, and Date." });
      return;
    }
    const amountDisplay = trimmedAmount.startsWith("$") ? trimmedAmount : `$${trimmedAmount}`;
    if (editingFinanceId) {
      setFinanceTransactions((prev) =>
        prev.map((t) =>
          t.id === editingFinanceId
            ? { ...t, date: trimmedDate, desc: trimmedDesc, amount: amountDisplay, status: financeForm.status, method: financeForm.method }
            : t
        )
      );
      toast.success("Changes saved", { description: `${editingFinanceId} — ${trimmedDesc}` });
    } else {
      const id = `TXN-${9000 + financeTransactions.length}`;
      setFinanceTransactions((prev) => [
        ...prev,
        { id, date: trimmedDate, desc: trimmedDesc, amount: amountDisplay, status: financeForm.status, method: financeForm.method },
      ]);
      toast.success("Finance detail added", { description: `${id} — ${trimmedDesc}` });
    }
    setFinanceForm({ desc: "", amount: "", date: "", method: "Settlement", status: "Pending" });
    setEditingFinanceId(null);
  };

  const cancelEditFinance = () => {
    setEditingFinanceId(null);
    setFinanceForm({ desc: "", amount: "", date: "", method: "Settlement", status: "Pending" });
  };

  const [paymentLink, setPaymentLink] = useState("");
  const [logisticsLink, setLogisticsLink] = useState("");
  const [proofDocNames, setProofDocNames] = useState<string[]>([]);
  const [accountManagerLogsOpen, setAccountManagerLogsOpen] = useState(false);

  const handleExportPartnerData = () => {
    const escapeCsv = (v: string | undefined) => {
      const s = String(v ?? "").replace(/"/g, '""');
      return `"${s}"`;
    };
    const rows: string[] = [
      ["Partner", "Region Filter", "Order ID", "Company", "Status", "Tracking", "Submitted", "Delivery", "Documents"].map(escapeCsv).join(","),
      ...partnerThirdPartyDetails.map((e) =>
        [
          displayPartnerName,
          regionFilter,
          e.orderId,
          e.companyName ?? "",
          e.status ?? "",
          e.trackingNumber ?? "",
          e.submittedAt ?? "",
          e.expectedDeliveryDate ?? e.deliveredAt ?? "",
          (e.uploadedDocuments ?? []).join("; "),
        ].map(escapeCsv).join(",")
      ),
    ];
    if (partnerThirdPartyDetails.length === 0) {
      rows.push([displayPartnerName, regionFilter, "—", "—", "—", "—", "—", "—", "No entries"].map(escapeCsv).join(","));
    }
    const csv = rows.join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Partner-Export-${displayPartnerName.replace(/\s+/g, "-")}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Export started", { description: `${partnerThirdPartyDetails.length} 3rd party entries exported as CSV.` });
  };
  const proofFileInputRef = React.useRef<HTMLInputElement>(null);
  /** For "Upload new version" in Documents uploaded card: which row is being replaced (ref so handler always sees latest). */
  const documentUploadForRowRef = React.useRef<{ entryId: string; testingId?: string; label: string; currentValue?: string } | null>(null);
  const documentUploadRef = React.useRef<HTMLInputElement>(null);

  const documentFieldForLabel = (label: string): "assayRequest" | "invoice" | "labReportPdf" | "certificatePdf" | null => {
    if (/assay/i.test(label)) return "assayRequest";
    if (/invoice/i.test(label)) return "invoice";
    if (/lab report/i.test(label)) return "labReportPdf";
    if (/final certificate|certificate/i.test(label)) return "certificatePdf";
    return null;
  };

  const isLikelyUrl = (value?: string) => !!value && /^(https?:\/\/|data:|blob:)/i.test(value);

  const handleViewDocument = (label: string, value?: string) => {
    if (!value) {
      toast.error("No document found", { description: `${label} is not available for this shipment.` });
      return;
    }
    if (!isLikelyUrl(value)) {
      toast.error("Preview unavailable", { description: `${label} does not have a file URL yet. Upload a new version to attach a file.` });
      return;
    }
    window.open(value, "_blank", "noopener,noreferrer");
  };

  const handleDownloadDocument = (label: string, value?: string) => {
    if (!value) {
      toast.error("No document found", { description: `${label} is not available for download.` });
      return;
    }
    if (!isLikelyUrl(value)) {
      toast.error("Download unavailable", { description: `${label} does not have a downloadable file URL yet.` });
      return;
    }
    const a = document.createElement("a");
    a.href = value;
    const fallbackName = `${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`;
    a.download = value.split("/").pop() || fallbackName;
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleDeleteDocument = async (entryId: string, testingId: string | undefined, label: string, currentValue?: string) => {
    const entry = state.partnerThirdPartyDetails.find((x) => x.id === entryId);
    if (!entry) return;

    const docs = entry.uploadedDocuments ?? [];
    const updatedDocs = currentValue ? docs.filter((d) => d !== currentValue) : docs;
    dispatch({ type: "UPDATE_PARTNER_THIRD_PARTY", payload: { ...entry, uploadedDocuments: updatedDocs } });

    const field = documentFieldForLabel(label);
    if (testingId && field) {
      try {
        await updateTestingOrder(testingId, { [field]: "" });
        setApiActiveTests((prev) => prev.map((t) => (t.id === testingId ? ({ ...t, [field]: "" } as ApiTestingOrder) : t)));
      } catch {
        toast.error("Removed locally only", { description: "Failed to sync deletion to server record." });
      }
    }

    toast.success("Document deleted", { description: `${label} removed.` });
  };

  const handleDocumentNewVersionUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = documentUploadForRowRef.current;
    if (!file || !target) return;
    documentUploadForRowRef.current = null;
    const entry = state.partnerThirdPartyDetails.find((x) => x.id === target.entryId);
    if (!entry) return;
    const mappedField = documentFieldForLabel(target.label);
    let newName = file.name;
    if (target.testingId && mappedField) {
      try {
        if (mappedField === "labReportPdf") {
          const res = await uploadTestingReportFile(target.testingId, file);
          newName = res.reportFileName || file.name;
          await updateTestingOrder(target.testingId, {
            labReportPdf: newName,
            reportFileName: newName,
          });
        } else {
          const uploaded = await uploadFile(file, {
            scope: "admin",
            module: "admin",
            category: "testing-documents",
            subfolder: target.testingId,
            title: target.label,
          });
          newName = uploaded.url || file.name;
          await updateTestingOrder(target.testingId, { [mappedField]: newName });
        }
        setApiActiveTests((prev) =>
          prev.map((t) => (t.id === target.testingId ? ({ ...t, [mappedField]: newName } as ApiTestingOrder) : t)),
        );
        const tests = await fetchActiveTests();
        setApiActiveTests(tests);
        syncThirdPartyTestingToStore(tests);
      } catch (err) {
        toast.error("Upload failed", {
          description: err instanceof Error ? err.message : "Could not upload document to server.",
        });
        e.target.value = "";
        return;
      }
    }
    const docs = entry.uploadedDocuments ?? [];
    const updated = target.currentValue
      ? docs.map((d) => (d === target.currentValue ? newName : d))
      : [...docs, newName];
    dispatch({ type: "UPDATE_PARTNER_THIRD_PARTY", payload: { ...entry, uploadedDocuments: updated } });

    const isCertificate = /final certificate|certificate/i.test(target.label);
    const isLabReport = /lab report/i.test(target.label);
    if ((isCertificate || isLabReport) && entry.orderId) {
      const order = [...(state.buyOrders ?? []), ...(state.sellOrders ?? [])].find((o) => o.id === entry.orderId);
      if (order) {
        const sentType = isCertificate ? ("testing_certificate" as const) : ("lab_report" as const);
        const label = isCertificate ? "Final Certificate" : "Lab Report";
        const dateStr = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) + " • " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
        const newSent = { type: sentType, label: `${label}: ${newName}`, date: dateStr, channel: "Dashboard", detail: `Uploaded in Testing & Certification for order ${entry.orderId}` };
        const existing = order.sentToUser ?? [];
        const updatedSent = [...existing, newSent];
        dispatch({ type: "UPDATE_ORDER", payload: { ...order, sentToUser: updatedSent } });
        apiUpdateOrder(order.id, { sentToUser: updatedSent }).catch(() => toast.error("Failed to save"));
        toast.success("Document uploaded and sent to end user", { description: `${target.label} will appear in the app for order ${entry.orderId}.` });
      } else {
        toast.success("New version uploaded", { description: `${target.label}: ${newName}. Link order ${entry.orderId} in Orders to send to user.` });
      }
    } else {
      toast.success("New version uploaded", { description: `${target.label}: ${newName}` });
    }
    e.target.value = "";
  };
  const handleProofUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files?.length) {
      const names = Array.from(files).map((f) => f.name);
      setProofDocNames((prev) => [...prev, ...names]);
      toast.success("Document uploaded for proof", { description: names.join(", ") });
    }
    e.target.value = "";
  };
  const handleSendPaymentLink = () => {
    const link = paymentLink.trim();
    if (!link) {
      toast.error("Enter a payment link", { description: "Paste the payment URL to send to the partner." });
      return;
    }
    toast.success("Payment link sent", { description: `Link sent to ${displayPartnerName}. Partner can use it for payment.` });
    setPaymentLink("");
  };
  const handleSendLogisticsLink = () => {
    const link = logisticsLink.trim();
    if (!link) {
      toast.error("Enter a logistics link", { description: "Paste the tracking or logistics URL to send to the partner." });
      return;
    }
    toast.success("Logistics link sent", { description: `Link sent to ${displayPartnerName}. Partner can use it for shipment tracking.` });
    setLogisticsLink("");
  };

  const emptyThirdPartyForm = {
    orderId: "", companyName: "", trackingNumber: "", trackingUrl: "",
    contactPhone: "", contactEmail: "", companyDetails: "", uploadedDocuments: "",
    status: "Pending" as PartnerThirdPartyStatus,
    expectedDeliveryDate: "", deliveredAt: "", testingPartner: "SGS",
    shippingAmount: "", shippingCurrency: "USD",
  };
  const [editingThirdPartyId, setEditingThirdPartyId] = useState<string | null>(null);
  const [thirdPartyForm, setThirdPartyForm] = useState(emptyThirdPartyForm);
  const [selectedThirdPartyForDetail, setSelectedThirdPartyForDetail] = useState<PartnerThirdPartyEntry | null>(null);
  const partnerThirdPartyDetails = state.partnerThirdPartyDetails ?? [];
  /** 3rd party overview stats for summary cards on Overview and 3rd Party Details tabs. */
  const thirdPartyOverviewStats = React.useMemo(() => {
    const inTransit = partnerThirdPartyDetails.filter((e) => e.status === "In transit").length;
    const delivered = partnerThirdPartyDetails.filter((e) => e.status === "Delivered").length;
    const testing = partnerThirdPartyDetails.filter((e) => e.status === "Sample received at lab").length;
    const pending = partnerThirdPartyDetails.filter((e) => !e.status || e.status === "Pending" || (e.status !== "In transit" && e.status !== "Delivered" && e.status !== "Sample received at lab")).length;
    return {
      total: partnerThirdPartyDetails.length,
      inTransit,
      delivered,
      testing,
      pending,
    };
  }, [partnerThirdPartyDetails]);

  const dashboardContactedSells = useMemo(
    () => (state.sellOrders ?? []).filter((o) => String(o.status) === "Dashboard Contacted"),
    [state.sellOrders],
  );
  const tpOrderIdSet = useMemo(() => new Set(thirdPartySellerTests.map((t) => t.orderId)), [thirdPartySellerTests]);
  const tpStatTotalEntries = dashboardContactedSells.length;
  const tpStatAwaitingInternal = dashboardContactedSells.filter((o) => !tpOrderIdSet.has(o.id)).length;
  const tpStatInProgress = thirdPartySellerTests.length;
  const tpStatVerifiedCount = thirdPartySellerTests.filter((t) => t.isVerified).length;
  const tpStatSentCount = thirdPartySellerTests.filter((t) => Array.isArray(t.sentVia) && t.sentVia.length > 0).length;

  const tpCurrentDoc = useMemo(
    () => (tpActiveId ? thirdPartySellerTests.find((t) => t.id === tpActiveId) ?? null : null),
    [tpActiveId, thirdPartySellerTests],
  );
  const tpSavedAdditionalReports = useMemo(() => {
    const raw = (tpCurrentDoc as ApiTestingOrder & { additionalTestReports?: { fileName?: string }[] })
      ?.additionalTestReports;
    if (!Array.isArray(raw)) return [];
    return raw.map((r) => String(r?.fileName ?? "").trim()).filter(Boolean);
  }, [tpCurrentDoc]);
  const tpSavedCertList = useMemo(() => {
    const names: string[] = [];
    const primary = String(tpCurrentDoc?.reportFileName ?? "").trim();
    if (primary) names.push(primary);
    for (const name of tpSavedAdditionalReports) {
      if (name && !names.includes(name)) names.push(name);
    }
    return names;
  }, [tpCurrentDoc, tpSavedAdditionalReports]);
  const tpPendingCertFiles = useMemo(
    () =>
      resultFiles
        .map((file, slotIndex) => (file ? { file, slotIndex } : null))
        .filter((x): x is { file: File; slotIndex: number } => x != null),
    [resultFiles],
  );
  const tpAddPendingCertFile = (file: File) => {
    setResultFiles((prev) => {
      const emptyIdx = prev.findIndex((f) => f == null);
      if (emptyIdx >= 0) {
        const next = [...prev];
        next[emptyIdx] = file;
        return next;
      }
      if (prev.length >= 5) {
        toast.error("Maximum 5 new files", { description: "Save or remove a file before adding more." });
        return prev;
      }
      return [...prev, file];
    });
  };
  /** True only after internal details exist on the server record (not merely when a draft row id exists). */
  const tpInternalSaved = !!(
    tpActiveId &&
    tpCurrentDoc &&
    (Boolean(tpCurrentDoc.internalSavedAt) ||
      (String(tpCurrentDoc.company ?? tpCurrentDoc.customLabName ?? "").trim() !== "" &&
        String(tpCurrentDoc.agent ?? "").trim() !== "" &&
        String(tpCurrentDoc.visitDate ?? "").trim() !== "" &&
        String(tpCurrentDoc.testType ?? "").trim() !== ""))
  );
  const tpIsVerified = !!tpCurrentDoc?.isVerified;
  const tpSentVia = (tpCurrentDoc?.sentVia as ("app" | "email")[] | undefined) ?? [];
  const tpInternalFieldsEditable = !tpInternalSaved || tpEditInternal;
  const tpCustomerFieldsEditable = tpInternalSaved && tpEditCustomer;
  const tpTestResultsFieldsEditable = tpEditTestResults;

  const tpDeriveCertificationStatus = React.useCallback((status: string, fallback = "") => {
    const s = String(status).trim();
    if (s === "Pass" || s === "Conditional pass") return "Issued";
    if (s === "Fail") return "Rejected";
    if (s === "Awaiting results") return "Not Issued";
    return fallback;
  }, []);

  const tpSyncTestingDetailsToSharedOrder = React.useCallback(
    (overrides?: { testResultStatus?: string; certificationStatus?: string }) => {
      if (!tpOrder) return;
      const sharedSellOrder =
        state.sellOrders.find((o) => String(o.id) === String(tpOrder.id)) ??
        state.sellOrders.find((o) => String(o.orderId ?? "") === String(tpOrder.orderId ?? ""));
      const baseOrder = (sharedSellOrder ?? ({ ...(tpOrder as unknown as Order), type: "Sell" } as Order)) as Order & {
        testingDetails?: Record<string, unknown>;
      };
      const lab = tpCompany === "Other" ? tpCustomLab.trim() : tpCompany;
      const nextResultStatus = overrides?.testResultStatus ?? resultStatus.trim();
      const nextCertificationStatus =
        overrides?.certificationStatus ??
        tpDeriveCertificationStatus(
          nextResultStatus,
          String(
            (tpCurrentDoc as { certificationStatus?: string } | null)?.certificationStatus ??
              (tpOrder as { certificationStatus?: string } | null)?.certificationStatus ??
              "",
          ),
        );

      dispatch({
        type: "UPDATE_ORDER",
        payload: {
          ...baseOrder,
          testingDetails: {
            ...((baseOrder.testingDetails ?? {}) as Record<string, unknown>),
            orderId: tpOrder.id,
            testingCompany: lab,
            labName: lab,
            agentName: tpAgent.trim(),
            agentPhone: "",
            contactPerson: tpAgent.trim(),
            visitDateTime: tpVisitDate,
            testingStartDate: tpVisitDate,
            sampleReceivedDate: tpVisitDate,
            testType: tpTestType,
            testingAmount: tpTestCost,
            paymentStatus: tpPayStatus,
            invoiceNumber: tpInvoice,
            visitLocation: tpCustLocation,
            customerLocation: tpCustLocation,
            internalNotes: tpInternalNotes,
            testResultStatus: nextResultStatus,
            certificationStatus: nextCertificationStatus,
            savedAt: new Date().toISOString(),
            isConfirmed: true,
            internal: {
              company: lab,
              agent: tpAgent.trim(),
              teamMember: tpTeamMember.trim(),
              testType: tpTestType,
              visitDate: tpVisitDate,
              testingCost: tpTestCost,
              testCost: tpTestCost,
              invoiceNumber: tpInvoice,
              invoice: tpInvoice,
              testingPayStatus: tpPayStatus,
              payStatus: tpPayStatus,
              amtPaid: tpAmtPaid,
              payDate: tpPayDate,
              notes: tpInternalNotes,
              fileName: tpReportFile?.name || tpCurrentDoc?.reportFileName || "",
              testResultStatus: nextResultStatus,
              testResultRef: resultRef.trim(),
              testResultGrade: resultGrade.trim(),
              testResultWeight: resultWeight.trim(),
              testResultNotes: resultNotes.trim(),
            },
            customer: {
              company: tpCustCompany,
              agent: tpCustAgent || tpAgent.trim(),
              visitDate: tpCustVisit || tpVisitDate,
              testType: tpCustTestType || tpTestType,
              location: tpCustLocation,
              message: tpCustMessage,
            },
          },
        } as Order,
      });
    },
    [
      dispatch,
      resultGrade,
      resultNotes,
      resultRef,
      resultStatus,
      resultWeight,
      state.sellOrders,
      tpCompany,
      tpCurrentDoc,
      tpCustAgent,
      tpCustCompany,
      tpCustLocation,
      tpCustMessage,
      tpCustTestType,
      tpCustVisit,
      tpCustomLab,
      tpDeriveCertificationStatus,
      tpInvoice,
      tpOrder,
      tpPayDate,
      tpPayStatus,
      tpReportFile,
      tpTeamMember,
      tpTestCost,
      tpTestType,
      tpVisitDate,
      tpAgent,
      tpInternalNotes,
      tpAmtPaid,
    ],
  );

  const tpFormatVisit = (iso: string) => {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    } catch {
      return iso;
    }
  };

  const tpLabPreviewMessage = useMemo(() => {
    const oid = tpOrder
      ? String((tpOrder as { orderId?: string }).orderId ?? tpOrder.id ?? "—")
      : "—";
    const visitStr = tpVisitDate ? tpFormatVisit(tpVisitDate) : "—";
    const agentLine = tpAgent.trim() || "—";
    return `Testing assignment for order ${oid}: Visit on ${visitStr}, Test: ${tpTestType || "—"}, Agent: ${agentLine}`;
  }, [tpOrder, tpVisitDate, tpTestType, tpAgent]);

  const tpOutlineBtnFull: React.CSSProperties = {
    background: "transparent",
    border: "1px solid var(--border)",
    color: "var(--foreground)",
    padding: "10px 16px",
    borderRadius: "6px",
    cursor: "pointer",
    fontSize: "14px",
    width: "100%",
  };

  const tpUnsavedBlocksSend = () => {
    if (tpInternalSaved && tpEditInternal && tpInternalSnapshotRef.current) {
      const cur = tpCaptureInternalSnapshot();
      if (JSON.stringify(cur) !== JSON.stringify(tpInternalSnapshotRef.current)) {
        toast.error("You have unsaved changes — save before resending", {
          description: "Save or cancel your Internal Details edits first.",
        });
        return true;
      }
    }
    if (tpInternalSaved && tpEditCustomer && tpCustomerSnapshotRef.current) {
      const cur = tpCaptureCustomerSnapshot();
      if (JSON.stringify(cur) !== JSON.stringify(tpCustomerSnapshotRef.current)) {
        toast.error("You have unsaved changes — save before resending", {
          description: "Save or cancel your Customer Details edits first.",
        });
        return true;
      }
    }
    if (tpEditTestResults && tpTestResultsSnapshotRef.current) {
      const cur = tpCaptureTestResultsSnapshot();
      if (JSON.stringify(cur) !== JSON.stringify(tpTestResultsSnapshotRef.current)) {
        toast.error("You have unsaved changes — save before resending", {
          description: "Save or cancel your Test Results edits first.",
        });
        return true;
      }
    }
    return false;
  };

  const tpSendLabChannel = (channel: "email" | "sms") => {
    if (tpUnsavedBlocksSend()) return;
    const msg = tpLabPreviewMessage.trim();
    if (!msg) {
      toast.error("Message is empty", { description: "Complete internal visit details to build the lab message." });
      return;
    }
    if (channel === "email") {
      const email = tpLabEmail.trim();
      if (!email) {
        toast.error("Lab email required", { description: "Enter the lab email or select a lab with contact email." });
        return;
      }
      if (tpLabSendLog.length > 0 && tpLabLastSentBody === msg) {
        toast.error("No changes since last send");
        return;
      }
      const subject = encodeURIComponent("Testing assignment");
      const body = encodeURIComponent(msg);
      window.open(`mailto:${email}?subject=${subject}&body=${body}`, "_blank", "noopener,noreferrer");
    } else {
      const mobile = tpLabMobile.replace(/\s/g, "");
      if (!mobile) {
        toast.error("Lab mobile required", { description: "Enter the lab mobile number for SMS." });
        return;
      }
      if (tpLabSendLog.length > 0 && tpLabLastSentBody === msg) {
        toast.error("No changes since last send");
        return;
      }
      window.open(`sms:${mobile}?&body=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
    }
    const at = new Date().toISOString();
    setTpLabSendLog((prev) => [...prev, { channel, at }]);
    setTpLabLastSentBody(msg);
    setTpWarnResendLab(false);
    toast.success(channel === "email" ? "Email compose opened" : "SMS compose opened", {
      description: "Complete send from your device.",
    });
  };

  const tpResendLab = (channel: "email" | "sms") => tpSendLabChannel(channel);

  const tpFormatSentAt = (iso: string) => {
    try {
      return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    } catch {
      return iso;
    }
  };

  const tpBuildCustomerMessage = (lab: string, visit: string, test: string, agent: string, loc: string) => {
    let m = `Testing team from ${lab} will visit on ${tpFormatVisit(visit)}. Test: ${test} · Agent: ${agent}`;
    if (loc.trim()) m += ` · Location: ${loc.trim()}`;
    return m;
  };

  const tpFillFromDoc = (t: ApiTestingOrder) => {
    const ext = t as ApiTestingOrder & {
      testingCost?: number | string | null;
      invoiceNumber?: string | null;
      testingPayStatus?: string | null;
      visitLocation?: string | null;
      testResultStatus?: string | null;
      testResultRef?: string | null;
      testResultGrade?: string | null;
      testResultWeight?: string | null;
      testResultNotes?: string | null;
      resultSentVia?: string[] | null;
    };
    const companyVal = ext.company || ext.labName || "";
    setTpCompany(companyVal);
    setTpCustomLab(ext.customLabName || "");
    setTpAgent(ext.agent || "");
    setTpTeamMember(ext.teamMember || "");
    setTpTestType(ext.testType || "");
    setTpVisitDate(ext.visitDate || "");
    const costRaw = ext.testingCost ?? ext.testCost;
    setTpTestCost(costRaw != null && costRaw !== "" ? String(costRaw) : "");
    setTpInvoice(String(ext.invoiceNumber ?? ext.invoice ?? ""));
    setTpPayStatus(String(ext.testingPayStatus ?? ext.payStatus ?? "Pending"));
    setTpAmtPaid(ext.amtPaid != null ? String(ext.amtPaid) : "");
    setTpPayDate(ext.payDate || "");
    setTpInternalNotes(ext.internalNotes || "");
    setTpReportFile(null);
    const lab = (ext.company === "Other" && ext.customLabName) ? ext.customLabName : (ext.company || ext.labName || "");
    const visitLoc = String(ext.customerLocation ?? ext.visitLocation ?? "");
    setTpCustCompany(ext.customerCompany || lab);
    setTpCustAgent(ext.customerAgent || ext.agent || "");
    setTpCustVisit(ext.customerVisitDate || ext.visitDate || "");
    setTpCustTestType(ext.customerTestType || ext.testType || "");
    setTpCustLocation(visitLoc);
    setTpCustMessage(
      ext.customerMessage ||
        tpBuildCustomerMessage(lab, ext.visitDate || "", ext.testType || "", ext.agent || "", visitLoc),
    );
    const trs = String(ext.testResultStatus ?? "");
    setResultStatus(trs);
    setResultRef(String(ext.testResultRef ?? ""));
    setResultGrade(String(ext.testResultGrade ?? ""));
    setResultWeight(String(ext.testResultWeight ?? ""));
    setResultNotes(String(ext.testResultNotes ?? ""));
    setResultFiles([null]);
    const rsv = Array.isArray(ext.resultSentVia) ? ext.resultSentVia.filter(Boolean) : [];
    setResultSentViaChannels(rsv);
    if (trs.trim()) {
      setResultMessage(
        tpBuildDefaultResultMessage(
          ext.orderId,
          trs,
          String(ext.testResultGrade ?? ""),
          String(ext.testResultRef ?? ""),
        ),
      );
    } else {
      setResultMessage("");
    }
    setTpEditInternal(false);
    setTpEditCustomer(false);
    setTpEditTestResults(false);
    setTpLabSendLog([]);
    setTpLabLastSentBody(null);
    setTpSellerNotifyHistory([]);
    setTpSellerLastSentBody(null);
    setTpResultNotifyHistory([]);
    setTpResultLastSentBody(null);
    setTpWarnResendLab(false);
    setTpWarnResendSellerVisit(false);
    setTpWarnResendSellerResult(false);
    setTpInternalLastEditedAt(null);
    setTpCustomerLastEditedAt(null);
    setTpTestResultsLastEditedAt(null);
    tpInternalSnapshotRef.current = null;
    tpCustomerSnapshotRef.current = null;
    tpTestResultsSnapshotRef.current = null;
  };

  const tpResetFormForOrder = (o: ApiOrderThirdPartyTesting) => {
    setTpLoadedExistingTestingRecord(false);
    setTpActiveId(null);
    setTpCompany("");
    setTpCustomLab("");
    setTpAgent("");
    setTpTeamMember("");
    setTpTestType("");
    setTpVisitDate("");
    setTpTestCost("");
    setTpInvoice("");
    setTpPayStatus("Pending");
    setTpAmtPaid("");
    setTpPayDate("");
    setTpInternalNotes("");
    setTpReportFile(null);
    setTpCustCompany("");
    setTpCustAgent("");
    setTpCustVisit("");
    setTpCustTestType("");
    setTpCustLocation(o.siteLocation || "");
    setTpCustMessage("");
    setTpFieldErrors({});
    setResultStatus("");
    setResultRef("");
    setResultGrade("");
    setResultWeight("");
    setResultNotes("");
    setResultFiles([null]);
    setResultMessage("");
    setResultSentViaChannels([]);
    setTpEditInternal(false);
    setTpEditCustomer(false);
    setTpEditTestResults(false);
    setTpInternalLastEditedAt(null);
    setTpCustomerLastEditedAt(null);
    setTpTestResultsLastEditedAt(null);
    setTpLabSendLog([]);
    setTpLabLastSentBody(null);
    setTpSellerNotifyHistory([]);
    setTpSellerLastSentBody(null);
    setTpResultNotifyHistory([]);
    setTpResultLastSentBody(null);
    setTpWarnResendLab(false);
    setTpWarnResendSellerVisit(false);
    setTpWarnResendSellerResult(false);
    tpInternalSnapshotRef.current = null;
    tpCustomerSnapshotRef.current = null;
    tpTestResultsSnapshotRef.current = null;
  };

  const handleTpAddLab = async () => {
    const n = tpNewLabName.trim();
    if (!n) {
      toast.error("Lab name required");
      return;
    }
    setTpAddLabLoading(true);
    try {
      await createTestingLab({ name: n, location: tpNewLabLocation.trim() || undefined });
      const labs = await fetchTestingLabs();
      setApiLabs(labs);
      setTpCompany(n);
      setTpNewLabName("");
      setTpNewLabLocation("");
      setTpAddLabOpen(false);
      toast.success("Testing lab added", { description: n });
    } catch (e) {
      toast.error("Could not add lab", { description: e instanceof Error ? e.message : "" });
    } finally {
      setTpAddLabLoading(false);
    }
  };

  const handleTpAddTestType = async () => {
    const n = tpNewTypeName.trim();
    if (!n) {
      toast.error("Test type name required");
      return;
    }
    setTpAddTypeLoading(true);
    try {
      await createTestingTestType(n);
      setApiCustomTestTypes((prev) => [...new Set([...prev, n])].sort((a, b) => a.localeCompare(b)));
      setTpTestType(n);
      setTpNewTypeName("");
      setTpAddTypeOpen(false);
      toast.success("Test type added", { description: n });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (msg.includes("409") || msg.includes("Already")) toast.info("That test type already exists");
      else toast.error("Could not add test type", { description: msg });
    } finally {
      setTpAddTypeLoading(false);
    }
  };

  const tpLoadSellOrder = async (orderIdOverride?: string) => {
    const raw = (orderIdOverride ?? tpOrderIdInput).trim();
    if (!raw) {
      toast.error("Enter sell order ID", { description: "Sell order required for 3rd party testing." });
      return;
    }
    setTpLookupLoading(true);
    setTpFieldErrors({});
    try {
      let o: ApiOrderThirdPartyTesting | null = null;
      try {
        o = (await fetchOrder(raw)) as ApiOrderThirdPartyTesting;
      } catch {
        o = null;
      }
      if (!o) {
        const sells = state.sellOrders ?? [];
        const found = sells.find(
          (ord) =>
            ord.type === "Sell" &&
            (String(ord.id) === raw || String(ord.orderId ?? "") === raw),
        );
        if (found) {
          const qtyLine =
            (found as unknown as { quantity?: string }).quantity ??
            (found.qty && found.unit ? `${found.qty} ${found.unit}`.trim() : String(found.qty ?? ""));
          o = { ...(found as unknown as ApiOrderThirdPartyTesting), quantity: qtyLine } as ApiOrderThirdPartyTesting;
        }
      }
      if (!o) {
        setTpOrder(null);
        setTpActiveId(null);
        setTpLoadedExistingTestingRecord(false);
        toast.error("Order not found. Please check the order ID.");
        return;
      }
      if (String(o.type) !== "Sell") {
        toast.error("Only Sell orders are eligible for testing dispatch", {
          duration: 3500,
          className: "border-l-[3px] border-l-red-500",
        });
        setTpOrder(null);
        setTpActiveId(null);
        setTpLoadedExistingTestingRecord(false);
        return;
      }
      const st = String(o.status || "").trim();
      const allowedFetch = new Set([
        "Dashboard Contacted",
        "Awaiting Team Contact",
        "Sample Test Required",
        "Testing Scheduled",
        "Testing Confirmed",
        "Price Confirmed",
        "Payment Initiated",
        "Logistics In Progress",
        "Order Completed",
        "Completed",
      ]);
      if (!allowedFetch.has(st)) {
        toast.error("Order not ready for testing workflow", {
          description: `Status is "${st}". Move order to Awaiting Team Contact or Sample Test Required first.`,
          duration: 4000,
          className: "border-l-[3px] border-l-red-500",
        });
        setTpOrder(null);
        setTpActiveId(null);
        setTpLoadedExistingTestingRecord(false);
        return;
      }
      setTpOrder(o);
      const tests = await fetchActiveTests();
      setApiActiveTests(tests);
      const orderIdCandidates = [o.id, raw, String((o as { orderId?: string }).orderId || "").trim()].filter(
        (x) => String(x).trim() !== "",
      );
      const existing = tests.find(
        (t) =>
          t.workflow === "third_party_seller_testing" &&
          orderIdCandidates.some((pid) => String(t.orderId) === String(pid)),
      );
      if (existing) {
        setTpActiveId(existing.id);
        setTpLoadedExistingTestingRecord(true);
        tpFillFromDoc(existing);
        {
          const existingTestingRecord = existing as ApiTestingOrder & {
            testingCost?: number | string | null;
            invoiceNumber?: string | null;
            testingPayStatus?: string | null;
            visitLocation?: string | null;
            testResultStatus?: string | null;
            customerLocation?: string | null;
            certificationStatus?: string | null;
            savedAt?: string | null;
          };
          const existingOrder =
            state.sellOrders.find((ord) => String(ord.id) === String(o.id)) ??
            state.sellOrders.find((ord) => String(ord.orderId ?? "") === String(o.orderId ?? ""));
          if (existingOrder) {
            const companyVal = existingTestingRecord.company || existingTestingRecord.labName || "";
            const costRaw = existingTestingRecord.testingCost ?? existingTestingRecord.testCost;
            const visitLoc = String(existingTestingRecord.customerLocation ?? existingTestingRecord.visitLocation ?? "");
            const trs = String(existingTestingRecord.testResultStatus ?? "");
            dispatchDashboard({
              type: "UPDATE_ORDER",
              payload: {
                ...existingOrder,
                testingDetails: {
                  ...(((existingOrder as Order & { testingDetails?: Record<string, unknown> }).testingDetails ?? {}) as Record<string, unknown>),
                  orderId: o.id,
                  testingCompany: companyVal,
                  labName: companyVal,
                  agentName: existingTestingRecord.agent || "",
                  visitDateTime: existingTestingRecord.visitDate || "",
                  testType: existingTestingRecord.testType || "",
                  testingAmount: costRaw != null && costRaw !== "" ? String(costRaw) : "",
                  paymentStatus: String(existingTestingRecord.testingPayStatus ?? existingTestingRecord.payStatus ?? "Pending"),
                  invoiceNumber: String(existingTestingRecord.invoiceNumber ?? existingTestingRecord.invoice ?? ""),
                  visitLocation: visitLoc,
                  internalNotes: existingTestingRecord.internalNotes || "",
                  testResultStatus: trs,
                  certificationStatus: tpDeriveCertificationStatus(trs, String(existingTestingRecord.certificationStatus ?? "")),
                  savedAt: String(existingTestingRecord.savedAt ?? new Date().toISOString()),
                  isConfirmed: true,
                },
              } as Order,
            });
          }
        }
      } else {
        tpResetFormForOrder(o);
      }
      toast.success("Order loaded", { duration: 3500, className: "border-l-[3px] border-l-[#16a34a]" });
    } catch (e) {
      setTpOrder(null);
      setTpActiveId(null);
      setTpLoadedExistingTestingRecord(false);
      toast.error("Order lookup failed", {
        description: e instanceof Error ? e.message : "Check order ID and try again.",
        duration: 3500,
        className: "border-l-[3px] border-l-red-500",
      });
    } finally {
      setTpLookupLoading(false);
    }
  };

  useEffect(() => {
    const id = prefillThirdPartyOrderId?.trim();
    if (!id || prefillAppliedRef.current === id) return;
    prefillAppliedRef.current = id;
    setActiveTab("third-party");
    setTpOrderIdInput(id);
    void tpLoadSellOrder(id);
  }, [prefillThirdPartyOrderId]);

  const tpSaveInternal = async () => {
    const errs: Record<string, string> = {};
    if (!tpCompany) errs.company = "Required";
    if (tpCompany === "Other" && !tpCustomLab.trim()) errs.customLab = "Required when Other";
    if (!tpAgent.trim()) errs.agent = "Required";
    if (!tpTestType) errs.testType = "Required";
    if (!tpVisitDate) errs.visitDate = "Required";
    setTpFieldErrors(errs);
    if (Object.keys(errs).length || !tpOrder) return;
    setTpSaveLoading(true);
    const existingIdAtSaveStart = tpActiveId;
    let saveWasUpdate = !!existingIdAtSaveStart;
    try {
      const userId = String(tpOrder.userId || "");
      const body = {
        thirdPartySellerTesting: true,
        orderId: tpOrder.id,
        userId,
        company: tpCompany,
        customLabName: tpCustomLab,
        agent: tpAgent.trim(),
        teamMember: tpTeamMember.trim(),
        testType: tpTestType,
        visitDate: tpVisitDate,
        testCost: tpTestCost === "" ? null : Number(tpTestCost),
        invoice: tpInvoice,
        payStatus: tpPayStatus,
        amtPaid: tpAmtPaid === "" ? null : Number(tpAmtPaid),
        payDate: tpPayDate,
        internalNotes: tpInternalNotes,
        reportFileName: tpReportFile?.name || tpCurrentDoc?.reportFileName || "",
        mineral: String(tpOrder.mineral || ""),
        internalSavedAt: new Date().toISOString(),
      };
      let id = tpActiveId;
      if (!id) {
        try {
          const created = await createTestingOrder({ ...body, isVerified: false, thirdPartySellerTesting: true });
          id = created.id;
          setTpActiveId(id);
        } catch (err) {
          const msg = err instanceof Error ? err.message : "";
          if (msg.includes("409") || msg.includes("already exists")) {
            const tests = await fetchActiveTests();
            setApiActiveTests(tests);
            const ex = tests.find((t) => t.orderId === tpOrder.id && t.workflow === "third_party_seller_testing");
            if (ex) {
              id = ex.id;
              setTpActiveId(id);
              await updateTestingOrder(id, { ...body, thirdPartySellerTesting: undefined });
              saveWasUpdate = true;
            } else throw err;
          } else throw err;
        }
      } else {
        const { isVerified: _i, ...patchBody } = body as Record<string, unknown> & { isVerified?: boolean };
        await updateTestingOrder(id, { ...patchBody, thirdPartySellerTesting: undefined });
        saveWasUpdate = true;
      }
      if (tpReportFile && id) {
        await uploadTestingReportFile(id, tpReportFile);
        setTpReportFile(null);
      }
      const tests = await fetchActiveTests();
      setApiActiveTests(tests);
      const saved = tests.find((t) => t.id === id);
      if (saved) {
        const savedRecord = testingApiDocToRecord(
          saved as unknown as Record<string, unknown>
        );
        const keysToStore = [
          tpOrder?.id,
          String((tpOrder as { _id?: string })?._id || ""),
          tpActiveId,
          tpOrder?.orderId,
          saved?.orderId,
        ].filter(Boolean) as string[];

        const uniqueKeys = [...new Set(keysToStore)];

        uniqueKeys.forEach(key => {
          dispatch({
            type: "SET_TESTING_DETAILS",
            payload: {
              orderId: key,
              record: savedRecord
            }
          });
        });
        const lab = tpCompany === "Other" ? tpCustomLab.trim() : tpCompany;
        setTpCustCompany((c) => c || lab);
        setTpCustAgent((a) => a || tpAgent.trim());
        setTpCustVisit((v) => v || tpVisitDate);
        setTpCustTestType((x) => x || tpTestType);
        setTpCustMessage((m) => m || tpBuildCustomerMessage(lab, tpVisitDate, tpTestType, tpAgent.trim(), tpCustLocation));
      }
      {
        const existingOrder =
          state.sellOrders.find((o) => String(o.id) === String(tpOrder.id)) ??
          state.sellOrders.find((o) => String(o.orderId ?? "") === String(tpOrder.orderId ?? ""));
        if (existingOrder) {
          const testingAmountValue = tpTestCost ? Number(tpTestCost) : undefined;
          dispatchDashboard({
            type: "UPDATE_ORDER",
            payload: {
              ...existingOrder,
              testingDetails: {
                ...(((existingOrder as Order & { testingDetails?: Record<string, unknown> }).testingDetails ?? {}) as Record<string, unknown>),
                orderId: tpOrder.id,
                testingCompany: tpCompany,
                labName: tpCompany,
                agentName: tpAgent,
                agentPhone: "",
                visitDateTime: tpVisitDate,
                testType: tpTestType,
                testingAmount: testingAmountValue,
                testingAmountCurrency: "USD",
                paymentStatus: tpPayStatus,
                invoiceNumber: tpInvoice,
                visitLocation: tpCustLocation,
                internalNotes: tpInternalNotes,
                savedAt: new Date().toISOString(),
                isConfirmed: true,
              },
              testingFee: testingAmountValue,
            } as Order,
          });
          // Save under both id formats to ensure it's found
        }
      }
      const adminName = getDashboardAdminName();
      const base = getTimelineBaseForOrder(tpOrder.id, tpOrder as ApiOrder, state.sellOrders);
      if (!timelineHasStep(base, "Testing Assigned")) {
        const lab = tpCompany === "Other" ? tpCustomLab.trim() : tpCompany;
        const visitDateFormatted = tpVisitDate
          ? (() => {
              try {
                return new Date(tpVisitDate).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
              } catch {
                return tpVisitDate;
              }
            })()
          : "—";
        const entry = {
          step: "Testing Assigned",
          status: "in_progress",
          note: `Testing team assigned — ${lab} · ${tpAgent.trim()} · Visit: ${visitDateFormatted}`,
          timestamp: new Date().toISOString(),
          updatedBy: adminName,
        };
        const timeline = [...base, entry];
        await apiUpdateOrder(tpOrder.id, { timeline, testingStatus: "assigned" });
        setTpOrder((prev) => (prev && prev.id === tpOrder.id ? { ...prev, timeline } : prev));
        dispatch({
          type: "UPDATE_ORDER_TIMELINE",
          payload: { orderId: tpOrder.id, entry, testingPipelineStatus: "assigned" },
        });
      }
      toast.success(saveWasUpdate ? "Testing record updated" : "Testing record saved", {
        duration: 3500,
        className: "border-l-[3px] border-l-[#16a34a]",
      });
      const hadLabSends = tpLabSendLog.length > 0;
      if (hadLabSends) setTpWarnResendLab(true);
      setTpInternalLastEditedAt(new Date().toISOString());
      setTpEditInternal(false);
      tpInternalSnapshotRef.current = tpCaptureInternalSnapshot();
    } catch (e) {
      toast.error("Save failed", {
        description: e instanceof Error ? e.message : "Try again.",
        duration: 3500,
        className: "border-l-[3px] border-l-red-500",
      });
    } finally {
      setTpSaveLoading(false);
    }
  };

  const tpSaveTestResults = async () => {
    if (!tpActiveId || !tpOrder) {
      toast.error("Save internal details first", { description: "No active testing record." });
      return;
    }
    setResultSaving(true);
    try {
      await updateTestingOrder(tpActiveId, {
        testResultStatus: resultStatus.trim(),
        testResultRef: resultRef.trim(),
        testResultGrade: resultGrade.trim(),
        testResultWeight: resultWeight.trim(),
        testResultNotes: resultNotes.trim(),
      });
      const primaryFile = resultFiles[0];
      const additionalFiles = resultFiles.slice(1).filter((f): f is File => f != null);
      if (primaryFile) {
        await uploadTestingReportFile(tpActiveId, primaryFile);
      }
      for (const f of additionalFiles) {
        await uploadTestingAdditionalReportFile(tpActiveId, f);
      }
      if (primaryFile || additionalFiles.length > 0) {
        setResultFiles([null]);
      }
      const tests = await fetchActiveTests();
      setApiActiveTests(tests);
      const saved = tests.find((t) => t.id === tpActiveId);
      if (saved) {
        dispatch({ type: "SET_TESTING_DETAILS", payload: { orderId: saved.orderId, record: testingApiDocToRecord(saved as unknown as Record<string, unknown>) } });
      }
      {
        const existingOrder =
          state.sellOrders.find((o) => String(o.id) === String(tpOrder.id)) ??
          state.sellOrders.find((o) => String(o.orderId ?? "") === String(tpOrder.orderId ?? ""));
        if (existingOrder) {
          const testingAmountValue = tpTestCost ? Number(tpTestCost) : undefined;
          const existingTestingDetails = ((existingOrder as Order & { testingDetails?: Record<string, unknown> }).testingDetails ??
            {}) as Record<string, unknown>;
          dispatchDashboard({
            type: "UPDATE_ORDER",
            payload: {
              ...existingOrder,
              testingDetails: {
                ...existingTestingDetails,
                testingAmount: testingAmountValue,
                testingAmountCurrency: "USD",
                testResultStatus: resultStatus.trim(),
                certificationStatus: tpDeriveCertificationStatus(resultStatus.trim()),
                certRef: resultRef.trim(),
              },
              testingFee: testingAmountValue,
            } as Order,
          });
        }
      }
      setResultMessage(
        tpBuildDefaultResultMessage(
          tpOrder.id,
          resultStatus.trim() || "—",
          resultGrade.trim(),
          resultRef.trim(),
        ),
      );
      toast.success("Test results saved", { duration: 3500, className: "border-l-[3px] border-l-[#16a34a]" });
      if (resultSentViaChannels.length > 0) setTpWarnResendSellerResult(true);
      setTpTestResultsLastEditedAt(new Date().toISOString());
      setTpEditTestResults(false);
      tpTestResultsSnapshotRef.current = tpCaptureTestResultsSnapshot();
    } catch (e) {
      toast.error("Save failed", {
        description: e instanceof Error ? e.message : "",
        className: "border-l-[3px] border-l-red-500",
      });
    } finally {
      setResultSaving(false);
    }
  };

  const tpSendResultNotification = async (channel: "app" | "email") => {
    if (!tpActiveId || !tpOrder?.userId) {
      toast.error("No user ID on this order", { description: "Cannot send notification." });
      return;
    }
    if (tpUnsavedBlocksSend()) return;
    const body = resultMessage.trim();
    if (!body) {
      toast.error("Enter a message", { description: "Edit the result message before sending." });
      return;
    }
    if (resultSentViaChannels.includes(channel) && tpResultLastSentBody === body) {
      toast.error("No changes since last send");
      return;
    }
    const uid = String(tpOrder.userId);
    try {
      await sendNotificationToUser(uid, {
        channel,
        title: channel === "app" ? "Testing Complete" : "Mineral Testing Complete",
        body,
      });
      const next = [...new Set([...resultSentViaChannels, channel])];
      await updateTestingOrder(tpActiveId, { resultSentVia: next });
      const tests = await fetchActiveTests();
      setApiActiveTests(tests);
      const saved = tests.find((t) => t.id === tpActiveId);
      if (saved) {
        dispatch({ type: "SET_TESTING_DETAILS", payload: { orderId: saved.orderId, record: testingApiDocToRecord(saved as unknown as Record<string, unknown>) } });
      }
      setResultSentViaChannels(next);
      const at = new Date().toISOString();
      setTpResultNotifyHistory((h) => [...h, { channel, at }]);
      setTpResultLastSentBody(body);
      setTpWarnResendSellerResult(false);
      toast.success(
        channel === "app" ? "Result sent to seller via app" : "Result sent to seller via email",
        { className: "border-l-[3px] border-l-[#16a34a]" },
      );
    } catch (e) {
      toast.error("Send failed", { description: e instanceof Error ? e.message : "" });
    }
  };

  const tpSaveCustomer = async () => {
    if (!tpActiveId || !tpOrder) return;
    try {
      await updateTestingOrder(tpActiveId, {
        customerCompany: tpCustCompany,
        customerAgent: tpCustAgent,
        customerVisitDate: tpCustVisit,
        customerTestType: tpCustTestType,
        customerLocation: tpCustLocation,
        customerMessage: tpCustMessage,
      });
      const tests = await fetchActiveTests();
      setApiActiveTests(tests);
      const saved = tests.find((t) => t.id === tpActiveId);
      if (saved) dispatch({ type: "SET_TESTING_DETAILS", payload: { orderId: saved.orderId, record: testingApiDocToRecord(saved as unknown as Record<string, unknown>) } });
      toast.success("Customer details saved", { className: "border-l-[3px] border-l-[#16a34a]" });
      if (tpSentVia.length > 0) setTpWarnResendSellerVisit(true);
      setTpCustomerLastEditedAt(new Date().toISOString());
      setTpEditCustomer(false);
      tpCustomerSnapshotRef.current = tpCaptureCustomerSnapshot();
    } catch (e) {
      toast.error("Save failed", { description: e instanceof Error ? e.message : "" });
    }
  };

  const tpMarkVerified = async () => {
    if (!tpActiveId || !tpInternalSaved) return;
    const adminId = (() => {
      try {
        const t = getToken();
        if (!t) return "admin";
        return String(JSON.parse(atob(t.split(".")[1])).adminId || "admin");
      } catch {
        return "admin";
      }
    })();
    try {
      await updateTestingOrder(tpActiveId, {
        isVerified: true,
        verifiedAt: new Date().toISOString(),
        verifiedBy: adminId,
      });
      const tests = await fetchActiveTests();
      setApiActiveTests(tests);
      const saved = tests.find((t) => t.id === tpActiveId);
      if (saved) {
        dispatch({ type: "SET_TESTING_DETAILS", payload: { orderId: saved.orderId, record: testingApiDocToRecord(saved as unknown as Record<string, unknown>) } });
        dispatch({
          type: "UPDATE_TESTING_VERIFIED",
          payload: { orderId: saved.orderId, verifiedAt: saved.verifiedAt || new Date().toISOString(), verifiedBy: adminId },
        });
      }
      if (tpOrder) {
        const adminName = getDashboardAdminName();
        const base = getTimelineBaseForOrder(tpOrder.id, tpOrder as ApiOrder, state.sellOrders);
        if (!timelineHasStep(base, "Testing Verified")) {
          const entry = {
            step: "Testing Verified",
            status: "completed",
            note: "Testing details internally verified — ready to send to seller",
            timestamp: new Date().toISOString(),
            updatedBy: adminName,
          };
          const timeline = [...base, entry];
          await apiUpdateOrder(tpOrder.id, { timeline, testingStatus: "verified" });
          setTpOrder((prev) => (prev && prev.id === tpOrder.id ? { ...prev, timeline } : prev));
          dispatch({
            type: "UPDATE_ORDER_TIMELINE",
            payload: { orderId: tpOrder.id, entry, testingPipelineStatus: "verified" },
          });
        }
      }
      toast.success("Marked as verified", { duration: 3500, className: "border-l-[3px] border-l-[#16a34a]" });
    } catch (e) {
      toast.error("Update failed", { description: e instanceof Error ? e.message : "", duration: 3500 });
    }
  };

  const tpSendChannel = async (channel: "app" | "email") => {
    if (!tpOrder?.userId) {
      toast.error("No seller on this order", { description: "Cannot send notification without a user on this order." });
      return;
    }
    const labForMsg =
      tpCustCompany.trim() ||
      (tpCompany === "Other" ? tpCustomLab.trim() : tpCompany) ||
      "—";
    const visitBody =
      tpCustMessage.trim() ||
      tpBuildCustomerMessage(
        labForMsg,
        tpCustVisit || tpVisitDate,
        tpCustTestType || tpTestType,
        (tpCustAgent || tpAgent).trim(),
        tpCustLocation,
      );
    if (!visitBody.trim()) {
      toast.error("Enter a message", { description: "Add a customer message or complete visit details first." });
      return;
    }
    if (!tpActiveId) {
      toast.error("Save internal details first", { description: "Create a testing record before notifying the seller." });
      return;
    }
    if (tpUnsavedBlocksSend()) return;
    if (tpSentVia.includes(channel) && tpSellerLastSentBody === visitBody) {
      toast.error("No changes since last send");
      return;
    }
    const uid = String(tpOrder.userId);
    const isNewChannel = !tpSentVia.includes(channel);
    try {
      const delivery = await deliverUserMessage({
        userId: uid,
        channel,
        title: "Testing Visit Scheduled",
        body: visitBody,
        data: { type: "testing_visit", orderId: tpOrder.id },
      });
      const next = [...new Set([...tpSentVia, channel])];
      await updateTestingOrder(tpActiveId!, { sentVia: next, sentAt: new Date().toISOString() });
      const tests = await fetchActiveTests();
      setApiActiveTests(tests);
      const saved = tests.find((t) => t.id === tpActiveId);
      if (saved) {
        dispatch({ type: "SET_TESTING_DETAILS", payload: { orderId: saved.orderId, record: testingApiDocToRecord(saved as unknown as Record<string, unknown>) } });
        dispatch({
          type: "UPDATE_TESTING_SENT",
          payload: { orderId: saved.orderId, sentVia: next, channel },
        });
      }
      const at = new Date().toISOString();
      setTpSellerNotifyHistory((h) => [...h, { channel, at }]);
      setTpSellerLastSentBody(visitBody);
      setTpWarnResendSellerVisit(false);
      if (isNewChannel && tpOrder) {
        const adminName = getDashboardAdminName();
        const base = getTimelineBaseForOrder(tpOrder.id, tpOrder as ApiOrder, state.sellOrders);
        const chLabel = channel === "app" ? "app" : "email";
        const entry = {
          step: "Testing Details Sent",
          status: "completed",
          note: `Testing team details sent to seller via ${chLabel}`,
          timestamp: new Date().toISOString(),
          updatedBy: adminName,
        };
        const timeline = [...base, entry];
        await apiUpdateOrder(tpOrder.id, {
          timeline,
          testingStatus: "sent",
          status: "Testing Scheduled",
        });
        setTpOrder((prev) => (prev && prev.id === tpOrder.id ? { ...prev, timeline, status: "Testing Scheduled" } : prev));
        dispatch({
          type: "UPDATE_ORDER_TIMELINE",
          payload: { orderId: tpOrder.id, entry, testingPipelineStatus: "sent" },
        });
        dispatch({
          type: "UPDATE_ORDER_STATUS",
          payload: { orderId: tpOrder.id, status: "Testing Scheduled", testingPipelineStatus: "sent" },
        });
      }
      const msg = describeDeliveryResult(channel, delivery);
      if (msg.variant === "success") {
        toast.success(msg.title, { description: msg.description, duration: 3500, className: "border-l-[3px] border-l-[#16a34a]" });
      } else {
        toast.error(msg.title, { description: msg.description, duration: 3500, className: "border-l-[3px] border-l-red-500" });
      }
    } catch (e) {
      toast.error("Send failed", {
        description: e instanceof Error ? e.message : "",
        duration: 3500,
        className: "border-l-[3px] border-l-red-500",
      });
    }
  };

  const tpSendBoth = async () => {
    if (!tpOrder?.userId) {
      toast.error("No seller on this order", { description: "Cannot send notification without a user on this order." });
      return;
    }
    const labForMsg =
      tpCustCompany.trim() ||
      (tpCompany === "Other" ? tpCustomLab.trim() : tpCompany) ||
      "—";
    const visitBody =
      tpCustMessage.trim() ||
      tpBuildCustomerMessage(
        labForMsg,
        tpCustVisit || tpVisitDate,
        tpCustTestType || tpTestType,
        (tpCustAgent || tpAgent).trim(),
        tpCustLocation,
      );
    if (!visitBody.trim()) {
      toast.error("Enter a message", { description: "Add a customer message or complete visit details first." });
      return;
    }
    if (!tpActiveId) {
      toast.error("Save internal details first", { description: "Create a testing record before notifying the seller." });
      return;
    }
    if (tpUnsavedBlocksSend()) return;
    if (
      tpSentVia.includes("app") &&
      tpSentVia.includes("email") &&
      tpSellerLastSentBody === visitBody
    ) {
      toast.error("No changes since last send");
      return;
    }
    const uid = String(tpOrder.userId);
    const sentBefore = [...tpSentVia];
    try {
      await sendNotificationToUser(uid, {
        channel: "app",
        title: "Testing Visit Scheduled",
        body: visitBody,
      });
      let next = [...new Set([...tpSentVia, "app"])] as ("app" | "email")[];
      await updateTestingOrder(tpActiveId!, { sentVia: next, sentAt: new Date().toISOString() });
      let tests = await fetchActiveTests();
      setApiActiveTests(tests);
      await sendNotificationToUser(uid, {
        channel: "email",
        title: "Testing Visit Scheduled",
        body: visitBody,
      });
      const doc = tests.find((t) => t.id === tpActiveId);
      const prev = ((doc?.sentVia as string[]) || []) as ("app" | "email")[];
      next = [...new Set([...prev, "email"])] as ("app" | "email")[];
      await updateTestingOrder(tpActiveId!, { sentVia: next, sentAt: new Date().toISOString() });
      tests = await fetchActiveTests();
      setApiActiveTests(tests);
      const saved = tests.find((t) => t.id === tpActiveId);
      if (saved) {
        dispatch({ type: "SET_TESTING_DETAILS", payload: { orderId: saved.orderId, record: testingApiDocToRecord(saved as unknown as Record<string, unknown>) } });
        dispatch({ type: "UPDATE_TESTING_SENT", payload: { orderId: saved.orderId, sentVia: next } });
      }
      const atBoth = new Date().toISOString();
      setTpSellerNotifyHistory((h) => [...h, { channel: "app", at: atBoth }, { channel: "email", at: atBoth }]);
      setTpSellerLastSentBody(visitBody);
      setTpWarnResendSellerVisit(false);
      if (tpOrder) {
        const adminName = getDashboardAdminName();
        const base = getTimelineBaseForOrder(tpOrder.id, tpOrder as ApiOrder, state.sellOrders);
        let note: string | null = null;
        if (!sentBefore.includes("app") && !sentBefore.includes("email")) {
          note = "Testing team details sent to seller via app and email";
        } else if (!sentBefore.includes("email")) {
          note = "Testing team details sent to seller via email";
        } else if (!sentBefore.includes("app")) {
          note = "Testing team details sent to seller via app";
        }
        if (note) {
          const entry = {
            step: "Testing Details Sent",
            status: "completed",
            note,
            timestamp: new Date().toISOString(),
            updatedBy: adminName,
          };
          const timeline = [...base, entry];
          await apiUpdateOrder(tpOrder.id, {
            timeline,
            testingStatus: "sent",
            status: "Testing Scheduled",
          });
          setTpOrder((prev) => (prev && prev.id === tpOrder.id ? { ...prev, timeline, status: "Testing Scheduled" } : prev));
          dispatch({
            type: "UPDATE_ORDER_TIMELINE",
            payload: { orderId: tpOrder.id, entry, testingPipelineStatus: "sent" },
          });
          dispatch({
            type: "UPDATE_ORDER_STATUS",
            payload: { orderId: tpOrder.id, status: "Testing Scheduled", testingPipelineStatus: "sent" },
          });
        }
      }
      toast.success("Sent via app and email", { duration: 3500, className: "border-l-[3px] border-l-[#16a34a]" });
    } catch (e) {
      toast.error("Send failed", { description: e instanceof Error ? e.message : "", duration: 3500 });
    }
  };

  const handleThirdPartyRowClick = (entry: PartnerThirdPartyEntry) => {
    setEditingThirdPartyId(entry.id);
    setThirdPartyForm({
      orderId: entry.orderId,
      companyName: entry.companyName ?? "",
      trackingNumber: entry.trackingNumber,
      trackingUrl: entry.trackingUrl,
      contactPhone: entry.contactPhone ?? "",
      contactEmail: entry.contactEmail ?? "",
      companyDetails: entry.companyDetails ?? "",
      uploadedDocuments: (entry.uploadedDocuments ?? []).join(", "),
      status: (entry.status ?? "Pending") as PartnerThirdPartyStatus,
      expectedDeliveryDate: entry.expectedDeliveryDate ?? "",
      deliveredAt: entry.deliveredAt ?? "",
      testingPartner: entry.testingPartner ?? "SGS",
      shippingAmount: entry.shippingAmount ?? "",
      shippingCurrency: entry.shippingCurrency ?? "USD",
    });
  };

  const validateThirdPartyLogisticsForm = (): Record<string, string> => {
    const errs: Record<string, string> = {};
    if (!thirdPartyForm.orderId.trim()) errs.orderId = "Order / Shipment ID is required";
    if (!thirdPartyForm.trackingNumber.trim()) errs.trackingNumber = "Tracking number is required";
    const url = thirdPartyForm.trackingUrl.trim();
    if (!url) errs.trackingUrl = "Tracking URL is required";
    else if (!/^https:\/\/.+/i.test(url)) errs.trackingUrl = "Tracking URL must start with https://";
    const email = thirdPartyForm.contactEmail.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.contactEmail = "Enter a valid email";
    const phone = thirdPartyForm.contactPhone.trim();
    if (phone && phone.replace(/\D/g, "").length < 7) errs.contactPhone = "Enter a valid phone number";
    const amt = thirdPartyForm.shippingAmount.trim();
    if (amt && Number.isNaN(Number(amt))) errs.shippingAmount = "Paid amount must be a number";
    return errs;
  };

  const saveThirdPartyDetails = async () => {
    const orderId = thirdPartyForm.orderId.trim();
    const validationErrs = validateThirdPartyLogisticsForm();
    setThirdPartyLogisticsErrors(validationErrs);
    if (Object.keys(validationErrs).length > 0) {
      toast.error("Fix validation errors", {
        description: Object.values(validationErrs)[0],
      });
      return;
    }
    if (!orderId) {
      toast.error("Order / Shipment ID required", { description: "Enter an order or shipment ID." });
      return;
    }
    const docList = thirdPartyForm.uploadedDocuments.trim().split(",").map((s) => s.trim()).filter(Boolean);
    const payload: Partial<PartnerThirdPartyEntry> & { orderId: string; trackingNumber: string; trackingUrl: string } = {
      orderId,
      companyName: thirdPartyForm.companyName.trim() || undefined,
      trackingNumber: thirdPartyForm.trackingNumber.trim(),
      trackingUrl: thirdPartyForm.trackingUrl.trim(),
      contactPhone: thirdPartyForm.contactPhone.trim() || undefined,
      contactEmail: thirdPartyForm.contactEmail.trim() || undefined,
      companyDetails: thirdPartyForm.companyDetails.trim() || undefined,
      uploadedDocuments: docList.length ? docList : undefined,
      status: thirdPartyForm.status,
      expectedDeliveryDate: thirdPartyForm.expectedDeliveryDate.trim() || undefined,
      deliveredAt: thirdPartyForm.deliveredAt.trim() || undefined,
      testingPartner: thirdPartyForm.testingPartner || undefined,
      shippingAmount: thirdPartyForm.shippingAmount.trim() || undefined,
      shippingCurrency: thirdPartyForm.shippingCurrency || undefined,
    };
    try {
      const saved = await upsertPartnerThirdPartyLogistics(payload as Record<string, unknown>);
      const entry: PartnerThirdPartyEntry = {
        ...payload,
        id: saved.id || editingThirdPartyId || `TP-${Date.now()}`,
        trackingNumber: saved.trackingNumber || payload.trackingNumber,
        trackingUrl: saved.trackingUrl || payload.trackingUrl,
        submittedAt: saved.submittedAt || new Date().toISOString().slice(0, 10),
      } as PartnerThirdPartyEntry;
      if (editingThirdPartyId) {
        dispatch({ type: "UPDATE_PARTNER_THIRD_PARTY", payload: entry });
        toast.success("3rd party details updated", { description: `${orderId} — saved to database.` });
      } else {
        dispatch({ type: "ADD_PARTNER_THIRD_PARTY", payload: entry });
        toast.success("3rd party details saved", { description: `${orderId} — saved to database.` });
      }
      setThirdPartyForm(emptyThirdPartyForm);
      setEditingThirdPartyId(null);
      setThirdPartyLogisticsErrors({});
    } catch (e) {
      toast.error("Failed to save", { description: e instanceof Error ? e.message : "Could not persist logistics details." });
    }
  };

  const cancelEditThirdParty = () => {
    setEditingThirdPartyId(null);
    setThirdPartyForm(emptyThirdPartyForm);
  };

  const displayPartnerName = selectedPartner === "SGS" ? "SGS" : (otherPartnerName.trim() || "Other");

  const handleReportViewDetails = (report: ReportRow) => setSelectedReport(report);
  const handleReportDownload = (report: ReportRow) => {
    toast.success("Download started", { description: `Certificate ${report.id} (${report.mineral}) is being downloaded.` });
  };
  const toggleReportSelection = (id: string) => {
    setReportSelection((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const handleSelectAllReports = (checked: boolean) => {
    setReportSelection(checked ? new Set(apiReports.map((r) => r.id)) : new Set());
  };
  const handleBatchVerification = () => {
    if (reportSelection.size === 0) {
      toast.error("Select at least one report", { description: "Use the checkboxes to select reports for batch verification." });
      return;
    }
    setBatchVerificationDialogOpen(true);
  };
  const handleConfirmBatchVerification = () => {
    const count = reportSelection.size;
    setBatchVerificationDialogOpen(false);
    setReportSelection(new Set());
    toast.success("Batch verification started", {
      description: `${count} certificate(s) queued for verification. Track status in Compliance & Verification.`,
      action: onNavigateToCompliance ? { label: "View in Compliance", onClick: onNavigateToCompliance } : undefined,
    });
  };
  const handleArchive = () => {
    toast.success("Archive opened", { description: "Filter or export archived reports from the archive view." });
  };

  const handlePerformanceStatClick = (label: string, value: string, trend: string) => {
    toast.success(`${label}: ${value}`, { description: trend ? `${trend} vs last 30 days` : "View details in dashboard." });
  };
  const handleExpandSLA = () => setSlaExpandDialogOpen(true);
  const handleSubmitSLAExpand = () => {
    toast.success("SLA expansion request submitted", { description: `${displayPartnerName} — request sent to partner.` });
    setSlaExpandDialogOpen(false);
  };
  const handleReviewCapacityAudit = () => setCapacityAuditDialogOpen(true);
  const handleExportCapacityAudit = () => {
    toast.success("Capacity audit exported", { description: "PDF download started." });
    setCapacityAuditDialogOpen(false);
  };
  const handleExportPerformance = () => {
    toast.success("Performance report exported", { description: "Last 6 months — CSV download started." });
  };

  const handleAddTestRequest = async () => {
    if (!newTestForm.orderId.trim() || !newTestForm.mineral.trim()) {
      toast.error("Enter Order ID and Mineral");
      return;
    }
    const partnerLabel = newTestForm.partner === "SGS" ? "SGS" : (newTestForm.otherPartnerName.trim() || "Other");
    try {
      await createTestingOrder({
        orderId: newTestForm.orderId.trim(),
        labName: newTestForm.location,
        mineral: newTestForm.mineral.trim(),
        testType: newTestForm.type,
        sampleWeight: "—",
      });
      toast.success("Test request created", { description: `Sent to ${partnerLabel}.` });
      setIsNewTestRequestOpen(false);
      setNewTestForm({ orderId: "", mineral: "", type: "Purity + Weight", location: "Mumbai Lab", priority: "Medium", partner: "SGS", otherPartnerName: "" });
      setActiveTab("test-requests");
      const tests = await fetchActiveTests();
      setApiActiveTests(tests);
    } catch (err) {
      console.error("Failed to create test request", err);
      toast.error("Failed to create test request", { description: "Please try again." });
    }
  };

  const handleEscalate = (id: string) => {
    toast.error(`Escalation triggered for ${id}. Priority bumped to Critical.`);
  };

  const handleReassign = (id: string) => {
    toast.info(`Requesting alternative lab options for ${id}...`);
  };

  const refreshAfterActiveDetailSave = async (testId: string, orderRowId: string) => {
    const tests = await fetchActiveTests();
    setApiActiveTests(tests);
    syncThirdPartyTestingToStore(tests);
    const saved = tests.find((t) => t.id === testId);
    if (saved) {
      const rec = testingApiDocToRecord(saved as unknown as Record<string, unknown>);
      [...new Set([String(saved.orderId), orderRowId].filter(Boolean))].forEach((orderId) => {
        dispatch({ type: "SET_TESTING_DETAILS", payload: { orderId, record: rec } });
      });
    }
    setSelectedTestingOrderForDetail((prev) => {
      if (!prev || prev.id !== testId || !saved) return prev;
      const ext = saved as ApiTestingOrder & Record<string, unknown>;
      const trs = String(ext.testResultStatus ?? "");
      const pipeline =
        saved.status === "completed"
          ? "Completed"
          : saved.status === "in_progress"
            ? "In Progress"
            : "Pending";
      let cert: ActiveTestingOrder["certificationStatus"] = "Not Issued";
      if (trs === "Fail") cert = "Rejected";
      else if (trs === "Pass" || trs === "Conditional pass") cert = "Issued";
      else if (trs === "Awaiting results" || !trs) cert = "Not Issued";
      let dts: ActiveTestingOrder["testingStatus"];
      if (trs === "Fail") dts = "Failed";
      else if (trs === "Pass" || trs === "Conditional pass") dts = "Completed";
      else if (saved.status === "completed") dts = "Completed";
      else if (saved.status === "in_progress") dts = "In Progress";
      else if (pipeline === "Completed") dts = "Completed";
      else if (pipeline === "In Progress") dts = "In Progress";
      else dts = "Pending";
      return {
        ...prev,
        orderId: saved.orderId,
        mineralType: saved.mineral,
        quantity: saved.sampleWeight ?? prev.quantity,
        labName:
          String(saved.company ?? "") === "Other"
            ? String(saved.customLabName ?? saved.labName ?? "").trim() || saved.labName
            : String(saved.company ?? saved.labName ?? "").trim() || saved.labName,
        buyerSellerName: resolveSellerNameForOrder(saved.orderId) || prev.buyerSellerName,
        shipmentStatus: saved.status,
        contactPerson: saved.agent ?? "",
        labPhone: String(ext.labPhone ?? ext.contactPhone ?? ""),
        labEmail: String(ext.labEmail ?? ext.contactEmail ?? ""),
        labAddress: saved.customerLocation ?? "",
        labRegistrationNumber: String(ext.labRegistrationNumber ?? ""),
        sampleReceivedDate: String(ext.sampleReceivedDate ?? saved.submittedAt ?? ""),
        testingStartDate: String(ext.testingStartDate ?? saved.visitDate ?? ""),
        testingStatus: dts,
        certificationStatus: cert,
        testingFee: saved.testCost != null ? String(saved.testCost) : prev.testingFee,
        paymentStatus: (String(saved.payStatus ?? prev.paymentStatus) || "Pending") as ActiveTestingOrder["paymentStatus"],
        currency: String(ext.currency ?? prev.currency ?? "USD"),
        invoice: String(saved.invoice ?? prev.invoice ?? ""),
        labReportPdf: String(ext.labReportPdf ?? saved.reportFileName ?? prev.labReportPdf ?? ""),
        assayRequest: String(ext.assayRequest ?? prev.assayRequest ?? ""),
        certificatePdf: String(ext.certificatePdf ?? prev.certificatePdf ?? ""),
        complianceDocuments: String(ext.complianceDocuments ?? prev.complianceDocuments ?? ""),
      };
    });
  };

  const runAtoSaveCompany = async (args: {
    testId: string;
    orderRowId: string;
    draft: AtoCompanyDraft;
    hadNotif: boolean;
  }) => {
    const { testId, orderRowId, draft, hadNotif } = args;
    if (!draft.labName.trim()) {
      toast.error("Lab name is required", { description: "Enter a lab name before saving." });
      return;
    }
    if (!draft.contact.trim()) {
      toast.error("Contact person is required", { description: "Enter a contact person before saving." });
      return;
    }
    setAtoSaveBusy(true);
    try {
      const lab = draft.labName.trim();
      await updateTestingOrder(testId, {
        company: lab,
        labName: lab,
        customLabName: "",
        agent: draft.contact.trim(),
        labPhone: draft.phone.trim(),
        contactPhone: draft.phone.trim(),
        labEmail: draft.email.trim(),
        contactEmail: draft.email.trim(),
        labRegistrationNumber: draft.registration.trim(),
        customerLocation: draft.address.trim(),
        customerCompany: lab,
      });
      await refreshAfterActiveDetailSave(testId, orderRowId);
      const by = getDashboardAdminName();
      const at = new Date().toISOString();
      setAtoLastCompany({ at, by });
      if (hadNotif) setAtoWarnResendCompany(true);
      setAtoEditCompany(false);
      setAtoCompanyDraft(null);
      toast.success("Company / Lab details saved");
    } catch {
      toast.error("Failed to save changes");
    } finally {
      setAtoSaveBusy(false);
    }
  };

  const runAtoSaveDelivery = async (args: {
    testId: string;
    orderRowId: string;
    draft: AtoDeliveryDraft;
    hadNotif: boolean;
  }) => {
    const { testId, orderRowId, draft, hadNotif } = args;
    if (!draft.sampleReceived.trim()) {
      toast.error("Sample received date is required", { description: "Choose date and time for sample received." });
      return;
    }
    if (!draft.testingStart.trim()) {
      toast.error("Testing start date is required", { description: "Choose date and time for testing start." });
      return;
    }
    const sampleIso = datetimeLocalToIso(draft.sampleReceived);
    const startIso = datetimeLocalToIso(draft.testingStart);
    if (!sampleIso || !startIso) {
      toast.error("Invalid dates", { description: "Use valid date and time values." });
      return;
    }
    let status: string;
    let testResultStatus: string;
    if (draft.certificationStatus === "Rejected") {
      testResultStatus = "Fail";
      status = "completed";
    } else if (draft.certificationStatus === "Issued") {
      testResultStatus = "Pass";
      status = "completed";
    } else if (draft.testingStatus === "Pass") {
      testResultStatus = "Pass";
      status = "completed";
    } else if (draft.testingStatus === "Fail") {
      testResultStatus = "Fail";
      status = "completed";
    } else if (draft.testingStatus === "In Progress") {
      testResultStatus = "Awaiting results";
      status = "in_progress";
    } else {
      testResultStatus = "Awaiting results";
      status = "pending";
    }
    setAtoSaveBusy(true);
    try {
      await updateTestingOrder(testId, {
        submittedAt: sampleIso,
        visitDate: startIso,
        sampleReceivedDate: sampleIso,
        testingStartDate: startIso,
        status,
        testResultStatus,
      });
      await refreshAfterActiveDetailSave(testId, orderRowId);
      const by = getDashboardAdminName();
      const at = new Date().toISOString();
      setAtoLastDelivery({ at, by });
      if (hadNotif) setAtoWarnResendDelivery(true);
      setAtoEditDelivery(false);
      setAtoDeliveryDraft(null);
      toast.success("Delivery & testing saved");
    } catch {
      toast.error("Failed to save changes");
    } finally {
      setAtoSaveBusy(false);
    }
  };

  const uploadTestingDocFile = async (
    testId: string,
    key: AtoDocKey,
    file: File,
  ): Promise<string> => {
    if (key === "lab") {
      const res = await uploadTestingReportFile(testId, file);
      return res.reportFileName || file.name;
    }
    const uploaded = await uploadFile(file, {
      scope: "admin",
      module: "admin",
      category: "testing-documents",
      subfolder: testId,
      title: key,
    });
    return uploaded.url || file.name;
  };

  const runAtoSaveDocs = async (args: {
    testId: string;
    orderRowId: string;
    draft: Partial<Record<AtoDocKey, string>>;
    files: Partial<Record<AtoDocKey, File | null>>;
    hadNotif: boolean;
  }) => {
    const { testId, orderRowId, draft, files, hadNotif } = args;
    const body: Record<string, unknown> = {};
    if (draft.assay !== undefined) body.assayRequest = draft.assay;
    if (draft.invoice !== undefined) body.invoice = draft.invoice;
    if (draft.lab !== undefined) body.labReportPdf = draft.lab;
    if (draft.cert !== undefined) body.certificatePdf = draft.cert;
    if (draft.compliance !== undefined) body.complianceDocuments = draft.compliance;
    const fileKeys = (Object.keys(files) as AtoDocKey[]).filter((k) => files[k]);
    const hasStringUpdates = Object.keys(body).length > 0;
    if (!hasStringUpdates && fileKeys.length === 0) {
      toast.error("No document updates", { description: "Choose a file or enter a document name before saving." });
      return;
    }
    setAtoSaveBusy(true);
    try {
      for (const key of fileKeys) {
        const file = files[key];
        if (!file) continue;
        const stored = await uploadTestingDocFile(testId, key, file);
        if (key === "assay") body.assayRequest = stored;
        else if (key === "invoice") body.invoice = stored;
        else if (key === "lab") {
          body.labReportPdf = stored;
          body.reportFileName = stored;
        } else if (key === "cert") body.certificatePdf = stored;
        else if (key === "compliance") body.complianceDocuments = stored;
      }
      if (Object.keys(body).length > 0) {
        await updateTestingOrder(testId, body);
      }
      await refreshAfterActiveDetailSave(testId, orderRowId);
      const by = getDashboardAdminName();
      const at = new Date().toISOString();
      setAtoLastDocs({ at, by });
      if (hadNotif) setAtoWarnResendDocs(true);
      setAtoEditDocs(false);
      setAtoDocDraft(null);
      setAtoDocFiles({});
      toast.success("Documents updated");
    } catch {
      toast.error("Failed to save changes");
    } finally {
      setAtoSaveBusy(false);
    }
  };

  const runAtoSaveFinance = async (args: {
    testId: string;
    orderRowId: string;
    draft: AtoFinanceDraft;
    hadNotif: boolean;
  }) => {
    const { testId, orderRowId, draft, hadNotif } = args;
    if (!draft.fee.trim()) {
      toast.error("Testing fee is required", { description: "Enter the testing fee amount." });
      return;
    }
    if (!draft.payStatus.trim()) {
      toast.error("Payment status is required", { description: "Select a payment status." });
      return;
    }
    if (!draft.currency.trim()) {
      toast.error("Currency is required", { description: "Enter a currency code." });
      return;
    }
    const n = Number(draft.fee);
    if (Number.isNaN(n)) {
      toast.error("Testing fee must be a number", { description: "Use a numeric testing fee." });
      return;
    }
    setAtoSaveBusy(true);
    try {
      await updateTestingOrder(testId, {
        testCost: n,
        payStatus: draft.payStatus.trim(),
        currency: draft.currency.trim(),
      });
      await refreshAfterActiveDetailSave(testId, orderRowId);
      const by = getDashboardAdminName();
      const at = new Date().toISOString();
      setAtoLastFinance({ at, by });
      if (hadNotif) setAtoWarnResendFinance(true);
      setAtoEditFinance(false);
      setAtoFinanceDraft(null);
      toast.success("Financial info saved");
    } catch {
      toast.error("Failed to save changes");
    } finally {
      setAtoSaveBusy(false);
    }
  };

  return (
    <div className="dashboard-screen p-4 sm:p-6 lg:p-8 xl:p-8 space-y-6 max-w-[1920px] mx-auto">
      {!selectedThirdPartyForDetail && !selectedTestingOrderForDetail && (
      <>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Testing & Certification Partners</h1>
          <p className="text-muted-foreground">3rd party testing lab partners: manage profile, requests, reports, and performance.</p>
          <div className="flex flex-wrap items-center gap-3 mt-2">
            <span className="text-xs text-muted-foreground">Partner:</span>
            <Select value={selectedPartner} onValueChange={(v) => setSelectedPartner(v as TestingPartner)}>
              <SelectTrigger className="w-[140px] h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="SGS">SGS (3rd party)</SelectItem>
                <SelectItem value="Other">Other</SelectItem>
              </SelectContent>
            </Select>
            {selectedPartner === "Other" && (
              <Input
                placeholder="Other partner name"
                value={otherPartnerName}
                onChange={(e) => setOtherPartnerName(e.target.value)}
                className="h-8 w-[180px] text-xs"
              />
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-1">Platform users (User Management): <span className="font-medium text-emerald-600">{state.registryUsers.length}</span></p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search orders, seller, lab..."
              value={activeTestingSearch}
              onChange={(e) => setActiveTestingSearch(e.target.value)}
              className="pl-8 h-9 w-[220px] text-xs"
            />
          </div>
          <Select value={regionFilter} onValueChange={setRegionFilter}>
            <SelectTrigger className="w-[120px] h-9 text-xs">
              <SelectValue placeholder="Region" />
            </SelectTrigger>
            <SelectContent>
              {regionOptions.map((r) => (
                <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={testingStatusFilter} onValueChange={setTestingStatusFilter}>
            <SelectTrigger className="w-[130px] h-9 text-xs">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="in_progress">In Progress</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>
          <button
            onClick={handleExportPartnerData}
            className="partner-outline-btn"
          >
            <Download className="w-4 h-4" />
            Export Data
          </button>
          <button
            onClick={() => setIsNewTestRequestOpen(true)}
            className="partner-outline-btn"
          >
            New Test Request
          </button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full min-w-0">
        <TabsList className="h-10 bg-muted p-1 gap-1 rounded-lg flex-wrap lg:flex-nowrap">
          <TabsTrigger value="active-testing-orders" className="rounded-md text-sm font-medium data-[state=active]:bg-card data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-accent dark:data-[state=active]:text-emerald-400 gap-2">
            Active Testing Orders <Badge variant="secondary" className="h-5 px-1.5">{activeTestingOrders.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="third-party" className="rounded-md text-sm font-medium data-[state=active]:bg-card data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-accent dark:data-[state=active]:text-emerald-400">
            3rd Party Details
          </TabsTrigger>
        </TabsList>

        <TabsContent value="active-testing-orders" className="mt-4 partner-module-text">
          <div className="space-y-6">
            <Card className="partner-active-testing-table border-none shadow-sm bg-card rounded-3xl overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between border-b border-border px-6 py-5">
                <div>
                  <CardTitle className="text-2xl font-bold text-slate-900 dark:text-white">Active Testing Orders</CardTitle>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <Input
                      placeholder="Search order, buyer, mineral..."
                      value={activeTestingSearch}
                      onChange={(e) => setActiveTestingSearch(e.target.value)}
                      className="pl-10 h-10 w-[280px] bg-muted border-none rounded-lg text-sm"
                    />
                  </div>
                </div>
              </CardHeader>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow className="hover:bg-transparent border-none">
                      <TableHead className="text-xs font-medium text-muted-foreground uppercase whitespace-nowrap px-4">Order ID</TableHead>
                      <TableHead className="text-xs font-medium text-muted-foreground uppercase whitespace-nowrap">Seller</TableHead>
                      <TableHead className="text-xs font-medium text-muted-foreground uppercase whitespace-nowrap">Mineral Type</TableHead>
                      <TableHead className="text-xs font-medium text-muted-foreground uppercase whitespace-nowrap">Lab Name</TableHead>
                      <TableHead className="text-xs font-medium text-muted-foreground uppercase whitespace-nowrap">Status</TableHead>
                      <TableHead className="text-xs font-medium text-muted-foreground uppercase whitespace-nowrap">Expected Delivery</TableHead>
                      <TableHead className="text-xs font-medium text-muted-foreground uppercase text-right whitespace-nowrap px-4">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredActiveTestingOrders.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-sm text-muted-foreground text-center py-12">
                          {activeTestingSearch.trim() || regionFilter !== "all" || testingStatusFilter !== "all"
                            ? "No orders match your search or filters."
                            : "No active testing orders. Data will appear when orders enter the testing pipeline."}
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredActiveTestingOrders.map((order) => (
                        <TableRow
                          key={order.id}
                          className="border-border hover-interactive cursor-pointer"
                          onClick={() => { setSelectedTestingOrderForDetail(order); setTestingOrderDetailTab("overview"); }}
                        >
                          <TableCell className="px-4 font-medium text-slate-900 dark:text-white text-sm whitespace-nowrap">{order.orderId}</TableCell>
                          <TableCell className="text-sm text-slate-700 dark:text-slate-300 whitespace-nowrap">{order.buyerSellerName}</TableCell>
                          <TableCell className="text-sm text-slate-600 dark:text-slate-400 whitespace-nowrap">{order.mineralType}</TableCell>
                          <TableCell className="text-sm text-slate-600 dark:text-slate-400 whitespace-nowrap max-w-[140px] truncate" title={order.labName}>{order.labName || "—"}</TableCell>
                          <TableCell className="whitespace-nowrap">
                            <Badge variant="outline" className={`text-xs font-semibold px-2.5 py-0.5 border-none ${order.testingStatus === "Completed" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" : order.testingStatus === "In Progress" ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"}`}>{order.testingStatus || "—"}</Badge>
                          </TableCell>
                          <TableCell className="text-sm text-slate-600 dark:text-slate-400 whitespace-nowrap">{order.expectedDeliveryDate || "—"}</TableCell>
                          <TableCell className="text-right px-4 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-1 flex-wrap">
                              <button
                                type="button"
                                onClick={() => { setSelectedTestingOrderForDetail(order); setTestingOrderDetailTab("overview"); }}
                                className="partner-fetch-btn partner-fetch-btn-sm"
                              >
                                <Eye className="w-4 h-4" />
                                View
                              </button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </Card>
          </div>
        </TabsContent>

        {false && (
        <TabsContent value="reports" className="mt-4">
          <div className="space-y-8">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">Reports & certificates</h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card className="border-none shadow-sm bg-card p-6 rounded-3xl flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-900/30 flex items-center justify-center">
                    <FileText className="w-6 h-6 text-emerald-500" />
                  </div>
                  <div>
                    <h3 className="text-2xl font-black text-slate-900 dark:text-white leading-none">{apiReports.length}</h3>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">Total Reports</p>
                  </div>
                </Card>
                <Card className={`border-none shadow-sm bg-card p-6 rounded-3xl flex items-center gap-4 ${apiReports.filter((r) => r.status === "Expiring Soon").length > 0 ? "border-l-4 border-l-red-500" : ""}`}>
                  <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-900/30 flex items-center justify-center">
                    <AlertCircle className="w-6 h-6 text-red-500" />
                  </div>
                  <div>
                    <h3 className="text-2xl font-black text-slate-900 dark:text-white leading-none">{apiReports.filter((r) => r.status === "Expiring Soon").length}</h3>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">Expiring Soon</p>
                  </div>
                </Card>
              </div>

              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">Certificate list</h3>
                  <Button variant="outline" className="rounded-xl border-border hover-interactive gap-2 h-10 font-semibold px-4" onClick={handleArchive}>
                    <History className="w-4 h-4" />
                    Archive
                  </Button>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <Card className="lg:col-span-8 border-none shadow-sm bg-card rounded-3xl overflow-hidden">
                  <div className="px-6 py-4 border-b border-border flex flex-wrap items-center justify-between gap-3 bg-muted/30">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {reportSelection.size > 0 ? `${reportSelection.size} selected` : "Select certificates below for batch verification"}
                    </span>
                    <Button className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl gap-2 h-9 font-semibold px-4 shadow-lg" onClick={handleBatchVerification}>
                      <ArrowUpRight className="w-4 h-4" />
                      Batch Verification
                      {reportSelection.size > 0 && (
                        <Badge variant="secondary" className="ml-1 bg-white/20 text-white border-0">{reportSelection.size}</Badge>
                      )}
                    </Button>
                  </div>
                  <Table>
                    <TableHeader className="bg-slate-50/50">
                      <TableRow className="border-none">
                        <TableHead className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-6 w-10">
                          <Checkbox
                            checked={apiReports.length > 0 && reportSelection.size === apiReports.length}
                            onCheckedChange={(c) => handleSelectAllReports(c === true)}
                            aria-label="Select all reports"
                          />
                        </TableHead>
                        <TableHead className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-8">Certificate ID</TableHead>
                        <TableHead className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Issue Date</TableHead>
                        <TableHead className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Expires On</TableHead>
                        <TableHead className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Mineral</TableHead>
                        <TableHead className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</TableHead>
                        <TableHead className="text-[10px] font-black text-slate-400 uppercase tracking-widest text-right px-8">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {apiReports.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} className="py-12 text-center text-sm text-muted-foreground">
                            No certification reports yet. Reports will appear when loaded from the API.
                          </TableCell>
                        </TableRow>
                      ) : apiReports.map((report) => (
                        <TableRow key={report.id} className="border-border hover-interactive cursor-pointer">
                          <TableCell className="px-6 w-10">
                            <Checkbox
                              checked={reportSelection.has(report.id)}
                              onCheckedChange={() => toggleReportSelection(report.id)}
                              aria-label={`Select ${report.id}`}
                            />
                          </TableCell>
                          <TableCell className="px-8 font-black text-slate-900 dark:text-white text-sm">{report.id}</TableCell>
                          <TableCell className="text-xs font-bold text-slate-500">{report.issueDate}</TableCell>
                          <TableCell className="text-xs font-bold text-slate-500">{report.expiryDate}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <FlaskConical className="w-3 h-3 text-slate-400" />
                              <span className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-tight">{report.mineral}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge className={`border-none font-black text-[9px] uppercase tracking-tighter ${report.status === 'Active' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                              {report.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right px-8">
                            <div className="flex items-center justify-end gap-2">
                              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg hover-interactive" onClick={() => handleReportViewDetails(report)} title="View details">
                                <Eye className="w-4 h-4 text-slate-400" />
                              </Button>
                              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg hover-interactive text-emerald-500" onClick={() => handleReportDownload(report)} title="Download">
                                <Download className="w-4 h-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Card>

                <Card className="lg:col-span-4 border-none shadow-sm bg-card rounded-3xl overflow-hidden">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base font-black flex items-center gap-2 text-slate-800 dark:text-slate-200">
                      <FileText className="w-4 h-4 text-emerald-500" />
                      Latest Report Previews
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4 pt-0">
                    {[
                      { title: "Gold Assay Report #1029", date: "Jan 28", img: "https://images.unsplash.com/photo-1705073703601-eed67020c5ee?w=400&h=200&fit=crop" },
                      { title: "Cobalt Purity Certificate", date: "Jan 25", img: "https://images.unsplash.com/photo-1570800384563-47b66b89d5df?w=400&h=200&fit=crop" },
                      { title: "ESG Compliance Scorecard", date: "Jan 22", img: "https://images.unsplash.com/photo-1532187875605-2fe358a71e48?w=400&h=200&fit=crop" },
                    ].map((preview, i) => (
                      <div
                        key={i}
                        className="group relative rounded-2xl overflow-hidden border border-border bg-muted/50 partner-tp-preview transition-all cursor-pointer"
                      >
                        <div className="flex">
                          <div className="w-24 h-24 flex-shrink-0 rounded-l-2xl overflow-hidden">
                            <ImageWithFallback
                              src={preview.img}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              alt={preview.title}
                            />
                          </div>
                          <div className="flex-1 min-w-0 p-3 flex flex-col justify-center">
                            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{preview.title}</p>
                            <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 mt-0.5">SGS Mumbai Lab • {preview.date}, 2026</p>
                          </div>
                          <div className="flex items-center pr-3 opacity-100" title="Open preview">
                            <div className="w-8 h-8 rounded-xl bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center">
                              <ArrowUpRight className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
                </div>
              </div>
          </div>
        </TabsContent>
        )}

        {/* Report view details dialog */}
        {false && (
        <Dialog open={!!selectedReport} onOpenChange={(open) => !open && setSelectedReport(null)}>
          <DialogContent className="sm:max-w-md rounded-xl border-border">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-slate-900 dark:text-white">Certificate details</DialogTitle>
              <DialogDescription>View and verify certificate information.</DialogDescription>
            </DialogHeader>
            {selectedReport && (
              <div className="space-y-4 py-2">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Certificate ID</p>
                    <p className="font-semibold text-slate-900 dark:text-white">{selectedReport.id}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Mineral</p>
                    <p className="font-semibold text-slate-900 dark:text-white">{selectedReport.mineral}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Issue date</p>
                    <p className="font-semibold text-slate-900 dark:text-white">{selectedReport.issueDate}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Expires on</p>
                    <p className="font-semibold text-slate-900 dark:text-white">{selectedReport.expiryDate}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Status</p>
                    <Badge className={`border-none text-xs ${selectedReport.status === "Active" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>
                      {selectedReport.status}
                    </Badge>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Lab</p>
                    <p className="font-semibold text-slate-900 dark:text-white">{displayPartnerName} Mumbai Lab</p>
                  </div>
                </div>
                <DialogFooter className="gap-2 pt-4">
                  <Button variant="outline" onClick={() => setSelectedReport(null)}>Close</Button>
                  <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={() => { handleReportDownload(selectedReport); setSelectedReport(null); }}>
                    <Download className="w-4 h-4 mr-2" />
                    Download
                  </Button>
                </DialogFooter>
              </div>
            )}
          </DialogContent>
        </Dialog>
        )}

        {/* Batch verification dialog – leads to Compliance & Verification */}
        {false && (
        <Dialog open={batchVerificationDialogOpen} onOpenChange={setBatchVerificationDialogOpen}>
          <DialogContent className="sm:max-w-md rounded-xl border-border">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-slate-900 dark:text-white">Batch verification</DialogTitle>
              <DialogDescription>
                {reportSelection.size} certificate(s) will be sent for verification to {displayPartnerName}. Track status and results in Compliance & Verification.
              </DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-4">
              <div className="rounded-lg border border-border bg-muted/30 p-3 max-h-32 overflow-y-auto">
                <p className="text-xs font-medium text-muted-foreground mb-2">Selected certificates</p>
                <div className="flex flex-wrap gap-2">
                  {apiReports.filter((r) => reportSelection.has(r.id)).map((r) => (
                    <Badge key={r.id} variant="secondary" className="font-mono text-xs">{r.id}</Badge>
                  ))}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                After starting, go to <strong>Compliance & Verification</strong> in the sidebar to view verification queue and status.
              </p>
              <DialogFooter className="gap-2 pt-2">
                <Button variant="outline" onClick={() => setBatchVerificationDialogOpen(false)}>Cancel</Button>
                <Button className="bg-primary hover:bg-primary/90" onClick={handleConfirmBatchVerification}>
                  Start verification
                </Button>
              </DialogFooter>
            </div>
          </DialogContent>
        </Dialog>
        )}

        {false && (
        <TabsContent value="performance" className="mt-4">
          <div className="space-y-8">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                {[
                  { label: "SLA Adherence", value: "94%", trend: "+2%", color: "text-emerald-500", icon: Shield },
                  { label: "Avg TAT", value: "22h", trend: "-2h", color: "text-emerald-600", icon: Clock },
                  { label: "Delayed Requests", value: "3", trend: "0", color: "text-orange-500", icon: AlertCircle },
                  { label: "Monthly Score", value: "92/100", trend: "+4", color: "text-teal-500", icon: Activity },
                ].map((stat, i) => (
                  <Card key={i} className="border-none shadow-sm bg-card p-6 rounded-3xl overflow-hidden group cursor-pointer hover-interactive hover:ring-2 hover:ring-emerald-500/20 transition-all" onClick={() => handlePerformanceStatClick(stat.label, stat.value, stat.trend)}>
                    <div className="flex items-start justify-between">
                      <div className="space-y-2">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{stat.label}</p>
                        <h3 className="text-3xl font-black text-slate-900 dark:text-white">{stat.value}</h3>
                        <div className={`flex items-center gap-1 text-[10px] font-black ${stat.trend.startsWith('+') ? 'text-emerald-500' : stat.trend.startsWith('-') ? 'text-emerald-600' : 'text-slate-400'}`}>
                          {stat.trend.startsWith('+') ? <ArrowUpRight className="w-3 h-3" /> : stat.trend.startsWith('-') ? <ArrowDownRight className="w-3 h-3" /> : null}
                          {stat.trend} <span className="text-slate-400 font-bold uppercase ml-1">vs L30D</span>
                        </div>
                      </div>
                      <div className="w-10 h-10 rounded-2xl bg-muted flex items-center justify-center group-hover:scale-110 transition-transform duration-500">
                        <stat.icon className={`w-5 h-5 ${stat.color}`} />
                      </div>
                    </div>
                  </Card>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {performanceDataFromApi.length === 0 ? (
                  <Card className="border-none shadow-sm bg-card rounded-3xl p-8 lg:col-span-2">
                    <p className="text-sm text-muted-foreground text-center py-12">No performance data yet. Metrics will appear when partner data is available from the API.</p>
                  </Card>
                ) : (
                <>
                <Card className="border-none shadow-sm bg-card rounded-3xl p-8">
                  <div className="flex items-center justify-between mb-8">
                    <div>
                      <h3 className="text-lg font-black text-slate-900 dark:text-white">
                        {performanceChartView === "score" ? "Monthly Performance Score" : "Test Volume (MTD)"}
                      </h3>
                      <p className="text-xs font-bold text-slate-500 mt-1">
                        {performanceChartView === "score" ? "Weighted index of TAT, accuracy, and re-test rates." : "Number of tests completed per month."}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="ghost" size="sm" className={`h-8 font-black text-[10px] uppercase ${performanceChartView === "score" ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30" : "opacity-50"}`} onClick={() => setPerformanceChartView("score")}>Score</Button>
                      <Button variant="ghost" size="sm" className={`h-8 font-black text-[10px] uppercase ${performanceChartView === "volume" ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30" : "opacity-50"}`} onClick={() => setPerformanceChartView("volume")}>Volume</Button>
                      <Button variant="outline" size="sm" className="h-8 gap-1 ml-2" onClick={handleExportPerformance}>
                        <Download className="w-3.5 h-3.5" /> Export
                      </Button>
                    </div>
                  </div>
                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={performanceDataFromApi}>
                        <defs>
                          <linearGradient id="colorScore" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10B981" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#10B981" stopOpacity={0}/>
                          </linearGradient>
                          <linearGradient id="colorVolume" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#6366F1" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#6366F1" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                        <XAxis 
                          dataKey="month" 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fontSize: 10, fontWeight: 800, fill: '#64748B' }}
                          dy={10}
                        />
                        <YAxis hide />
                        <Tooltip 
                          contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontWeight: 800, fontSize: '12px' }}
                        />
                        <Area 
                          type="monotone" 
                          dataKey={performanceChartView === "score" ? "score" : "volume"} 
                          stroke={performanceChartView === "score" ? "#10B981" : "#6366F1"} 
                          strokeWidth={4}
                          fillOpacity={1} 
                          fill={performanceChartView === "score" ? "url(#colorScore)" : "url(#colorVolume)"} 
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </Card>

                <Card className="border-none shadow-sm bg-card rounded-3xl p-8">
                  <div className="flex items-center justify-between mb-8">
                    <div>
                      <h3 className="text-lg font-black text-slate-900 dark:text-white">Re-test Rate (%)</h3>
                      <p className="text-xs font-bold text-slate-500 mt-1">Target: Below 2.5% for Platinum status.</p>
                    </div>
                    <Badge className="bg-emerald-100 text-emerald-700 border-none font-black text-[10px]">IN TARGET</Badge>
                  </div>
                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={performanceDataFromApi}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                        <XAxis 
                          dataKey="month" 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fontSize: 10, fontWeight: 800, fill: '#64748B' }}
                          dy={10}
                        />
                        <YAxis hide />
                        <Tooltip 
                          cursor={{ fill: '#F1F5F9' }}
                          contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontWeight: 800, fontSize: '12px' }}
                        />
                        <Bar dataKey="retest" radius={[10, 10, 0, 0]}>
                          {performanceDataFromApi.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.retest > 2.5 ? '#F43F5E' : '#10B981'} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
                </>
                )}
              </div>

                  <Card className="border-none shadow-sm bg-primary text-primary-foreground rounded-3xl p-8 overflow-hidden relative">
                <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-8">
                  <div className="space-y-4">
                    <h3 className="text-2xl font-black">Ready to scale {displayPartnerName} partnership?</h3>
                    <p className="text-slate-400 text-sm font-medium max-w-md">
                      Current performance metrics indicate that {displayPartnerName} Lubumbashi lab is at 95% capacity. Automated re-routing to Perth lab is suggested for iron ore batches.
                    </p>
                    <div className="flex gap-3 pt-2">
                      <Button className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl h-11 px-8" onClick={handleExpandSLA}>Expand Global SLA</Button>
                      <Button variant="ghost" className="text-white hover:bg-white/10 font-bold h-11 px-8 border border-white/20" onClick={handleReviewCapacityAudit}>Review Capacity Audit</Button>
                    </div>
                  </div>
                  <div className="w-48 h-48 rounded-full bg-emerald-500/10 flex items-center justify-center relative">
                    <div className="w-32 h-32 rounded-full border-4 border-emerald-500/50 border-t-emerald-500 animate-spin" />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <CheckCircle2 className="w-12 h-12 text-emerald-500" />
                    </div>
                  </div>
                </div>
                <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/5 rounded-full blur-3xl -mr-32 -mt-32" />
              </Card>
          </div>
        </TabsContent>
        )}

        {/* SLA expansion dialog */}
        {false && (
        <Dialog open={slaExpandDialogOpen} onOpenChange={setSlaExpandDialogOpen}>
          <DialogContent className="sm:max-w-md rounded-xl border-border">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-slate-900 dark:text-white">Expand Global SLA</DialogTitle>
              <DialogDescription>Request expanded SLA terms with {displayPartnerName}. Your request will be sent to the partner account manager.</DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-4">
              <p className="text-sm text-muted-foreground">Current tier: Priority Platinum. Requesting capacity and region expansion.</p>
              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setSlaExpandDialogOpen(false)}>Cancel</Button>
                <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={handleSubmitSLAExpand}>Submit request</Button>
              </DialogFooter>
            </div>
          </DialogContent>
        </Dialog>
        )}

        {/* Capacity audit dialog */}
        {false && (
        <Dialog open={capacityAuditDialogOpen} onOpenChange={setCapacityAuditDialogOpen}>
          <DialogContent className="sm:max-w-md rounded-xl border-border">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-slate-900 dark:text-white">Capacity Audit</DialogTitle>
              <DialogDescription>Review lab capacity and re-routing recommendations for {displayPartnerName}.</DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-4">
              <div className="rounded-lg border border-border p-4 space-y-2 text-sm">
                <p className="font-medium text-slate-900 dark:text-white">Lubumbashi Lab — 95% capacity</p>
                <p className="text-muted-foreground">Iron ore batches: re-route to Perth lab suggested.</p>
                <p className="text-muted-foreground">Gold / Cobalt: within capacity.</p>
              </div>
              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setCapacityAuditDialogOpen(false)}>Close</Button>
                <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={handleExportCapacityAudit}>
                  <Download className="w-4 h-4 mr-2" /> Export PDF
                </Button>
              </DialogFooter>
            </div>
          </DialogContent>
        </Dialog>
        )}

        {/* Account Manager activity logs dialog */}
        {false && (
        <Dialog open={accountManagerLogsOpen} onOpenChange={setAccountManagerLogsOpen}>
          <DialogContent className="sm:max-w-md rounded-xl border-border">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-slate-900 dark:text-white">Activity logs</DialogTitle>
              <DialogDescription>Recent activity with {displayPartnerName} account manager (John Doe).</DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-3 max-h-[320px] overflow-y-auto">
              {[
                { date: "Feb 16, 2026 10:30", action: "Contract status reviewed", type: "SLA" },
                { date: "Feb 14, 2026 14:00", action: "Monthly capacity report shared", type: "Report" },
                { date: "Feb 12, 2026 09:15", action: "Escalation response — TAT within 24h", type: "Escalation" },
                { date: "Feb 10, 2026 16:45", action: "Catalog expansion request acknowledged", type: "Request" },
                { date: "Feb 08, 2026 11:00", action: "Quarterly review meeting scheduled", type: "Meeting" },
              ].map((log, i) => (
                <div key={i} className="flex items-start gap-3 rounded-lg border border-border p-3 text-sm">
                  <History className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-white">{log.action}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{log.date} · {log.type}</p>
                  </div>
                </div>
              ))}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAccountManagerLogsOpen(false)}>Close</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        )}

        {false && (
        <TabsContent value="financials" className="mt-4">
          <div className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <Card className="border-none shadow-sm bg-card p-8 rounded-3xl relative overflow-hidden">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Tests Billed (MTD)</p>
                  <div className="flex items-baseline gap-2 mb-6">
                    <h3 className="text-4xl font-black text-slate-900 dark:text-white">156</h3>
                    <p className="text-sm font-bold text-emerald-500">+14% vs last mo.</p>
                  </div>
                  <div className="space-y-4">
                    <div className="flex justify-between text-xs font-bold text-slate-500">
                      <span>Total Revenue to SGS</span>
                      <span className="text-slate-900 dark:text-white">$24,500.00</span>
                    </div>
                    <Progress value={65} className="h-1.5 bg-emerald-500" />
                  </div>
                </Card>

                <Card className="border-none shadow-sm bg-card p-8 rounded-3xl relative overflow-hidden">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Pending Invoices</p>
                  <div className="flex items-baseline gap-2 mb-6">
                    <h3 className="text-4xl font-black text-slate-900 dark:text-white">$3,200.00</h3>
                    <p className="text-sm font-bold text-orange-500">Due in 5d</p>
                  </div>
                  <div className="flex gap-3 pt-2">
                    <Button className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90 font-bold rounded-xl h-11">Review Invoice</Button>
                    <Button size="icon" variant="outline" className="h-11 w-11 rounded-xl border-slate-200">
                      <ExternalLink className="w-4 h-4" />
                    </Button>
                  </div>
                </Card>

                <Card className="border-none shadow-sm bg-muted/50 p-8 rounded-3xl border border-dashed border-border">
                  <h4 className="text-sm font-black text-slate-400 uppercase tracking-widest mb-6 text-center">Standard Service Rates</h4>
                  <div className="space-y-4">
                    {[
                      { name: "Purity Analysis", price: "$150" },
                      { name: "Weight Verification", price: "$80" },
                      { name: "Full Assay Report", price: "$450" },
                      { name: "Fast Track Fee", price: "+$50" },
                    ].map((item, i) => (
                      <div key={i} className="flex items-center justify-between text-sm font-bold">
                        <span className="text-slate-600 dark:text-slate-400">{item.name}</span>
                        <span className="text-slate-900 dark:text-white">{item.price}</span>
                      </div>
                    ))}
                    <Button variant="link" className="w-full text-emerald-500 font-bold text-xs pt-2">View Full Price List</Button>
                  </div>
                </Card>
              </div>

              <Card className="border-none shadow-sm bg-card rounded-3xl overflow-hidden">
                <CardHeader className="px-8 py-6 flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-lg font-black text-slate-900 dark:text-white">Recent Financial Transactions</CardTitle>
                    <CardDescription className="text-xs font-medium text-slate-500 mt-1">Audit trail of all payments and billing requests processed for SGS.</CardDescription>
                  </div>
                  <Button variant="ghost" size="sm" className="font-bold text-emerald-500 gap-2">
                    View Financial Hub
                    <ArrowUpRight className="w-4 h-4" />
                  </Button>
                </CardHeader>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader className="bg-slate-50/50">
                      <TableRow className="border-none">
                        <TableHead className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-8">Transaction ID</TableHead>
                        <TableHead className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Date</TableHead>
                        <TableHead className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Description</TableHead>
                        {!hidePriceAmounts() && <TableHead className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Amount</TableHead>}
                        <TableHead className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</TableHead>
                        <TableHead className="text-[10px] font-black text-slate-400 uppercase tracking-widest text-right px-8">Method</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {financeTransactions.map((txn) => (
                        <TableRow
                          key={txn.id}
                          className={`border-border cursor-pointer transition-colors hover-interactive ${editingFinanceId === txn.id ? "bg-emerald-50 dark:bg-emerald-900/20 ring-inset ring-1 ring-emerald-200 dark:ring-emerald-800" : ""}`}
                          onClick={() => handleFinanceRowClick(txn)}
                        >
                          <TableCell className="px-8 font-black text-slate-900 dark:text-white text-sm">{txn.id}</TableCell>
                          <TableCell className="text-xs font-bold text-slate-500">{txn.date}</TableCell>
                          <TableCell className="text-xs font-bold text-slate-700 dark:text-slate-300">{txn.desc}</TableCell>
                          {!hidePriceAmounts() && <TableCell className="text-xs font-black text-slate-900 dark:text-white">{txn.amount}</TableCell>}
                          <TableCell>
                            <Badge className={`border-none font-black text-[9px] uppercase tracking-tighter ${txn.status === 'Paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-orange-100 text-orange-700'}`}>
                              {txn.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right px-8 text-[10px] font-black text-slate-400 uppercase tracking-widest">{txn.method}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </Card>

              <Card className="border-none shadow-sm bg-card rounded-3xl overflow-hidden">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base font-black flex items-center gap-2 text-slate-800 dark:text-slate-200">
                    <DollarSign className="w-4 h-4 text-emerald-500" />
                    {editingFinanceId ? "Edit finance detail" : "Add finance detail"}
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    {editingFinanceId
                      ? `Editing ${editingFinanceId}. Change the fields below and click Save changes.`
                      : "Click a row in the table above to edit it, or add a new transaction here."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                    <div className="space-y-2">
                      <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Description</Label>
                      <Input
                        placeholder="e.g. Batch Assay Fee - O-1234"
                        value={financeForm.desc}
                        onChange={(e) => setFinanceForm((f) => ({ ...f, desc: e.target.value }))}
                        className="rounded-xl border-border bg-card"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Amount</Label>
                      <Input
                        placeholder="e.g. 1200 or $1,200.00"
                        value={financeForm.amount}
                        onChange={(e) => setFinanceForm((f) => ({ ...f, amount: e.target.value }))}
                        className="rounded-xl border-border bg-card"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Date</Label>
                      <Input
                        placeholder="e.g. Jan 28, 2026"
                        value={financeForm.date}
                        onChange={(e) => setFinanceForm((f) => ({ ...f, date: e.target.value }))}
                        className="rounded-xl border-border bg-card"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Method</Label>
                      <Select value={financeForm.method} onValueChange={(v) => setFinanceForm((f) => ({ ...f, method: v }))}>
                        <SelectTrigger className="rounded-xl border-border bg-card">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Settlement">Settlement</SelectItem>
                          <SelectItem value="Direct Debit">Direct Debit</SelectItem>
                          <SelectItem value="Wire">Wire</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</Label>
                      <Select value={financeForm.status} onValueChange={(v) => setFinanceForm((f) => ({ ...f, status: v }))}>
                        <SelectTrigger className="rounded-xl border-border bg-card">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Paid">Paid</SelectItem>
                          <SelectItem value="Pending">Pending</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <Button className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl gap-2 h-10 font-semibold px-5" onClick={saveFinanceDetail}>
                      <DollarSign className="w-4 h-4" />
                      {editingFinanceId ? "Save changes" : "Add to details"}
                    </Button>
                    {editingFinanceId && (
                      <Button variant="outline" className="rounded-xl h-10 font-semibold px-5 border-slate-200" onClick={cancelEditFinance}>
                        Cancel
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
          </div>
        </TabsContent>
        )}

        <TabsContent value="third-party" className="mt-4">
          <div className="partner-tp-shell partner-module-text">
          <div className="partner-tp-panel">
            <div className="p-4 sm:p-6 space-y-6">
              <div>
                <h2 className="text-2xl font-bold text-foreground">3rd Party Testing Details</h2>
                <p className="text-sm text-muted-foreground mt-1">Sell orders in Dashboard Contacted — internal vs customer-facing testing info.</p>
              </div>

              <div className="partner-tp-card p-4 space-y-3">
                <Label className="text-[12px] font-semibold text-foreground">Sell order ID</Label>
                <div className="flex flex-wrap gap-2">
                  <Input
                    placeholder="Order ID (Mongo ObjectId or display id)"
                    value={tpOrderIdInput}
                    onChange={(e) => setTpOrderIdInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && void tpLoadSellOrder()}
                    className="max-w-md h-10 text-[13px] rounded-lg border-border bg-muted focus-visible:ring-primary focus-visible:border-primary focus-visible:shadow-[0_0_0_3px_rgba(22,163,74,0.1)]"
                    style={{ boxShadow: undefined }}
                  />
                  <button
                    type="button"
                    disabled={tpLookupLoading}
                    onClick={() => void tpLoadSellOrder()}
                    className="partner-fetch-btn disabled:opacity-50"
                  >
                    {tpLookupLoading ? "Loading…" : "Fetch Order"}
                  </button>
                </div>
                {tpOrder && (
                  <div className="flex flex-wrap gap-4 text-[13px] text-foreground pt-2 border-t border-border">
                    <span><span className="text-muted-foreground">Seller:</span> {tpOrder.seller?.name ?? "—"}</span>
                    <span><span className="text-muted-foreground">Mineral:</span> {String(tpOrder.mineral ?? "—")}</span>
                    <span><span className="text-muted-foreground">Qty:</span> {String(tpOrder.quantity ?? "—")}</span>
                    <span><span className="text-muted-foreground">Location:</span> {tpOrder.siteLocation ?? "—"}</span>
                  </div>
                )}
              </div>

              {tpOrder && (
                <div className="partner-tp-success-banner mb-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">ORDER ID</p>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="font-mono text-[13px] font-bold text-primary">
                          {(tpOrder as { orderId?: string }).orderId ?? tpOrder.id}
                        </span>
                        <StatusBadge orderType="Sell" status={tpOrder.status} />
                      </div>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">MINERAL</p>
                      <p className="text-[13px] font-semibold text-foreground mt-1">
                        {(tpOrder as { mineralName?: string }).mineralName ?? tpOrder.mineral ?? "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">QUANTITY</p>
                      <p className="text-[13px] font-semibold text-foreground mt-1">{tpOrder.quantity ?? "—"}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">SELLER</p>
                      <p className="text-[13px] font-semibold text-foreground mt-1">{tpOrder.seller?.name ?? "—"}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">SELLER LOCATION</p>
                      <p className="text-[13px] font-semibold mt-1" style={{ color: "#ea580c" }}>
                        {(tpOrder as { location?: string; sellerLocation?: string }).location ??
                          (tpOrder as { sellerLocation?: string }).sellerLocation ??
                          tpOrder.siteLocation ??
                          "—"}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-4">
                <div ref={tpInternalDetailsRef} className="partner-tp-internal p-4 sm:p-5 space-y-4 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-foreground">Internal Details</h3>
                      <p className="text-[11px] text-muted-foreground">(Dashboard only — not sent to seller)</p>
                      {tpInternalLastEditedAt && (
                        <p className="text-[11px] text-muted-foreground mt-1">
                          Last edited at {tpFormatSentAt(tpInternalLastEditedAt)}
                        </p>
                      )}
                    </div>
                    {tpInternalSaved ? (
                      <div className="flex flex-wrap gap-2 justify-end">
                        {!tpEditInternal ? (
                          <button
                            type="button"
                            onClick={() => {
                              tpInternalSnapshotRef.current = tpCaptureInternalSnapshot();
                              setTpEditInternal(true);
                            }}
                            className="partner-outline-btn partner-outline-btn-sm font-semibold"
                          >
                            Edit
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                if (tpInternalSnapshotRef.current) {
                                  tpRestoreInternalSnapshot(tpInternalSnapshotRef.current);
                                }
                                setTpEditInternal(false);
                                tpInternalSnapshotRef.current = null;
                              }}
                              className="partner-outline-btn partner-outline-btn-sm font-semibold"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={tpSaveLoading}
                              onClick={() => void tpSaveInternal()}
                              className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                            >
                              Save
                            </button>
                          </>
                        )}
                      </div>
                    ) : null}
                  </div>
                  {tpWarnResendLab && (
                    <div
                      className="rounded-lg px-3 py-2 text-[12px] font-medium border border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
                      role="status"
                    >
                      Details changed — resend notification to update lab
                    </div>
                  )}
                  {tpLoadedExistingTestingRecord && (
                    <div
                      role="status"
                      className="mb-1 rounded-lg border border-primary/30 bg-primary/10 px-3.5 py-2.5 text-xs text-primary"
                    >
                      Existing testing record loaded — saving will update this record
                    </div>
                  )}
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label className="text-[12px] font-semibold text-foreground">Testing Company / Lab *</Label>
                      <button
                        type="button"
                        disabled={!tpInternalFieldsEditable}
                        onClick={() => setTpAddLabOpen(true)}
                        className="partner-outline-btn partner-outline-btn-xs font-semibold disabled:opacity-50"
                      >
                        + Add lab
                      </button>
                    </div>
                    <p className="text-[11px] text-muted-foreground">Preset list + labs you add (saved for all admins).</p>
                    <Select value={tpCompany || "__none__"} onValueChange={(v) => setTpCompany(v === "__none__" ? "" : v)} disabled={!tpInternalFieldsEditable}>
                      <SelectTrigger className="h-10 rounded-lg border-border bg-muted text-[13px] disabled:opacity-60">
                        <SelectValue placeholder="Select lab" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">Select lab</SelectItem>
                        {tpLabOptions.map((l) => (
                          <SelectItem key={l} value={l}>{l}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {tpFieldErrors.company && <p className="text-[11px] text-red-600">{tpFieldErrors.company}</p>}
                  </div>
                  {tpCompany === "Other" && (
                    <div className="space-y-1">
                      <Label className="text-[12px] font-semibold text-foreground">Custom Lab Name *</Label>
                      <Input value={tpCustomLab} onChange={(e) => setTpCustomLab(e.target.value)} disabled={!tpInternalFieldsEditable} className="h-10 rounded-lg border-border bg-muted text-[13px] disabled:opacity-60" />
                      {tpFieldErrors.customLab && <p className="text-[11px] text-red-600">{tpFieldErrors.customLab}</p>}
                    </div>
                  )}
                  <div className="space-y-1">
                    <Label className="text-[12px] font-semibold text-foreground">Testing Agent / Contact *</Label>
                    <Input value={tpAgent} onChange={(e) => setTpAgent(e.target.value)} placeholder="Name + phone" disabled={!tpInternalFieldsEditable} className="h-10 rounded-lg border-border bg-muted text-[13px] disabled:opacity-60" />
                    {tpFieldErrors.agent && <p className="text-[11px] text-red-600">{tpFieldErrors.agent}</p>}
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[12px] font-semibold text-foreground">Our Team Member</Label>
                    <Input value={tpTeamMember} onChange={(e) => setTpTeamMember(e.target.value)} disabled={!tpInternalFieldsEditable} className="h-10 rounded-lg border-border bg-muted text-[13px] disabled:opacity-60" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label className="text-[12px] font-semibold text-foreground">Test Type *</Label>
                      <button
                        type="button"
                        disabled={!tpInternalFieldsEditable}
                        onClick={() => setTpAddTypeOpen(true)}
                        className="partner-outline-btn partner-outline-btn-xs font-semibold disabled:opacity-50"
                      >
                        + Add test type
                      </button>
                    </div>
                    <p className="text-[11px] text-muted-foreground">Standard types + any you create below.</p>
                    <Select value={tpTestType || "__none_t__"} onValueChange={(v) => setTpTestType(v === "__none_t__" ? "" : v)} disabled={!tpInternalFieldsEditable}>
                      <SelectTrigger className="h-10 rounded-lg border-border bg-muted text-[13px] disabled:opacity-60">
                        <SelectValue placeholder="Select type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none_t__">Select type</SelectItem>
                        {tpTestTypeOptions.map((t) => (
                          <SelectItem key={t} value={t}>{t}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {tpFieldErrors.testType && <p className="text-[11px] text-red-600">{tpFieldErrors.testType}</p>}
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[12px] font-semibold text-foreground">Visit Date & Time *</Label>
                    <Input type="datetime-local" value={tpVisitDate} onChange={(e) => setTpVisitDate(e.target.value)} disabled={!tpInternalFieldsEditable} className="h-10 rounded-lg border-border bg-muted text-[13px] disabled:opacity-60" />
                    {tpFieldErrors.visitDate && <p className="text-[11px] text-red-600">{tpFieldErrors.visitDate}</p>}
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[12px] font-semibold text-foreground">Testing Amount / Cost</Label>
                    <div
                      className={`flex h-10 items-center rounded-lg border border-border bg-muted overflow-hidden ${!tpInternalFieldsEditable ? "opacity-60" : ""}`}
                    >
                      <span className="shrink-0 pl-3 pr-1 text-[13px] font-medium text-muted-foreground select-none">$</span>
                      <Input
                        value={tpTestCost}
                        onChange={(e) => setTpTestCost(e.target.value)}
                        type="number"
                        disabled={!tpInternalFieldsEditable}
                        className="h-10 flex-1 min-w-0 border-0 bg-transparent pl-1 pr-3 text-[13px] shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
                      />
                    </div>
                  </div>
                  <div className="rounded-[10px] p-[14px] space-y-3 border border-primary/30 bg-primary/5">
                    <p className="text-[12px] font-semibold text-foreground">Finance Details</p>
                    <div className="space-y-1">
                      <label style={{ fontSize: "12px", fontWeight: "600", color: "#374151", display: "block", marginBottom: "4px" }}>Invoice Number</label>
                      <Input value={tpInvoice} onChange={(e) => setTpInvoice(e.target.value)} disabled={!tpInternalFieldsEditable} className="h-10 rounded-lg border-border bg-card text-[13px] disabled:opacity-60" />
                    </div>
                    <div className="space-y-1">
                      <label style={{ fontSize: "12px", fontWeight: "600", color: "#374151", display: "block", marginBottom: "4px" }}>Payment Status</label>
                      <Select value={tpPayStatus} onValueChange={setTpPayStatus} disabled={!tpInternalFieldsEditable}>
                        <SelectTrigger className="h-10 rounded-lg border-border bg-card text-[13px] disabled:opacity-60"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {["Pending", "Paid", "Partial", "Overdue"].map((p) => (
                            <SelectItem key={p} value={p}>{p}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <label style={{ fontSize: "12px", fontWeight: "600", color: "#374151", display: "block", marginBottom: "4px" }}>Amount Paid</label>
                      <div
                        className={`flex h-10 items-center rounded-lg border border-border bg-card overflow-hidden ${!tpInternalFieldsEditable ? "opacity-60" : ""}`}
                      >
                        <span className="shrink-0 pl-3 pr-1 text-[13px] font-medium text-muted-foreground select-none">$</span>
                        <Input
                          value={tpAmtPaid}
                          onChange={(e) => setTpAmtPaid(e.target.value)}
                          type="number"
                          disabled={!tpInternalFieldsEditable}
                          className="h-10 flex-1 min-w-0 border-0 bg-transparent pl-1 pr-3 text-[13px] shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label style={{ fontSize: "12px", fontWeight: "600", color: "#374151", display: "block", marginBottom: "4px" }}>Payment Date</label>
                      <Input type="datetime-local" value={tpPayDate} onChange={(e) => setTpPayDate(e.target.value)} disabled={!tpInternalFieldsEditable} className="h-10 rounded-lg border-border bg-card text-[13px] disabled:opacity-60" />
                    </div>
                  </div>
                  <div
                    className={`border-2 border-dashed border-border rounded-lg p-6 text-center bg-muted ${tpInternalFieldsEditable ? "cursor-pointer" : "cursor-not-allowed opacity-60"}`}
                    onDragOver={(e) => tpInternalFieldsEditable && e.preventDefault()}
                    onDrop={(e) => {
                      if (!tpInternalFieldsEditable) return;
                      e.preventDefault();
                      const f = e.dataTransfer.files[0];
                      if (f && f.size <= 10 * 1024 * 1024 && /\.(pdf|png|jpe?g)$/i.test(f.name)) setTpReportFile(f);
                      else toast.error("Invalid file", { description: "PDF/PNG/JPG, max 10MB" });
                    }}
                    onClick={() => {
                      if (!tpInternalFieldsEditable) return;
                      const inp = document.createElement("input");
                      inp.type = "file";
                      inp.accept = ".pdf,.png,.jpg,.jpeg";
                      inp.onchange = () => {
                        const f = inp.files?.[0];
                        if (!f) return;
                        if (f.size > 10 * 1024 * 1024) toast.error("File too large", { description: "Max 10MB" });
                        else setTpReportFile(f);
                      };
                      inp.click();
                    }}
                  >
                    <Upload className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
                    <p className="text-[13px] text-foreground font-medium">Report / Certificate Upload</p>
                    <p className="text-[11px] text-muted-foreground">PDF, PNG, JPG — max 10MB</p>
                    {(tpReportFile || tpCurrentDoc?.reportFileName) && (
                      <p className="text-[12px] text-primary mt-2 font-medium">{tpReportFile?.name ?? tpCurrentDoc?.reportFileName}</p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[12px] font-semibold text-foreground">Internal Notes</Label>
                    <Textarea
                      placeholder="Internal observations, findings — not visible to seller"
                      value={tpInternalNotes}
                      onChange={(e) => setTpInternalNotes(e.target.value)}
                      disabled={!tpInternalFieldsEditable}
                      className="min-h-[100px] rounded-lg border-border bg-muted text-[13px] disabled:opacity-60"
                    />
                  </div>
                  {import.meta.env.DEV && (
                    <button
                      type="button"
                      onClick={() => {
                        setTpCompany("OMAC Laboratories");
                        setTpAgent("John Smith");
                        setTpVisitDate("2026-05-15T10:00");
                        setTpTestType("Weight verification");
                        setTpTestCost("250");
                        setTpPayStatus("Paid");
                        setTpInvoice("INV-OMAC-2026-001");
                        setTpCustLocation("Land marvel, Adyar, Chennai, Tamil Nadu");
                        setTpInternalNotes(
                          "Standard mineral weight verification. Sample weight: 25g confirmed.",
                        );
                        toast.success("Internal details filled");
                      }}
                      className="partner-dev-btn mb-2"
                    >
                      Fill Internal Details
                    </button>
                  )}
                  {(!tpInternalSaved || !tpEditInternal) && (
                    <button
                      type="button"
                      disabled={!tpOrder || tpSaveLoading}
                      onClick={() => void tpSaveInternal()}
                      className="partner-fetch-btn w-full disabled:opacity-50"
                    >
                      💾 Save Internal Details
                    </button>
                  )}
                  {tpInternalSaved && tpOrder ? (
                    <div className="rounded-[12px] border border-primary/30 bg-white p-4 space-y-3 mt-2">
                      <h4 className="text-[13px] font-bold text-foreground">Send to Lab</h4>
                      <p className="text-[11px] text-muted-foreground">Opens email or SMS on this device. Fill in lab contact if missing from the lab directory.</p>
                      <div className="space-y-1">
                        <Label className="text-[12px] font-semibold text-foreground">Lab Email</Label>
                        <Input
                          value={tpLabEmail}
                          onChange={(e) => setTpLabEmail(e.target.value)}
                          placeholder="Lab contact email"
                          className="h-10 rounded-lg border-border bg-muted text-[13px]"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[12px] font-semibold text-foreground">Lab Mobile Number</Label>
                        <Input
                          value={tpLabMobile}
                          onChange={(e) => setTpLabMobile(e.target.value)}
                          placeholder="Lab SMS number"
                          className="h-10 rounded-lg border-border bg-muted text-[13px]"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[12px] font-semibold text-foreground">Message preview</Label>
                        <Textarea readOnly value={tpLabPreviewMessage} rows={3} className="rounded-lg border-border bg-[#f3f4f6] text-[13px] text-foreground" />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button type="button" onClick={() => tpSendLabChannel("email")} className="partner-outline-btn">
                          {tpLabSendLog.some((e) => e.channel === "email") ? "Resend via Email" : "Send via Email"}
                        </button>
                        <button type="button" onClick={() => tpSendLabChannel("sms")} className="partner-outline-btn">
                          {tpLabSendLog.some((e) => e.channel === "sms") ? "Resend via SMS" : "Send via SMS"}
                        </button>
                      </div>
                      {tpLabSendLog.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            const last = tpLabSendLog[tpLabSendLog.length - 1];
                            if (last) tpResendLab(last.channel);
                          }}
                          className="partner-outline-btn w-full"
                        >
                          Resend (last channel)
                        </button>
                      ) : null}
                      {tpLabSendLog.length > 0 && (
                        <p className="text-[12px] text-foreground font-medium">
                          Sent via {tpLabSendLog[tpLabSendLog.length - 1].channel === "email" ? "email" : "SMS"} at{" "}
                          {tpFormatSentAt(tpLabSendLog[tpLabSendLog.length - 1].at)}
                        </p>
                      )}
                      {tpLabSendLog.length > 1 && (
                        <div className="text-[11px] text-muted-foreground space-y-1 border-t border-border pt-2">
                          <p className="font-semibold text-foreground">Send history</p>
                          <ul className="list-disc pl-4 space-y-0.5">
                            {tpLabSendLog.map((e, i) => (
                              <li key={`${e.at}-${i}`}>
                                {e.channel === "email" ? "Email" : "SMS"} · {tpFormatSentAt(e.at)}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>

                {tpOrder != null ? (
                  <div className="rounded-[14px] p-4 sm:p-5 space-y-4 shadow-[0_1px_4px_rgba(0,0,0,0.06)] border border-green-200 bg-green-50">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-foreground">Customer Details</h3>
                        <p className="text-[11px] text-muted-foreground">Information shown to the seller after you verify.</p>
                        {tpCustomerLastEditedAt && (
                          <p className="text-[11px] text-muted-foreground mt-1">
                            Last edited at {tpFormatSentAt(tpCustomerLastEditedAt)}
                          </p>
                        )}
                      </div>
                      {tpInternalSaved ? (
                        <div className="flex flex-wrap gap-2 justify-end">
                          {!tpEditCustomer ? (
                            <button
                              type="button"
                              onClick={() => {
                                tpCustomerSnapshotRef.current = tpCaptureCustomerSnapshot();
                                setTpEditCustomer(true);
                              }}
                              className="partner-outline-btn partner-outline-btn-sm font-semibold"
                            >
                              Edit
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  if (tpCustomerSnapshotRef.current) {
                                    tpRestoreCustomerSnapshot(tpCustomerSnapshotRef.current);
                                  }
                                  setTpEditCustomer(false);
                                  tpCustomerSnapshotRef.current = null;
                                }}
                                className="partner-outline-btn partner-outline-btn-sm font-semibold"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => void tpSaveCustomer()}
                                className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                              >
                                Save
                              </button>
                            </>
                          )}
                        </div>
                      ) : null}
                    </div>
                    {tpWarnResendSellerVisit && (
                      <div
                        className="rounded-lg px-3 py-2 text-[12px] font-medium border border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
                        role="status"
                      >
                        Details changed — resend notification to update seller
                      </div>
                    )}
                    {!tpInternalSaved ? (
                      <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-[13px] text-amber-800 font-medium dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-100">
                        🔒 Save internal details first
                      </div>
                    ) : null}
                    <div className="space-y-4">
                      <div className="space-y-1">
                        <Label className="text-[12px] font-semibold text-foreground">Testing Company (shown to seller)</Label>
                        <Input
                          value={tpCustCompany}
                          onChange={(e) => setTpCustCompany(e.target.value)}
                          disabled={!tpInternalSaved || !tpCustomerFieldsEditable}
                          className="h-10 rounded-lg border-border bg-card text-[13px] disabled:opacity-60"
                          placeholder="Company name as the seller will see it"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[12px] font-semibold text-foreground">Agent Contact</Label>
                        <Input
                          value={tpCustAgent}
                          onChange={(e) => setTpCustAgent(e.target.value)}
                          disabled={!tpInternalSaved || !tpCustomerFieldsEditable}
                          className="h-10 rounded-lg border-border bg-card text-[13px] disabled:opacity-60"
                          placeholder="Name, phone, or email"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[12px] font-semibold text-foreground">Scheduled Visit</Label>
                        <Input
                          type="datetime-local"
                          value={tpCustVisit}
                          onChange={(e) => setTpCustVisit(e.target.value)}
                          disabled={!tpInternalSaved || !tpCustomerFieldsEditable}
                          className="h-10 rounded-lg border-border bg-card text-[13px] disabled:opacity-60"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[12px] font-semibold text-foreground">Test Type</Label>
                        <Input
                          readOnly
                          value={tpTestType || tpCustTestType || ""}
                          disabled={!tpInternalSaved || !tpCustomerFieldsEditable}
                          className="h-10 rounded-lg border-border bg-[#f3f4f6] text-[13px] cursor-not-allowed text-muted-foreground disabled:opacity-60"
                          placeholder="Set in Internal Details"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[12px] font-semibold text-foreground">Visit Location / Address</Label>
                        <Input
                          value={tpCustLocation}
                          onChange={(e) => setTpCustLocation(e.target.value)}
                          disabled={!tpInternalSaved || !tpCustomerFieldsEditable}
                          className="h-10 rounded-lg border-border bg-card text-[13px] disabled:opacity-60"
                          placeholder="Address or site"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[12px] font-semibold text-foreground">Message to Seller</Label>
                        <Textarea
                          value={tpCustMessage}
                          onChange={(e) => setTpCustMessage(e.target.value)}
                          disabled={!tpInternalSaved || !tpCustomerFieldsEditable}
                          placeholder="Message sent with testing visit notification"
                          rows={4}
                          className="rounded-lg border-border bg-card text-[13px] disabled:opacity-60"
                        />
                      </div>
                    </div>
                    <Button
                      type="button"
                      className="w-full h-11 rounded-lg text-[13px] font-semibold bg-primary hover:bg-primary/90 text-primary-foreground disabled:opacity-50"
                      disabled={!tpInternalSaved || tpIsVerified}
                      onClick={() => void tpMarkVerified()}
                    >
                      Send to Seller
                    </Button>
                    {(!tpInternalSaved || !tpEditCustomer) && (
                      <button
                        type="button"
                        disabled={!tpInternalSaved}
                        onClick={() => void tpSaveCustomer()}
                        className="partner-outline-btn w-full disabled:opacity-50"
                      >
                        Save Customer Details
                      </button>
                    )}
                  </div>
                ) : null}

                {tpOrder && (
                  <div
                    className={`partner-tp-card rounded-[14px] p-5 space-y-4 ${!tpIsVerified ? "border border-amber-200 dark:border-amber-800" : ""}`}
                  >
                    {!tpIsVerified ? (
                      <div className="rounded-lg bg-[#fefce8] border border-amber-200 px-4 py-3 text-[13px] text-amber-800 font-medium">
                        You can notify the seller once internal details are saved. Mark as verified when ready to lock customer-facing fields.
                      </div>
                    ) : (
                      <p className="text-[13px] text-primary font-semibold">✅ Testing verified internally. Choose how to send.</p>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div
                        className={`rounded-[14px] p-4 border-2 transition-colors ${
                          tpSentVia.includes("app")
                            ? "border-primary bg-primary/10"
                            : "border-border bg-card"
                        }`}
                      >
                        <h4 className="text-sm font-bold text-foreground">In-App Notification</h4>
                        <p className="text-[12px] text-muted-foreground mb-2">Push via Expo to seller&apos;s device</p>
                        <p className="text-[12px] text-foreground bg-muted rounded-lg p-3 mb-3 border border-border">
                          🔬 Testing team from {tpCustCompany || "—"} will visit on {tpFormatVisit(tpCustVisit)}. Test: {tpCustTestType || "—"} · Agent: {tpCustAgent || "—"}
                        </p>
                        <button
                          type="button"
                          disabled={!tpOrder.userId}
                          onClick={() => void tpSendChannel("app")}
                          className="partner-fetch-btn w-full disabled:opacity-50"
                        >
                          {tpSentVia.includes("app") ? "Resend via App" : "📱 Send via App"}
                        </button>
                      </div>
                      <div
                        className={`rounded-[14px] p-4 border-2 transition-colors ${
                          tpSentVia.includes("email")
                            ? "border-primary bg-primary/10"
                            : "border-border bg-card"
                        }`}
                      >
                        <h4 className="text-sm font-bold text-foreground">Email Notification</h4>
                        <p className="text-[12px] text-muted-foreground mb-2">Sent via Resend to seller&apos;s email</p>
                        <p className="text-[12px] text-foreground bg-muted rounded-lg p-3 mb-3 border border-border">
                          ✉️ Dear {tpOrder.seller?.name ?? "Seller"}, your testing visit for order {tpOrder.id ?? "—"} is confirmed. Team: {tpCustCompany || "—"} · Date: {tpFormatVisit(tpCustVisit)}
                        </p>
                        <button
                          type="button"
                          disabled={!tpOrder.userId}
                          onClick={() => void tpSendChannel("email")}
                          className="partner-fetch-btn w-full disabled:opacity-50"
                        >
                          {tpSentVia.includes("email") ? "Resend via Email" : "✉️ Send via Email"}
                        </button>
                      </div>
                    </div>
                    {tpSellerNotifyHistory.length > 0 && (
                      <div className="text-[11px] text-muted-foreground space-y-1 border border-border rounded-lg p-3 bg-muted">
                        <p className="font-semibold text-foreground">Send history</p>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {tpSellerNotifyHistory.map((e, i) => (
                            <li key={`${e.at}-${e.channel}-${i}`}>
                              {e.channel === "app" ? "App" : "Email"} · {tpFormatSentAt(e.at)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={!tpOrder.userId}
                        onClick={() => void tpSendBoth()}
                        className="partner-fetch-btn disabled:opacity-50"
                      >
                        ⚡ Send via Both Channels
                      </button>
                    </div>
                  </div>
                )}

                {tpOrder && (
                  <>
                    <div className="rounded-[14px] p-4 sm:p-5 space-y-4 shadow-[0_1px_4px_rgba(0,0,0,0.06)] bg-white border border-border">
                      <div className="border-t border-border pt-4">
                        <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                              Test results received from testing company
                            </p>
                            {tpTestResultsLastEditedAt && (
                              <p className="text-[11px] text-muted-foreground mt-1">
                                Last edited at {tpFormatSentAt(tpTestResultsLastEditedAt)}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2 justify-end">
                            {!tpEditTestResults ? (
                              <button
                                type="button"
                                onClick={() => {
                                  tpTestResultsSnapshotRef.current = tpCaptureTestResultsSnapshot();
                                  setTpEditTestResults(true);
                                }}
                                className="partner-outline-btn partner-outline-btn-sm font-semibold"
                              >
                                Edit
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (tpTestResultsSnapshotRef.current) {
                                      tpRestoreTestResultsSnapshot(tpTestResultsSnapshotRef.current);
                                    }
                                    setTpEditTestResults(false);
                                    tpTestResultsSnapshotRef.current = null;
                                  }}
                                  className="partner-outline-btn partner-outline-btn-sm font-semibold"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={!tpActiveId || resultSaving}
                                  onClick={() => void tpSaveTestResults()}
                                  className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                                >
                                  Save
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                        {tpWarnResendSellerResult && (
                          <div
                            className="rounded-lg px-3 py-2 text-[12px] font-medium border border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100 mb-3"
                            role="status"
                          >
                            Details changed — resend notification to update seller
                          </div>
                        )}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <Label className="text-[12px] font-semibold text-foreground">Result status</Label>
                              {resultStatus === "Pass" && (
                                <span className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold bg-[#dcfce7] text-primary border border-[#bbf7d0]">Pass</span>
                              )}
                              {resultStatus === "Fail" && (
                                <span className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold bg-[#fef2f2] text-[#ef4444] border border-[#fecaca]">Fail</span>
                              )}
                              {resultStatus === "Conditional pass" && (
                                <span className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold bg-[#fef3c7] text-[#d97706] border border-[#fde68a]">Conditional</span>
                              )}
                              {resultStatus === "Awaiting results" && (
                                <span className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold bg-[#f3f4f6] text-muted-foreground border border-border">Awaiting</span>
                              )}
                            </div>
                            <Select
                              value={resultStatus || "__rs_none__"}
                              onValueChange={(v) => setResultStatus(v === "__rs_none__" ? "" : v)}
                              disabled={!tpTestResultsFieldsEditable}
                            >
                              <SelectTrigger className="h-10 rounded-lg border-border bg-muted text-[13px] disabled:opacity-60">
                                <SelectValue placeholder="Select result..." />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__rs_none__">Select result...</SelectItem>
                                <SelectItem value="Pass">Pass</SelectItem>
                                <SelectItem value="Fail">Fail</SelectItem>
                                <SelectItem value="Conditional pass">Conditional pass</SelectItem>
                                <SelectItem value="Awaiting results">Awaiting results</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[12px] font-semibold text-foreground">Certificate / reference number</Label>
                            <Input
                              value={resultRef}
                              onChange={(e) => setResultRef(e.target.value)}
                              placeholder="Lab certificate no. or ref"
                              disabled={!tpTestResultsFieldsEditable}
                              className="h-10 rounded-lg border-border bg-muted text-[13px] disabled:opacity-60"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[12px] font-semibold text-foreground">Mineral grade / quality</Label>
                            <Input
                              value={resultGrade}
                              onChange={(e) => setResultGrade(e.target.value)}
                              placeholder="e.g. 92% purity, 18 carat"
                              disabled={!tpTestResultsFieldsEditable}
                              className="h-10 rounded-lg border-border bg-muted text-[13px] disabled:opacity-60"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[12px] font-semibold text-foreground">Weight verified</Label>
                            <Input
                              value={resultWeight}
                              onChange={(e) => setResultWeight(e.target.value)}
                              placeholder="e.g. 248.5 kg verified"
                              disabled={!tpTestResultsFieldsEditable}
                              className="h-10 rounded-lg border-border bg-muted text-[13px] disabled:opacity-60"
                            />
                          </div>
                        </div>
                        <div className="space-y-1 mt-4">
                          <Label className="text-[12px] font-semibold text-foreground">Result notes / findings</Label>
                          <Textarea
                            value={resultNotes}
                            onChange={(e) => setResultNotes(e.target.value)}
                            placeholder="Summary of findings — internal"
                            rows={3}
                            disabled={!tpTestResultsFieldsEditable}
                            className="rounded-lg border-border bg-muted text-[13px] disabled:opacity-60"
                          />
                        </div>
                        <div className="space-y-1 mt-4">
                          <Label className="text-[12px] font-semibold text-foreground">
                            Upload test certificate or lab report (PDF/PNG/JPG)
                          </Label>
                          <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-3">
                            {tpSavedCertList.length === 0 && tpPendingCertFiles.length === 0 && (
                              <p className="text-[12px] text-muted-foreground text-center py-2">
                                No certificates uploaded yet.
                              </p>
                            )}
                            {tpSavedCertList.length > 0 && (
                              <div className="space-y-2">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                  Saved certificates
                                </p>
                                {tpSavedCertList.map((name, idx) => (
                                  <div
                                    key={`saved-cert-${idx}-${name}`}
                                    className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2"
                                  >
                                    <FileText className="w-4 h-4 shrink-0 text-primary" />
                                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
                                      {name}
                                    </span>
                                    {idx === 0 && resultFiles[0] && (
                                      <span className="shrink-0 text-[10px] font-semibold text-amber-700">
                                        Replaced on save
                                      </span>
                                    )}
                                    {tpTestResultsFieldsEditable && (
                                      <button
                                        type="button"
                                        className="shrink-0 text-[11px] font-semibold text-primary hover:underline"
                                        onClick={() => {
                                          tpPickResultCertFile((f) => {
                                            setResultFiles((prev) => {
                                              const next = prev.length ? [...prev] : [null];
                                              next[0] = f;
                                              return next;
                                            });
                                          });
                                        }}
                                      >
                                        Replace
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                            {tpPendingCertFiles.length > 0 && (
                              <div className="space-y-2">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                  New uploads (save to apply)
                                </p>
                                {tpPendingCertFiles.map(({ file, slotIndex }) => (
                                  <div
                                    key={`pending-cert-${slotIndex}-${file.name}`}
                                    className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 dark:border-emerald-800 dark:bg-emerald-950/30"
                                  >
                                    <FileText className="w-4 h-4 shrink-0 text-emerald-600" />
                                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
                                      {file.name}
                                    </span>
                                    <span className="shrink-0 text-[10px] font-semibold text-emerald-700">New</span>
                                    {tpTestResultsFieldsEditable && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setResultFiles((prev) => prev.filter((_, j) => j !== slotIndex))
                                        }
                                        className="shrink-0 text-[11px] font-semibold text-red-600 hover:underline"
                                      >
                                        Remove
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                            {tpTestResultsFieldsEditable && (
                              <div
                                className="border-2 border-dashed border-border rounded-lg p-4 text-center bg-muted cursor-pointer hover:bg-muted/80"
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  const f = e.dataTransfer.files[0];
                                  if (f && tpAcceptResultCertFile(f)) tpAddPendingCertFile(f);
                                }}
                                onClick={() => {
                                  tpPickResultCertFile((f) => tpAddPendingCertFile(f));
                                }}
                              >
                                <Upload className="w-7 h-7 mx-auto text-muted-foreground mb-1" />
                                <p className="text-[13px] text-foreground font-medium">
                                  Click or drag to add a certificate
                                </p>
                                <p className="text-[11px] text-muted-foreground">PDF, PNG, JPG — max 10MB each</p>
                              </div>
                            )}
                            {tpTestResultsFieldsEditable && resultFiles.length < 5 && (
                              <button
                                type="button"
                                onClick={() => setResultFiles((prev) => (prev.length >= 5 ? prev : [...prev, null]))}
                                className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-card px-3 py-2 text-[13px] font-semibold text-foreground hover:bg-muted"
                              >
                                <Plus className="w-4 h-4" />
                                Add another certificate or image
                              </button>
                            )}
                          </div>
                          {!tpTestResultsFieldsEditable && (
                            <p className="text-[11px] text-muted-foreground">Click Edit above to upload or change certificates.</p>
                          )}
                          {tpEditTestResults && (
                            <button
                              type="button"
                              disabled={!tpActiveId || resultSaving}
                              onClick={() => void tpSaveTestResults()}
                              className="w-full mt-2 rounded-md bg-emerald-600 px-3 py-2 text-[13px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                            >
                              {resultSaving ? "Saving..." : "Save"}
                            </button>
                          )}
                        </div>
                        {!tpEditTestResults && (
                          <>
                            {import.meta.env.DEV && (
                              <button
                                type="button"
                                onClick={() => {
                                  setResultStatus("Pass");
                                  setResultRef("CERT-OMAC-2026-001");
                                  toast.success("Test results filled");
                                }}
                                className="partner-dev-btn mb-2"
                              >
                                Fill Test Results
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={!tpActiveId || resultSaving}
                              onClick={() => void tpSaveTestResults()}
                              className="w-full mt-4 rounded-md bg-emerald-600 px-3 py-2 text-[13px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                            >
                              {resultSaving ? "Saving..." : "Save Test Results"}
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                  </>
                )}


                {tpOrder &&
                  tpActiveId &&
                  (Boolean(resultStatus.trim()) || Boolean((tpCurrentDoc as ApiTestingOrder & { testResultStatus?: string })?.testResultStatus)) && (
                  <div className="partner-tp-card rounded-[14px] p-4 sm:p-5 space-y-4">
                    <div className="border-t border-border pt-4">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-3">
                        Send test result to seller
                      </p>
                      <Textarea
                        value={resultMessage}
                        onChange={(e) => setResultMessage(e.target.value)}
                        rows={4}
                        className="rounded-lg border-border bg-muted text-[13px] mb-4"
                      />
                      {!tpOrder.userId ? (
                        <p className="text-[13px] text-muted-foreground">No user ID on this order</p>
                      ) : (
                        <div className="flex flex-wrap gap-3">
                          <button
                            type="button"
                            disabled={!tpOrder.userId}
                            onClick={() => void tpSendResultNotification("app")}
                            className="partner-outline-btn disabled:opacity-50"
                          >
                            {resultSentViaChannels.includes("app") ? "Resend via App" : "Send via App"}
                          </button>
                          <button
                            type="button"
                            disabled={!tpOrder.userId}
                            onClick={() => void tpSendResultNotification("email")}
                            className="partner-outline-btn disabled:opacity-50"
                          >
                            {resultSentViaChannels.includes("email") ? "Resend via Email" : "Send via Email"}
                          </button>
                        </div>
                      )}
                      {tpResultNotifyHistory.length > 0 && (
                        <div className="mt-4 text-[11px] text-muted-foreground space-y-1 border-t border-border pt-3">
                          <p className="font-semibold text-foreground">Send history</p>
                          <ul className="list-disc pl-4 space-y-0.5">
                            {tpResultNotifyHistory.map((e, i) => (
                              <li key={`${e.at}-${i}`}>
                                {e.channel === "app" ? "App" : "Email"} · {tpFormatSentAt(e.at)}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {tpOrder && onOpenOrderDetail && (
                  <button
                    type="button"
                    onClick={() => {
                      const storeOrder =
                        state.sellOrders.find((o) => String(o.id) === String(tpOrder.id)) ??
                        state.sellOrders.find(
                          (o) =>
                            String(o.orderId ?? "") ===
                            String((tpOrder as { orderId?: string }).orderId ?? tpOrder.id ?? ""),
                        );
                      onOpenOrderDetail(
                        orderDetailRouteId(
                          (storeOrder ?? ({ ...tpOrder, type: "Sell" } as Order)) as Order,
                        ),
                        "sell",
                      );
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-md bg-emerald-600 px-4 py-3 text-[14px] font-semibold text-white hover:bg-emerald-700"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back to Order
                  </button>
                )}
              </div>

            </div>
          </div>

          <Sheet open={testingDetailPanelOpen} onOpenChange={setTestingDetailPanelOpen}>
            <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
              <SheetHeader className="pb-4 border-b border-border">
                <SheetTitle className="text-[18px] font-bold text-foreground">Testing Record Details</SheetTitle>
                <SheetDescription className="text-[12px] text-muted-foreground">
                  <span className="font-mono text-[13px] font-bold text-primary">
                    {testingDetailPanelRow?.orderId ?? "—"}
                  </span>
                  <span className="mx-2">·</span>
                  <StatusBadge orderType="Sell" status={testingDetailPanelOrder?.status} />
                </SheetDescription>
              </SheetHeader>

              <div className="py-5 space-y-4">
                <div className="rounded-[10px] border border-primary/30 bg-primary/10 p-3.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">ORDER DETAILS</p>
                  {[
                    {
                      label: "Mineral",
                      value: String(
                        (testingDetailPanelOrder as { mineralName?: string } | null)?.mineralName ??
                          testingDetailPanelOrder?.mineral ??
                          "—",
                      ),
                    },
                    { label: "Quantity", value: String(testingDetailPanelOrder?.quantity ?? "—") },
                    {
                      label: "Location",
                      value: String(
                        (testingDetailPanelOrder as { location?: string; siteLocation?: string } | null)?.location ??
                          testingDetailPanelOrder?.siteLocation ??
                          "—",
                      ),
                      color: "#ea580c",
                    },
                  ].map((item, idx, arr) => (
                    <div
                      key={item.label}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        padding: "8px 0",
                        borderBottom: idx === arr.length - 1 ? "none" : "1px solid var(--border)",
                      }}
                    >
                      <span className="text-[12px] text-muted-foreground">{item.label}</span>
                      <span
                        className="text-[13px] font-semibold text-right max-w-[280px]"
                        style={{ color: item.color ?? "#111827" }}
                      >
                        {item.value}
                      </span>
                    </div>
                  ))}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", padding: "8px 0" }}>
                    <span className="text-[12px] text-muted-foreground">Order status</span>
                    <StatusBadge orderType="Sell" status={testingDetailPanelOrder?.status} />
                  </div>
                </div>

                <div className="rounded-[10px] border border-border p-[14px_16px]">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">TESTING TEAM</p>
                  {[
                    { label: "Testing lab", value: String(testingDetailPanelRow?.company || testingDetailPanelRow?.labName || "—") },
                    { label: "Agent", value: String(testingDetailPanelRow?.agent || "—") },
                    { label: "Team member", value: String(testingDetailPanelRow?.teamMember || "—") },
                    { label: "Visit date", value: String(testingDetailPanelRow?.visitDate || "—") },
                    { label: "Test type", value: String(testingDetailPanelRow?.testType || "—") },
                    {
                      label: "Visit location",
                      value: String(
                        (testingDetailPanelRow as { visitLocation?: string; customerLocation?: string } | null)?.visitLocation ??
                          testingDetailPanelRow?.customerLocation ??
                          "—",
                      ),
                    },
                  ].map((item, idx, arr) => (
                    <div
                      key={item.label}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        padding: "8px 0",
                        borderBottom: idx === arr.length - 1 ? "none" : "1px solid var(--border)",
                      }}
                    >
                      <span className="text-[12px] text-muted-foreground">{item.label}</span>
                      <span className="text-[13px] font-semibold text-foreground text-right max-w-[280px]">{item.value}</span>
                    </div>
                  ))}
                </div>

                <div className="rounded-[10px] border border-primary/30 bg-primary/10 p-3.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-primary mb-2">INTERNAL — NOT SENT TO SELLER</p>
                  {[
                    {
                      label: "Testing cost",
                      value: (() => {
                        const ext = testingDetailPanelRow as (ApiTestingOrder & { testingCost?: number | string | null }) | null;
                        const v = ext?.testCost ?? ext?.testingCost;
                        return v != null && String(v).trim() !== "" ? `$${v}` : "—";
                      })(),
                    },
                    {
                      label: "Invoice",
                      value: String(
                        (testingDetailPanelRow as { invoiceNumber?: string } | null)?.invoiceNumber ??
                          testingDetailPanelRow?.invoice ??
                          "—",
                      ),
                    },
                    {
                      label: "Payment status",
                      value: String(
                        (testingDetailPanelRow as { testingPayStatus?: string } | null)?.testingPayStatus ??
                          testingDetailPanelRow?.payStatus ??
                          "",
                      ),
                    },
                    { label: "Our team member", value: String(testingDetailPanelRow?.teamMember || "—") },
                    { label: "Internal notes", value: String(testingDetailPanelRow?.internalNotes || "—") },
                  ].map((item, idx, arr) => (
                    <div
                      key={item.label}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        padding: "8px 0",
                        borderBottom: idx === arr.length - 1 ? "none" : "1px solid var(--border)",
                      }}
                    >
                      <span className="text-[12px] text-muted-foreground">{item.label}</span>
                      {item.label === "Payment status" ? (
                        item.value ? (
                          item.value === "Paid" ? (
                            <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[#dcfce7] text-primary border border-[#bbf7d0]">Paid</span>
                          ) : item.value === "Pending" ? (
                            <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[#fef3c7] text-[#d97706] border border-[#fde68a]">Pending</span>
                          ) : item.value === "Partial" ? (
                            <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[#eff6ff] text-[#2563eb] border border-primary/30">Partial</span>
                          ) : item.value === "Overdue" ? (
                            <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[#fef2f2] text-[#ef4444] border border-[#fecaca]">Overdue</span>
                          ) : (
                            <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[#f3f4f6] text-muted-foreground border border-border">{item.value}</span>
                          )
                        ) : (
                          <span className="text-[13px] font-semibold text-foreground text-right max-w-[280px]">—</span>
                        )
                      ) : (
                        <span className="text-[13px] font-semibold text-foreground text-right max-w-[280px] whitespace-pre-wrap">{item.value}</span>
                      )}
                    </div>
                  ))}
                </div>

                <div className="rounded-[10px] border border-border p-[14px_16px]">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">TEST RESULTS FROM COMPANY</p>
                  {String((testingDetailPanelRow as { testResultStatus?: string } | null)?.testResultStatus ?? "").trim() ? (
                    <>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", padding: "8px 0", borderBottom: "1px solid #f3f4f6" }}>
                        <span className="text-[12px] text-muted-foreground">Result status</span>
                        {(() => {
                          const rs = String((testingDetailPanelRow as { testResultStatus?: string } | null)?.testResultStatus ?? "");
                          if (rs === "Pass") return <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[#dcfce7] text-primary border border-[#bbf7d0]">Pass</span>;
                          if (rs === "Fail") return <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[#fef2f2] text-[#ef4444] border border-[#fecaca]">Fail</span>;
                          if (rs === "Conditional pass") return <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[#fefce8] text-[#d97706] border border-[#fde68a]">Conditional pass</span>;
                          return <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[#f3f4f6] text-muted-foreground border border-border">{rs}</span>;
                        })()}
                      </div>
                      {[
                        { label: "Certificate ref", value: String((testingDetailPanelRow as { testResultRef?: string } | null)?.testResultRef || "—") },
                        { label: "Grade / quality", value: String((testingDetailPanelRow as { testResultGrade?: string } | null)?.testResultGrade || "—") },
                        { label: "Weight verified", value: String((testingDetailPanelRow as { testResultWeight?: string } | null)?.testResultWeight || "—") },
                        { label: "Result notes", value: String((testingDetailPanelRow as { testResultNotes?: string } | null)?.testResultNotes || "—") },
                      ].map((item, idx, arr) => (
                        <div
                          key={item.label}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "flex-start",
                            padding: "8px 0",
                            borderBottom: idx === arr.length - 1 ? "none" : "1px solid var(--border)",
                          }}
                        >
                          <span className="text-[12px] text-muted-foreground">{item.label}</span>
                          <span className="text-[13px] font-semibold text-foreground text-right max-w-[280px] whitespace-pre-wrap">{item.value}</span>
                        </div>
                      ))}
                    </>
                  ) : (
                    <div className="rounded-lg border border-border bg-muted p-3">
                      <p className="text-[13px] font-semibold text-muted-foreground">No test results recorded yet</p>
                      <p className="text-[12px] text-muted-foreground mt-1">Results will appear here after the testing company sends them back</p>
                    </div>
                  )}
                </div>

                <div className="rounded-[10px] border border-border p-[14px_16px]">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">SENT TO SELLER</p>
                  {[
                    { label: "Testing details sent", kind: "sent" as const },
                    { label: "Result sent", kind: "result" as const },
                    { label: "Verified", kind: "verified" as const },
                    { label: "Testing confirmed", kind: "confirmed" as const },
                  ].map((row, idx, arr) => (
                    <div
                      key={row.label}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        padding: "8px 0",
                        borderBottom: idx === arr.length - 1 ? "none" : "1px solid var(--border)",
                      }}
                    >
                      <span className="text-[12px] text-muted-foreground">{row.label}</span>
                      <div className="text-right max-w-[280px]">
                        {row.kind === "sent" && (
                          <div className="flex flex-wrap justify-end gap-1">
                            {!Array.isArray(testingDetailPanelRow?.sentVia) || testingDetailPanelRow.sentVia.length === 0 ? (
                              <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[#fef3c7] text-[#d97706] border border-[#fde68a]">Not sent</span>
                            ) : (
                              <>
                                {testingDetailPanelRow.sentVia.includes("app") && <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[#dcfce7] text-primary border border-[#bbf7d0]">App</span>}
                                {testingDetailPanelRow.sentVia.includes("email") && <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[#eff6ff] text-[#2563eb] border border-primary/30">Email</span>}
                              </>
                            )}
                          </div>
                        )}
                        {row.kind === "result" && (
                          <div className="flex flex-wrap justify-end gap-1">
                            {panelResultSentVia.length === 0 ? (
                              <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[#fef3c7] text-[#d97706] border border-[#fde68a]">Not sent</span>
                            ) : (
                              <>
                                {panelResultSentVia.includes("app") && <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[#dcfce7] text-primary border border-[#bbf7d0]">App</span>}
                                {panelResultSentVia.includes("email") && <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[#eff6ff] text-[#2563eb] border border-primary/30">Email</span>}
                              </>
                            )}
                          </div>
                        )}
                        {row.kind === "verified" && (
                          <>
                            {testingDetailPanelRow?.isVerified ? (
                              <>
                                <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[#dcfce7] text-primary border border-[#bbf7d0]">Verified ✓</span>
                                {testingDetailPanelRow.verifiedAt && (
                                  <p className="text-[11px] text-muted-foreground mt-1">{testingDetailPanelRow.verifiedAt}</p>
                                )}
                              </>
                            ) : (
                              <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[#f3f4f6] text-muted-foreground border border-border">Not verified</span>
                            )}
                          </>
                        )}
                        {row.kind === "confirmed" && (
                          <>
                            {(testingDetailPanelRow as { isConfirmed?: boolean } | null)?.isConfirmed ? (
                              <>
                                <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[#dcfce7] text-primary border border-[#bbf7d0]">Confirmed ✓</span>
                                {(testingDetailPanelRow as { confirmedAt?: string } | null)?.confirmedAt && (
                                  <p className="text-[11px] text-muted-foreground mt-1">{String((testingDetailPanelRow as { confirmedAt?: string }).confirmedAt)}</p>
                                )}
                                {testingDetailPanelRow?.reportFileName && (
                                  <p className="text-[12px] text-primary mt-1">📄 {testingDetailPanelRow.reportFileName}</p>
                                )}
                              </>
                            ) : (
                              <span className="inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[#f3f4f6] text-muted-foreground border border-border">Not confirmed</span>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={() => {
                      setTestingDetailPanelOpen(false);
                      tpInternalDetailsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                  >
                    Edit Details
                  </Button>
                  <Button
                    type="button"
                    className="flex-1 bg-primary hover:bg-primary/90 text-primary-foreground"
                    onClick={() => {
                      if (testingDetailPanelRow?.orderId) onOpenOrderDetail?.(testingDetailPanelRow.orderId, "sell");
                      setTestingDetailPanelOpen(false);
                    }}
                  >
                    Open Sell Order
                  </Button>
                </div>
              </div>
            </SheetContent>
          </Sheet>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={tpAddLabOpen} onOpenChange={setTpAddLabOpen}>
        <DialogContent className="rounded-[14px] sm:max-w-md border-border">
          <DialogHeader>
            <DialogTitle className="text-foreground">Add testing lab</DialogTitle>
            <DialogDescription className="text-[12px] text-muted-foreground">
              New labs are stored in the partners directory and appear in the &quot;Testing Company / Lab&quot; list for everyone.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label className="text-[12px] font-semibold text-foreground">Lab name *</Label>
              <Input
                value={tpNewLabName}
                onChange={(e) => setTpNewLabName(e.target.value)}
                placeholder="e.g. Regional Assay Center"
                className="rounded-lg border-border bg-muted text-[13px]"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[12px] font-semibold text-foreground">Location (optional)</Label>
              <Input
                value={tpNewLabLocation}
                onChange={(e) => setTpNewLabLocation(e.target.value)}
                placeholder="City, country"
                className="rounded-lg border-border bg-muted text-[13px]"
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" className="rounded-lg border-border" onClick={() => setTpAddLabOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={tpAddLabLoading}
              onClick={() => void handleTpAddLab()}
              className="rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-[13px]"
            >
              {tpAddLabLoading ? "Saving…" : "Save lab"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={tpAddTypeOpen} onOpenChange={setTpAddTypeOpen}>
        <DialogContent className="rounded-[14px] sm:max-w-md border-border">
          <DialogHeader>
            <DialogTitle className="text-foreground">Add test type</DialogTitle>
            <DialogDescription className="text-[12px] text-muted-foreground">
              Custom types are saved and appear in the &quot;Test Type&quot; dropdown alongside the standard list.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1 py-2">
            <Label className="text-[12px] font-semibold text-foreground">Type name *</Label>
            <Input
              value={tpNewTypeName}
              onChange={(e) => setTpNewTypeName(e.target.value)}
              placeholder="e.g. Portable XRF screening"
              className="rounded-lg border-border bg-muted text-[13px]"
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" className="rounded-lg border-border" onClick={() => setTpAddTypeOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={tpAddTypeLoading}
              onClick={() => void handleTpAddTestType()}
              className="rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-[13px]"
            >
              {tpAddTypeLoading ? "Saving…" : "Save type"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </>
      )}

      {/* 3rd Party Entry Detail — inline (side nav visible), not full-screen overlay */}
      {selectedThirdPartyForDetail && (() => {
        const entry = selectedThirdPartyForDetail;
        const order = [...(state.buyOrders ?? []), ...(state.sellOrders ?? [])].find((o) => o.id === entry.orderId);
        const linkedUser = order?.userId ? state.registryUsers.find((u) => u.id === order.userId) : null;
        const activeTesting = activeTestingOrders.find((a) => a.orderId === entry.orderId);
        const transaction = state.transactions.find((t) => t.orderId === entry.orderId);
        const userDetailsSet = getUserDetails(state, linkedUser?.id);
        const kycResult = linkedUser ? getKycVerificationResult(state, linkedUser.id) : undefined;
        const logisticsDetails = state.logisticsDetails?.[entry.orderId];
        const shipmentStatusLabel = entry.status === "In transit" ? "IN TRANSIT" : entry.status === "Sample received at lab" ? "TESTING" : entry.status === "Delivered" ? "DELIVERED" : (entry.status ?? "PENDING").toUpperCase().replace(/ /g, "_");
        return (
          <div className="flex flex-col w-full min-h-0 max-h-[calc(100dvh-7rem)] rounded-2xl border border-border overflow-hidden bg-card">
            <header className="border-b border-border px-6 py-4 shrink-0 bg-card flex flex-col gap-2 relative">
              <Button variant="ghost" size="icon" className="absolute top-4 right-4 rounded-full h-9 w-9 text-muted-foreground hover:text-foreground hover-interactive" onClick={() => setSelectedThirdPartyForDetail(null)} aria-label="Close">
                <X className="w-5 h-5" />
              </Button>
              <Button variant="ghost" size="sm" className="absolute top-4 left-6 rounded-xl gap-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover-interactive font-semibold" onClick={() => setSelectedThirdPartyForDetail(null)} aria-label="Back to list">
                <ArrowLeft className="w-4 h-4 shrink-0" />
                Back
              </Button>
              <div className="flex flex-col gap-2 pr-12 pt-10">
                <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-3 flex-wrap">
                  <span>{entry.orderId}</span>
                  <Badge className={`border-none font-black text-[9px] uppercase tracking-tighter ${entry.status === "Sample received at lab" ? "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400" : entry.status === "Delivered" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" : entry.status === "In transit" ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"}`}>
                    {shipmentStatusLabel}
                  </Badge>
                  <span className="text-base font-bold text-slate-600 dark:text-slate-400">{entry.testingPartner || entry.companyName || "—"}</span>
                  <span className="text-sm font-medium text-slate-500 dark:text-slate-400">Tracking: {entry.trackingNumber || "—"}</span>
                </h2>
              </div>
              <div className="flex gap-2 mt-1">
                <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setSelectedThirdPartyForDetail(null)}>Close</Button>
              </div>
            </header>

            {/* Single screen — card sections (Photo Evidence / Verification Pipeline style) */}
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6 bg-muted/30 dark:bg-background overscroll-contain pb-28">
              <div className="max-w-4xl mx-auto space-y-6 pb-4">
                {/* Card: User details */}
                <Card className="border border-border shadow-sm bg-card rounded-2xl overflow-visible hover-interactive">
                  <CardHeader className="pb-3 border-b border-border px-6 py-5">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center">
                        <User className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                      </div>
                      <div>
                        <CardTitle className="text-base font-black text-slate-900 dark:text-white">User details</CardTitle>
                        <CardDescription className="text-xs text-slate-500 dark:text-slate-400">Buyer/seller who created the test request.</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="px-6 py-5 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Order ID</span>{entry.orderId}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Mineral type</span>{order?.mineral ?? activeTesting?.mineralType ?? "—"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Testing partner</span>{entry.testingPartner ?? activeTesting?.testingPartner ?? "—"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Order creation date</span>{order?.createdAt ?? entry.submittedAt ?? "—"}</div>
                    </div>
                    {linkedUser ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm pt-3 border-t border-border">
                        <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">User name</span>{linkedUser.name}</div>
                        <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Company name</span>{order?.contactInfo?.companyName ?? linkedUser.preHomepageDetails?.company ?? "—"}</div>
                        <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Email</span>{linkedUser.email}</div>
                        <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Phone</span>{linkedUser.phone}</div>
                        <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">KYC status</span>{kycResult ? (kycResult.score ? `Verified (${kycResult.score}%)` : "Verified") : linkedUser.status}</div>
                        <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Role (Buyer / Seller)</span>{order?.type ?? linkedUser.role}</div>
                        <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Account status</span>{linkedUser.status}</div>
                        <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Registration date</span>{linkedUser.preHomepageDetails?.submittedAt ?? linkedUser.detailsVerifiedAt ?? "—"}</div>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500 dark:text-slate-400 pt-3 border-t border-border">No registry user linked to order {entry.orderId}.</p>
                    )}
                  </CardContent>
                </Card>

                {/* Card: Transaction details */}
                <Card className="border border-border shadow-sm bg-card rounded-2xl overflow-visible hover-interactive">
                  <CardHeader className="pb-3 border-b border-border px-6 py-5">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center">
                        <DollarSign className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                      </div>
                      <div>
                        <CardTitle className="text-base font-black text-slate-900 dark:text-white">Transaction details</CardTitle>
                        <CardDescription className="text-xs text-slate-500 dark:text-slate-400">Payment related to this test.</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="px-6 py-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Invoice number</span>{activeTesting?.invoice ?? transaction?.id ?? "—"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Testing fee</span>{activeTesting?.testingFee ? `${activeTesting.testingFee} ${activeTesting.currency ?? ""}`.trim() : entry.shippingAmount ? `${entry.shippingAmount} ${entry.shippingCurrency ?? ""}`.trim() : "—"}</div>
                      {!hidePriceAmounts() && (
                        <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Paid amount</span>{entry.shippingAmount ? `${entry.shippingAmount} ${entry.shippingCurrency ?? activeTesting?.currency ?? "USD"}`.trim() : transaction?.finalAmount ? `${transaction.finalAmount} ${transaction.currency}` : "—"}</div>
                      )}
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Balance amount</span>{activeTesting?.paymentStatus === "Partial" ? "Partial balance" : activeTesting?.paymentStatus === "Unpaid" ? (activeTesting?.testingFee ?? "—") : "0"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Currency</span>{activeTesting?.currency ?? entry.shippingCurrency ?? transaction?.currency ?? "—"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Payment status</span>{activeTesting?.paymentStatus ?? (entry.shippingAmount ? "Paid" : transaction?.status ?? "—")}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Payment method</span>{transaction?.method ?? "—"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Transaction ID</span>{transaction?.id ?? "—"}</div>
                      <div><span className="text-slate-500 dark:text-slate-400 block text-xs font-medium uppercase tracking-wider">Payment date</span>{transaction?.date ? `${transaction.date} ${transaction.time ?? ""}`.trim() : "—"}</div>
                    </div>
                    <Button variant="outline" size="sm" className="rounded-xl gap-1.5 mt-4">
                      <Download className="w-3.5 h-3.5" /> Receipt download
                    </Button>
                    {onNavigateToTransactions && transaction && (
                      <Button variant="ghost" size="sm" className="rounded-xl gap-1.5 mt-2 ml-2" onClick={() => { onNavigateToTransactions(transaction.id); setSelectedThirdPartyForDetail(null); }}>
                        Open in Transactions
                      </Button>
                    )}
                  </CardContent>
                </Card>

                {/* Card: Send to end user — certificate / lab report visible in app */}
                {order && (
                  <Card className="border border-border shadow-sm bg-card rounded-2xl overflow-hidden">
                    <CardHeader className="pb-3 border-b border-border px-6 py-5">
                      <div className="flex items-center gap-2">
                        <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center">
                          <Send className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        </div>
                        <div>
                          <CardTitle className="text-base font-black text-slate-900 dark:text-white">Send to end user</CardTitle>
                          <CardDescription className="text-xs text-slate-500 dark:text-slate-400">Notify the buyer/seller in the app. Certificate and lab report will appear under &quot;Links & details sent to you&quot; in their order.</CardDescription>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="px-6 py-5 flex flex-wrap gap-2">
                      {(() => {
                        const docs = entry.uploadedDocuments ?? [];
                        const hasCert = activeTesting?.certificatePdf ?? docs.some((d) => /certificate|cert/i.test(d));
                        const hasLab = activeTesting?.labReportPdf ?? docs.some((d) => /lab|report/i.test(d));
                        const dateStr = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) + " • " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
                        const sendToUser = (type: "testing_certificate" | "lab_report", label: string) => {
                          const existing = order.sentToUser ?? [];
                          if (existing.some((s) => s.type === type && s.date === dateStr)) {
                            toast.info("Already sent", { description: `${label} was already sent to the end user.` });
                            return;
                          }
                          const newSent = { type, label: `${label} — Testing & Certification`, date: dateStr, channel: "Dashboard", detail: `Sent for order ${entry.orderId}` };
                          const updatedSent = [...existing, newSent];
                          dispatch({ type: "UPDATE_ORDER", payload: { ...order, sentToUser: updatedSent } });
                          apiUpdateOrder(order.id, { sentToUser: updatedSent }).catch(() => toast.error("Failed to save"));
                          toast.success("Sent to end user", { description: `${label} will appear in the app for this order.` });
                        };
                        return (
                          <>
                            <Button size="sm" className="rounded-xl bg-emerald-600 hover:bg-emerald-700 gap-2" disabled={!hasCert} onClick={() => sendToUser("testing_certificate", "Final Certificate")}>
                              <Send className="w-4 h-4" /> Send certificate to end user
                            </Button>
                            <Button size="sm" variant="outline" className="rounded-xl gap-2" disabled={!hasLab} onClick={() => sendToUser("lab_report", "Lab Report")}>
                              <Send className="w-4 h-4" /> Send lab report to end user
                            </Button>
                            {!hasCert && !hasLab && <span className="text-xs text-slate-500 dark:text-slate-400 self-center">Upload a certificate or lab report in Documents uploaded below first.</span>}
                          </>
                        );
                      })()}
                    </CardContent>
                  </Card>
                )}

                {/* Card: Documents, payments & logistics (subsection) */}
                <Card className="border border-border shadow-sm bg-card rounded-2xl overflow-hidden">
                  <CardHeader className="pb-3 border-b border-border px-6 py-5">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 flex items-center justify-center">
                        <Share2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      </div>
                      <div>
                        <CardTitle className="text-base font-black text-slate-900 dark:text-white">Documents, payments & logistics</CardTitle>
                        <CardDescription className="text-xs text-slate-500 dark:text-slate-400">Upload proof documents and send payment or logistics links for this order. Tied to verification details.</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="px-6 py-5 space-y-4">
                    <div className="p-4 rounded-2xl border border-border bg-muted/30 space-y-2">
                      <h4 className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-2">
                        <FileCheck className="w-3.5 h-3.5 text-emerald-500" />
                        Verification (this order)
                      </h4>
                      <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {entry.orderId} — {(entry.uploadedDocuments ?? []).length > 0 ? (entry.uploadedDocuments ?? []).join(", ") : "No documents yet"} · <Badge className={`border-none font-black text-[9px] uppercase ml-1 ${entry.status === "Sample received at lab" || entry.status === "Delivered" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"}`}>{entry.status ?? "Pending"}</Badge>
                      </p>
                    </div>
                    <div className="flex flex-col gap-4 sm:gap-6 md:flex-row md:flex-wrap md:gap-6">
                      <div className="flex-1 w-full min-w-[260px] rounded-2xl border border-border bg-muted/30 p-4 sm:p-5 space-y-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-card border border-border flex items-center justify-center">
                            <Upload className="w-4 h-4 text-emerald-500" />
                          </div>
                          <h4 className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Upload document for proof</h4>
                        </div>
                        <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Certificates, invoices, or compliance proof. PDF, DOC, images.</p>
                        <input ref={proofFileInputRef} type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" multiple className="hidden" onChange={handleProofUpload} />
                        <Button variant="outline" className="partner-dashed-upload w-full rounded-xl border-2 border-dashed border-border h-20 flex flex-col gap-2 hover-interactive" onClick={() => proofFileInputRef.current?.click()}>
                          <Upload className="w-5 h-5 text-slate-400 shrink-0" />
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Choose file(s)</span>
                        </Button>
                        {proofDocNames.length > 0 && (
                          <div className="rounded-xl border border-border bg-card/50 p-3 space-y-2 min-w-0">
                            <p className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Uploaded ({proofDocNames.length})</p>
                            <ul className="text-xs font-medium text-slate-600 dark:text-slate-400 space-y-1.5 max-h-20 overflow-y-auto">
                              {proofDocNames.slice(-5).map((name, i) => (
                                <li key={i} className="flex items-center gap-2 break-all" title={name}>
                                  <FileText className="w-3.5 h-3.5 flex-shrink-0 text-slate-400" />
                                  {name}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                      <div className="flex-1 w-full min-w-[260px] rounded-2xl border border-border bg-muted/30 p-4 sm:p-5 space-y-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-card border border-border flex items-center justify-center">
                            <DollarSign className="w-4 h-4 text-emerald-500" />
                          </div>
                          <h4 className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Send payment link</h4>
                        </div>
                        <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Share payment or invoice URL with the partner.</p>
                        <Input placeholder="https://..." value={paymentLink} onChange={(e) => setPaymentLink(e.target.value)} className="rounded-xl border-border bg-card text-xs font-medium h-10 w-full min-w-0" />
                        <Button className="w-full bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl gap-2 h-10 font-semibold text-xs" onClick={handleSendPaymentLink}>
                          <Link2 className="w-4 h-4 shrink-0" />
                          Send link to partner
                        </Button>
                      </div>
                      <div className="flex-1 w-full min-w-[260px] rounded-2xl border border-border bg-muted/30 p-4 sm:p-5 space-y-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-card border border-border flex items-center justify-center">
                            <Truck className="w-4 h-4 text-emerald-500" />
                          </div>
                          <h4 className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Send logistics link</h4>
                        </div>
                        <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Share tracking or shipment URL with the partner.</p>
                        <Input placeholder="https://..." value={logisticsLink} onChange={(e) => setLogisticsLink(e.target.value)} className="rounded-xl border-border bg-card text-xs font-medium h-10 w-full min-w-0" />
                        <Button className="w-full bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl gap-2 h-10 font-semibold text-xs" onClick={handleSendLogisticsLink}>
                          <Link2 className="w-4 h-4 shrink-0" />
                          Send link to partner
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Card: Documents uploaded */}
                <Card className="border border-border shadow-sm bg-card rounded-2xl overflow-hidden">
                  <CardHeader className="pb-3 border-b border-border px-6 py-5">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center">
                        <FileText className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                      </div>
                      <div>
                        <CardTitle className="text-base font-black text-slate-900 dark:text-white">Documents uploaded</CardTitle>
                        <CardDescription className="text-xs text-slate-500 dark:text-slate-400">Documents submitted for testing. Each file: View, Download, Delete (Admin only), Upload new version.</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="px-6 py-5">
                    {(() => {
                      const docRows: { label: string; value?: string }[] = [
                        { label: "Assay Request PDF", value: activeTesting?.assayRequest ?? (entry.uploadedDocuments ?? []).find((d) => /assay|request/i.test(d)) },
                        { label: "Sample Specification", value: (entry.uploadedDocuments ?? []).find((d) => /sample|spec/i.test(d)) },
                        { label: "Commercial Invoice", value: activeTesting?.invoice ?? (entry.uploadedDocuments ?? []).find((d) => /invoice/i.test(d)) },
                        { label: "Shipping Documents", value: (entry.uploadedDocuments ?? []).find((d) => /shipping|bill|lad/i.test(d)) },
                        { label: "Lab Report", value: activeTesting?.labReportPdf ?? (entry.uploadedDocuments ?? []).find((d) => /lab|report/i.test(d)) },
                        { label: "Final Certificate", value: activeTesting?.certificatePdf ?? (entry.uploadedDocuments ?? []).find((d) => /certificate|cert/i.test(d)) },
                      ].filter((r) => r.value);
                      const anyDocs = docRows.length > 0 || (entry.uploadedDocuments ?? []).length > 0;
                      const allRows = docRows.length > 0 ? docRows : [
                        { label: "Assay Request PDF" }, { label: "Sample Specification" }, { label: "Commercial Invoice" }, { label: "Shipping Documents" }, { label: "Lab Report" }, { label: "Final Certificate" },
                      ];
                      return (
                        <>
                          <input
                            ref={documentUploadRef}
                            type="file"
                            accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                            className="hidden"
                            onChange={handleDocumentNewVersionUpload}
                            aria-hidden
                          />
                          <ul className="space-y-3">
                            {allRows.map((row, i) => (
                              <li key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-4 py-3">
                                <div className="flex items-center gap-2">
                                  <FileText className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{row.label}</span>
                                  {row.value && <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[180px]">{row.value}</span>}
                                </div>
                                <div className="flex items-center gap-1">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 text-xs font-semibold rounded-lg"
                                    onClick={() => handleViewDocument(row.label, row.value)}
                                  >
                                    View
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 text-xs font-semibold rounded-lg"
                                    onClick={() => handleDownloadDocument(row.label, row.value)}
                                  >
                                    Download
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 text-xs font-semibold rounded-lg text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30"
                                    onClick={() => void handleDeleteDocument(entry.id, activeTesting?.id, row.label, row.value)}
                                  >
                                    Delete
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-8 text-xs font-semibold rounded-lg"
                                    onClick={() => {
                                      documentUploadForRowRef.current = {
                                        entryId: entry.id,
                                        testingId: activeTesting?.id,
                                        label: row.label,
                                        currentValue: row.value,
                                      };
                                      documentUploadRef.current?.click();
                                    }}
                                  >
                                    Upload new version
                                  </Button>
                                </div>
                              </li>
                            ))}
                          </ul>
                        </>
                      );
                    })()}
                  </CardContent>
                </Card>

                {/* Card: Edit 3rd Party Details */}
                <Card className="border border-border shadow-sm bg-card rounded-2xl overflow-visible hover-interactive">
                  <CardHeader className="pb-3 border-b border-border px-6 py-5">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center">
                        <FileEdit className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                      </div>
                      <div>
                        <CardTitle className="text-base font-black text-slate-900 dark:text-white">Edit 3rd Party Details</CardTitle>
                        <CardDescription className="text-xs text-slate-500 dark:text-slate-400">Change fields and click Save, or Cancel to clear.</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                        <CardContent className="p-6 space-y-6">
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                              <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Order / Shipment ID</Label>
                              <Input placeholder="e.g. O-1234" value={thirdPartyForm.orderId} onChange={(e) => { setThirdPartyForm((f) => ({ ...f, orderId: e.target.value })); setThirdPartyLogisticsErrors((p) => ({ ...p, orderId: "" })); }} className="rounded-xl border-border bg-card h-10" />
                              {thirdPartyLogisticsErrors.orderId && <p className="text-xs text-red-600">{thirdPartyLogisticsErrors.orderId}</p>}
                            </div>
                          </div>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                              <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">3rd party company name</Label>
                              <Input placeholder="e.g. SGS Ghana" value={thirdPartyForm.companyName} onChange={(e) => setThirdPartyForm((f) => ({ ...f, companyName: e.target.value }))} className="rounded-xl border-border bg-card h-10" />
                            </div>
                            <div className="space-y-2">
                              <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Tracking number</Label>
                              <Input placeholder="e.g. DHL1234567890" value={thirdPartyForm.trackingNumber} onChange={(e) => { setThirdPartyForm((f) => ({ ...f, trackingNumber: e.target.value })); setThirdPartyLogisticsErrors((p) => ({ ...p, trackingNumber: "" })); }} className="rounded-xl border-border bg-card h-10" />
                              {thirdPartyLogisticsErrors.trackingNumber && <p className="text-xs text-red-600">{thirdPartyLogisticsErrors.trackingNumber}</p>}
                            </div>
                          </div>
                          <div className="space-y-2">
                            <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Tracking URL</Label>
                            <Input placeholder="https://track.carrier.com/..." value={thirdPartyForm.trackingUrl} onChange={(e) => { setThirdPartyForm((f) => ({ ...f, trackingUrl: e.target.value })); setThirdPartyLogisticsErrors((p) => ({ ...p, trackingUrl: "" })); }} className="rounded-xl border-border bg-card h-10" />
                            {thirdPartyLogisticsErrors.trackingUrl && <p className="text-xs text-red-600">{thirdPartyLogisticsErrors.trackingUrl}</p>}
                          </div>
                          <div className="space-y-2">
                            <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Company details</Label>
                            <Input placeholder="Address, registration, lab name, etc." value={thirdPartyForm.companyDetails} onChange={(e) => setThirdPartyForm((f) => ({ ...f, companyDetails: e.target.value }))} className="rounded-xl border-border bg-card h-10" />
                          </div>
                          <div className="space-y-2">
                            <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Uploaded documents (from user)</Label>
                            <Input placeholder="Comma-separated e.g. assay_request.pdf, invoice.pdf" value={thirdPartyForm.uploadedDocuments} onChange={(e) => setThirdPartyForm((f) => ({ ...f, uploadedDocuments: e.target.value }))} className="rounded-xl border-border bg-card h-10" />
                          </div>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                              <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Contact phone</Label>
                              <Input placeholder="+1 234 567 8900" value={thirdPartyForm.contactPhone} onChange={(e) => setThirdPartyForm((f) => ({ ...f, contactPhone: e.target.value }))} className="rounded-xl border-border bg-card h-10" />
                            </div>
                            <div className="space-y-2">
                              <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Contact email</Label>
                              <Input type="email" placeholder="support@company.com" value={thirdPartyForm.contactEmail} onChange={(e) => setThirdPartyForm((f) => ({ ...f, contactEmail: e.target.value }))} className="rounded-xl border-border bg-card h-10" />
                            </div>
                          </div>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                              <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</Label>
                              <Select value={thirdPartyForm.status} onValueChange={(v) => setThirdPartyForm((f) => ({ ...f, status: v as PartnerThirdPartyStatus }))}>
                                <SelectTrigger className="rounded-xl border-border bg-card h-10"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="Pending">Pending</SelectItem>
                                  <SelectItem value="In transit">In transit</SelectItem>
                                  <SelectItem value="Delivered">Delivered</SelectItem>
                                  <SelectItem value="Sample received at lab">Sample received at lab</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="space-y-2">
                              <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Expected delivery date</Label>
                              <Input placeholder="e.g. Feb 05, 2026" value={thirdPartyForm.expectedDeliveryDate} onChange={(e) => setThirdPartyForm((f) => ({ ...f, expectedDeliveryDate: e.target.value }))} className="rounded-xl border-border bg-card h-10" />
                            </div>
                            <div className="space-y-2">
                              <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Delivered time</Label>
                              <Input placeholder="e.g. Feb 10, 2026 14:30" value={thirdPartyForm.deliveredAt} onChange={(e) => setThirdPartyForm((f) => ({ ...f, deliveredAt: e.target.value }))} className="rounded-xl border-border bg-card h-10" />
                            </div>
                            <div className="space-y-2">
                              <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Testing partner</Label>
                              <Select value={thirdPartyForm.testingPartner} onValueChange={(v) => setThirdPartyForm((f) => ({ ...f, testingPartner: v }))}>
                                <SelectTrigger className="rounded-xl border-border bg-card h-10"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="SGS">SGS</SelectItem>
                                  <SelectItem value="Other">Other</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                          <div className="grid gap-4 sm:grid-cols-2 pt-2 border-t border-border">
                            <div className="space-y-2">
                              <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                                <DollarSign className="w-3.5 h-3.5 text-emerald-500" /> Paid amount
                              </Label>
                              <Input placeholder="e.g. 150.00" value={thirdPartyForm.shippingAmount} onChange={(e) => setThirdPartyForm((f) => ({ ...f, shippingAmount: e.target.value }))} className="rounded-xl border-border bg-card h-10" />
                            </div>
                            <div className="space-y-2">
                              <Label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Currency</Label>
                              <Select value={thirdPartyForm.shippingCurrency} onValueChange={(v) => setThirdPartyForm((f) => ({ ...f, shippingCurrency: v }))}>
                                <SelectTrigger className="rounded-xl border-border bg-card h-10"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="USD">USD</SelectItem>
                                  <SelectItem value="EUR">EUR</SelectItem>
                                  <SelectItem value="GBP">GBP</SelectItem>
                                  <SelectItem value="GHS">GHS</SelectItem>
                                  <SelectItem value="CHF">CHF</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                          <div className="sticky bottom-0 z-20 w-full px-6 py-4 border-t border-border bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm shadow-[0_-8px_24px_-8px_rgba(15,23,42,0.12)] dark:shadow-[0_-8px_24px_-8px_rgba(0,0,0,0.4)]">
                            <div className="flex flex-wrap gap-3">
                              <Button className="rounded-xl h-11 px-6 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold border border-emerald-700 shadow-sm" onClick={() => saveThirdPartyDetails()}>
                                {editingThirdPartyId ? "Save changes" : "Save 3rd Party Details"}
                              </Button>
                              {editingThirdPartyId && (
                                <Button variant="outline" className="rounded-xl h-10 font-semibold px-5 border-border" onClick={() => cancelEditThirdParty()}>
                                  Cancel
                                </Button>
                              )}
                            </div>
                          </div>
                        </CardContent>
                </Card>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Active Testing Order — inline detail (side nav visible), not full-screen */}
      {selectedTestingOrderForDetail && (() => {
        const order = selectedTestingOrderForDetail;
        const transaction = state.transactions.find((t) => t.orderId === order.orderId);
        const buyOrSellOrder = [...(state.buyOrders ?? []), ...(state.sellOrders ?? [])].find(
          (o) => String(o.id) === String(order.orderId) || String((o as { orderId?: string }).orderId ?? "") === String(order.orderId),
        );
        const savedApiTest =
          apiActiveTests.find((t) => t.id === order.id) ??
          apiActiveTests.find((t) => String(t.orderId) === String(order.orderId));
        const savedExt = savedApiTest as ApiTestingOrder & Record<string, unknown>;
        const tpEntry = partnerThirdPartyDetails.find((e) => String(e.orderId) === String(order.orderId));
        const td = state.testingDetails ?? {};
        const testingDetailRecord: TestingDetailRecord | null =
          td[order.orderId] ??
          td[String((buyOrSellOrder as { id?: string })?.id ?? "")] ??
          (savedApiTest ? testingApiDocToRecord(savedApiTest as unknown as Record<string, unknown>) : null);
        const labFromApi = savedApiTest
          ? String(savedApiTest.company ?? "") === "Other"
            ? String(savedApiTest.customLabName ?? savedApiTest.labName ?? "").trim()
            : String(savedApiTest.company ?? savedApiTest.labName ?? "").trim()
          : "";
        const labDisplayName = labFromApi || tpEntry?.companyName?.trim() || order.labName || "—";
        const contactPerson =
          String(savedApiTest?.agent ?? testingDetailRecord?.internal.agent ?? "").trim() ||
          order.contactPerson ||
          "—";
        const labPhone =
          String(savedExt.labPhone ?? savedExt.contactPhone ?? tpEntry?.contactPhone ?? "").trim() || order.labPhone || "—";
        const labEmail =
          String(savedExt.labEmail ?? savedExt.contactEmail ?? tpEntry?.contactEmail ?? "").trim() || order.labEmail || "—";
        const labAddress =
          String(
            savedApiTest?.customerLocation ??
              testingDetailRecord?.customer.location ??
              tpEntry?.companyDetails ??
              "",
          ).trim() ||
          order.labAddress ||
          "—";
        const sampleReceivedRaw =
          savedExt.sampleReceivedDate ??
          savedExt.sampleReceivedAt ??
          tpEntry?.deliveredAt ??
          savedApiTest?.submittedAt ??
          order.sampleReceivedDate;
        const testingStartRaw =
          savedExt.testingStartDate ??
          savedExt.testingStartedAt ??
          savedApiTest?.visitDate ??
          savedApiTest?.verifiedAt ??
          order.testingStartDate;
        const pipelineTestingStatus: ActiveTestingOrder["testingStatus"] = savedApiTest
          ? (() => {
              const st = String(savedApiTest.status ?? "").toLowerCase();
              if (st === "completed") return "Completed";
              if (st === "in_progress" || st === "in progress") return "In Progress";
              return "Pending";
            })()
          : order.testingStatus;
        const resultStatusStr =
          String(testingDetailRecord?.testResultStatus ?? savedExt.testResultStatus ?? "").trim() || "";
        const detailTestingStatus: string =
          resultStatusStr || pipelineTestingStatus || "—";
        const detailCertificationStatus: string = (() => {
          if (!resultStatusStr) return order.certificationStatus || "—";
          if (resultStatusStr === "Pass" || resultStatusStr === "Conditional pass") return "Issued";
          if (resultStatusStr === "Fail") return "Rejected";
          if (resultStatusStr === "Awaiting results") return "Not Issued";
          return order.certificationStatus || "—";
        })();
        const testingFeeRaw =
          savedExt.testingAmount ??
          savedApiTest?.testCost ??
          testingDetailRecord?.internal.testCost ??
          testingDetailRecord?.internal.testingCost ??
          order.testingFee;
        const testingFeeDisplay =
          testingFeeRaw !== undefined && testingFeeRaw !== null && String(testingFeeRaw).trim() !== ""
            ? String(testingFeeRaw)
            : "—";
        const paymentStatusDisplay =
          String(
            savedApiTest?.payStatus ?? testingDetailRecord?.internal.payStatus ?? order.paymentStatus ?? "",
          ).trim() || "—";
        const currencyDisplay =
          String(savedExt.currency ?? tpEntry?.shippingCurrency ?? order.currency ?? "USD").trim() || "USD";
        const sellerDisplay =
          String((buyOrSellOrder as { seller?: { name?: string } })?.seller?.name ?? "").trim() ||
          String((buyOrSellOrder as { sellerName?: string })?.sellerName ?? "").trim() ||
          order.buyerSellerName ||
          "—";
        const labRegDisplay =
          String(savedExt.labRegistrationNumber ?? order.labRegistrationNumber ?? "").trim() || "—";
        const labReportDisplayName =
          String(
            order.labReportPdf ??
              savedApiTest?.reportFileName ??
              String(savedExt.labReportPdf ?? ""),
          ).trim() || "";
        const atoTestId = savedApiTest?.id ?? order.id;
        const atoOrderCompleted = String(savedApiTest?.status ?? "").toLowerCase() === "completed";
        const savedResultSentVia = (savedExt as { resultSentVia?: string[] }).resultSentVia;
        const atoHadNotif =
          (savedApiTest?.sentVia?.length ?? 0) > 0 ||
          (Array.isArray(savedResultSentVia) ? savedResultSentVia.length > 0 : false) ||
          (testingDetailRecord?.resultSentVia?.length ?? 0) > 0;
        const mapDetailToTestingDropdown = (): "Pending" | "In Progress" | "Pass" | "Fail" => {
          const d = String(detailTestingStatus || "").trim();
          if (d === "Pass" || d === "Fail" || d === "In Progress" || d === "Pending") return d;
          if (d === "Completed") return "Pass";
          if (d === "Failed") return "Fail";
          if (pipelineTestingStatus === "Completed") return "Pass";
          if (pipelineTestingStatus === "Failed") return "Fail";
          if (pipelineTestingStatus === "In Progress") return "In Progress";
          return "Pending";
        };
        const mapDetailToCertDropdown = (): "Pending" | "Issued" | "Rejected" => {
          const d = String(detailCertificationStatus || "").trim();
          if (d === "Issued" || d === "Rejected") return d;
          if (d === "Not Issued" || d === "—" || !d) return "Pending";
          if (order.certificationStatus === "Issued" || order.certificationStatus === "Rejected") {
            return order.certificationStatus === "Issued" ? "Issued" : "Rejected";
          }
          return "Pending";
        };
        const mapPayForFinanceDraft = (): string => {
          const raw = String(
            savedApiTest?.payStatus ?? testingDetailRecord?.internal.payStatus ?? order.paymentStatus ?? "",
          ).trim();
          if (!raw || raw === "—") return "Pending";
          const lower = raw.toLowerCase();
          if (lower === "unpaid" || lower === "pending") return "Pending";
          if (lower === "paid") return "Paid";
          if (lower === "partial") return "Partial";
          if (lower === "overdue") return "Overdue";
          return "Pending";
        };
        const atoDocRows: { key: AtoDocKey; label: string }[] = [
          { key: "assay", label: "Assay request" },
          { key: "invoice", label: "Invoice" },
          { key: "lab", label: "Lab report" },
          { key: "cert", label: "Certificate" },
          { key: "compliance", label: "Compliance documents" },
        ];
        return (
          <div className="partner-testing-detail partner-module-text flex flex-col w-full rounded-2xl border border-border overflow-hidden bg-card">
            <header className="border-b border-border px-6 py-4 shrink-0 bg-card flex flex-col gap-2 relative">
              <Button variant="ghost" size="icon" className="absolute top-4 right-4 rounded-full h-9 w-9 text-muted-foreground hover-interactive" onClick={() => setSelectedTestingOrderForDetail(null)} aria-label="Close">
                <X className="w-5 h-5" />
              </Button>
              <button
                type="button"
                onClick={() => setSelectedTestingOrderForDetail(null)}
                className="partner-fetch-btn partner-fetch-btn-sm absolute top-4 left-6"
              >
                ← Back to Active Testing Orders
              </button>
              <div className="flex flex-col gap-2 pr-12 pt-10">
                <p className="text-sm text-muted-foreground">Testing & Certification — Order detail</p>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-3 flex-wrap">
                  <span>{order.orderId}</span>
                  <Badge className="text-xs font-semibold border-none bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300">{order.testingPartner}</Badge>
                  <span className="text-base font-bold text-slate-600 dark:text-slate-400">{sellerDisplay}</span>
                  <span className="text-sm font-medium text-slate-500">· {order.mineralType} {order.quantity}</span>
                </h2>
                <p className="text-sm text-muted-foreground">
                  Testing: {detailTestingStatus} · Cert: {detailCertificationStatus} · Payment: {paymentStatusDisplay}
                </p>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto partner-testing-detail-scroll">
              <div className="partner-testing-detail-body">
              <div className="flex items-center justify-end gap-2 mb-4 flex-wrap">
                {onOpenOrderDetail && buyOrSellOrder && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenOrderDetail(order.orderId, buyOrSellOrder.type === "Sell" ? "sell" : "buy");
                      setSelectedTestingOrderForDetail(null);
                    }}
                    className="partner-outline-btn partner-outline-btn-sm"
                  >
                    View order (Buy / Sell)
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTestingOrderForDetail(null);
                    setTpOrderIdInput(order.orderId);
                    setActiveTab("third-party");
                    void tpLoadSellOrder(order.orderId);
                  }}
                  className="partner-outline-btn partner-outline-btn-sm"
                >
                  Go to 3rd Party Details →
                </button>
              </div>

              <div className="partner-section-card mb-4">
                <h3 className="font-semibold text-slate-900 mb-4">Order & 3rd party summary</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div><span className="text-muted-foreground block text-sm font-medium mb-0.5">Order ID</span>{order.orderId}</div>
                  <div><span className="text-muted-foreground block text-sm font-medium mb-0.5">Buyer / Seller</span>{sellerDisplay}</div>
                  <div><span className="text-muted-foreground block text-sm font-medium mb-0.5">Mineral</span>{order.mineralType} {order.quantity}</div>
                  <div><span className="text-muted-foreground block text-sm font-medium mb-0.5">Testing partner</span>{order.testingPartner}</div>
                  <div><span className="text-muted-foreground block text-sm font-medium mb-0.5">Lab name</span>{labDisplayName}</div>
                  <div><span className="text-muted-foreground block text-sm font-medium mb-0.5">Shipment status</span>{order.shipmentStatus || "—"}</div>
                </div>
              </div>

              <div className="partner-section-card mb-4">
                <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">Company / Lab details</h3>
                  <div className="flex flex-wrap gap-2">
                    {!atoEditCompany ? (
                      <button
                        type="button"
                        disabled={atoSaveBusy || !atoTestId}
                        onClick={() => {
                          setAtoCompanyDraft({
                            labName: labDisplayName === "—" ? "" : labDisplayName,
                            registration: labRegDisplay === "—" ? "" : labRegDisplay,
                            contact: contactPerson === "—" ? "" : contactPerson,
                            phone: labPhone === "—" ? "" : labPhone,
                            email: labEmail === "—" ? "" : labEmail,
                            address: labAddress === "—" ? "" : labAddress,
                          });
                          setAtoEditCompany(true);
                        }}
                        className="partner-outline-btn partner-outline-btn-sm"
                      >
                        Edit
                      </button>
                    ) : (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          className="h-8"
                          disabled={atoSaveBusy}
                          onClick={() =>
                            void runAtoSaveCompany({
                              testId: atoTestId,
                              orderRowId: order.orderId,
                              draft: atoCompanyDraft!,
                              hadNotif: atoHadNotif,
                            })
                          }
                        >
                          Save
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8"
                          disabled={atoSaveBusy}
                          onClick={() => {
                            setAtoEditCompany(false);
                            setAtoCompanyDraft(null);
                          }}
                        >
                          Cancel
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                {atoEditCompany && atoOrderCompleted ? (
                  <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
                    Editing completed testing record
                  </div>
                ) : null}
                {atoEditCompany && atoCompanyDraft ? (
                  <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                    <div className="space-y-1">
                      <span className="block text-xs font-medium text-slate-500">Lab name</span>
                      <Input
                        value={atoCompanyDraft.labName}
                        onChange={(e) => setAtoCompanyDraft((d) => (d ? { ...d, labName: e.target.value } : d))}
                        className="h-9 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-xs font-medium text-slate-500">Registration</span>
                      <Input
                        value={atoCompanyDraft.registration}
                        onChange={(e) => setAtoCompanyDraft((d) => (d ? { ...d, registration: e.target.value } : d))}
                        className="h-9 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-xs font-medium text-slate-500">Contact person</span>
                      <Input
                        value={atoCompanyDraft.contact}
                        onChange={(e) => setAtoCompanyDraft((d) => (d ? { ...d, contact: e.target.value } : d))}
                        className="h-9 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-xs font-medium text-slate-500">Phone</span>
                      <Input
                        value={atoCompanyDraft.phone}
                        onChange={(e) => setAtoCompanyDraft((d) => (d ? { ...d, phone: e.target.value } : d))}
                        className="h-9 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-xs font-medium text-slate-500">Email</span>
                      <Input
                        value={atoCompanyDraft.email}
                        onChange={(e) => setAtoCompanyDraft((d) => (d ? { ...d, email: e.target.value } : d))}
                        className="h-9 text-sm"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <span className="block text-xs font-medium text-slate-500">Address</span>
                      <Input
                        value={atoCompanyDraft.address}
                        onChange={(e) => setAtoCompanyDraft((d) => (d ? { ...d, address: e.target.value } : d))}
                        className="h-9 text-sm"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <span className="block text-xs font-medium text-slate-500">Lab name</span>
                      {labDisplayName}
                    </div>
                    <div>
                      <span className="block text-xs font-medium text-slate-500">Registration</span>
                      {labRegDisplay}
                    </div>
                    <div>
                      <span className="block text-xs font-medium text-slate-500">Contact person</span>
                      {contactPerson}
                    </div>
                    <div>
                      <span className="block text-xs font-medium text-slate-500">Phone</span>
                      {labPhone}
                    </div>
                    <div>
                      <span className="block text-xs font-medium text-slate-500">Email</span>
                      {labEmail}
                    </div>
                    <div>
                      <span className="block text-xs font-medium text-slate-500">Address</span>
                      {labAddress}
                    </div>
                  </div>
                )}
                {atoWarnResendCompany ? (
                  <p className="mt-3 text-sm text-amber-800 dark:text-amber-200">
                    Details changed — consider resending notification
                  </p>
                ) : null}
                {atoLastCompany ? (
                  <p className="mt-3 text-xs text-slate-500">
                    Last edited by {atoLastCompany.by} at {formatActiveTestingDetailTimestamp(atoLastCompany.at)}
                  </p>
                ) : null}
              </div>

              <div className="partner-section-card mb-4">
                <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">Delivery & testing</h3>
                  <div className="flex flex-wrap gap-2">
                    {!atoEditDelivery ? (
                      <>
                        <button
                          type="button"
                          disabled={atoSaveBusy || !atoTestId}
                          onClick={() => {
                            setAtoDeliveryDraft({
                              sampleReceived: isoToDatetimeLocalValue(
                                sampleReceivedRaw as string | number | Date | undefined | null,
                              ),
                              testingStart: isoToDatetimeLocalValue(
                                testingStartRaw as string | number | Date | undefined | null,
                              ),
                              testingStatus: mapDetailToTestingDropdown(),
                              certificationStatus: mapDetailToCertDropdown(),
                            });
                            setAtoEditDelivery(true);
                          }}
                          className="partner-outline-btn partner-outline-btn-sm"
                        >
                          Edit
                        </button>
                        {import.meta.env.DEV && (
                          <button
                            type="button"
                            disabled={!atoTestId}
                            onClick={() => {
                              setAtoDeliveryDraft({
                                sampleReceived: "2026-05-14T09:00",
                                testingStart: "2026-05-14T10:00",
                                testingStatus: "Pass",
                                certificationStatus: "Issued",
                              });
                              setAtoEditDelivery(true);
                              toast.success("Delivery details filled");
                            }}
                            className="partner-dev-btn mb-2"
                            style={{ opacity: !atoTestId ? 0.5 : 1, cursor: !atoTestId ? "not-allowed" : "pointer" }}
                          >
                            Fill Delivery Details
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          className="h-8"
                          disabled={atoSaveBusy}
                          onClick={() =>
                            void runAtoSaveDelivery({
                              testId: atoTestId,
                              orderRowId: order.orderId,
                              draft: atoDeliveryDraft!,
                              hadNotif: atoHadNotif,
                            })
                          }
                        >
                          Save
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8"
                          disabled={atoSaveBusy}
                          onClick={() => {
                            setAtoEditDelivery(false);
                            setAtoDeliveryDraft(null);
                          }}
                        >
                          Cancel
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                {atoEditDelivery && atoOrderCompleted ? (
                  <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
                    Editing completed testing record
                  </div>
                ) : null}
                {atoEditDelivery && atoDeliveryDraft ? (
                  <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                    <div className="space-y-1">
                      <span className="block text-xs font-medium text-slate-500">Sample received date</span>
                      <Input
                        type="datetime-local"
                        value={atoDeliveryDraft.sampleReceived}
                        onChange={(e) =>
                          setAtoDeliveryDraft((d) => (d ? { ...d, sampleReceived: e.target.value } : d))
                        }
                        className="h-9 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-xs font-medium text-slate-500">Testing start date</span>
                      <Input
                        type="datetime-local"
                        value={atoDeliveryDraft.testingStart}
                        onChange={(e) =>
                          setAtoDeliveryDraft((d) => (d ? { ...d, testingStart: e.target.value } : d))
                        }
                        className="h-9 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-xs font-medium text-slate-500">Testing status</span>
                      <Select
                        value={atoDeliveryDraft.testingStatus}
                        onValueChange={(v) =>
                          setAtoDeliveryDraft((d) => (d ? { ...d, testingStatus: v } : d))
                        }
                      >
                        <SelectTrigger className="h-9 text-sm">
                          <SelectValue placeholder="Status" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Pending">Pending</SelectItem>
                          <SelectItem value="In Progress">In Progress</SelectItem>
                          <SelectItem value="Pass">Pass</SelectItem>
                          <SelectItem value="Fail">Fail</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <span className="block text-xs font-medium text-slate-500">Certification status</span>
                      <Select
                        value={atoDeliveryDraft.certificationStatus}
                        onValueChange={(v) =>
                          setAtoDeliveryDraft((d) => (d ? { ...d, certificationStatus: v } : d))
                        }
                      >
                        <SelectTrigger className="h-9 text-sm">
                          <SelectValue placeholder="Certification" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Pending">Pending</SelectItem>
                          <SelectItem value="Issued">Issued</SelectItem>
                          <SelectItem value="Rejected">Rejected</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <span className="block text-xs font-medium text-slate-500">Sample received date</span>
                      {formatActiveTestingDetailTimestamp(sampleReceivedRaw)}
                    </div>
                    <div>
                      <span className="block text-xs font-medium text-slate-500">Testing start date</span>
                      {formatActiveTestingDetailTimestamp(testingStartRaw)}
                    </div>
                    <div>
                      <span className="block text-xs font-medium text-slate-500">Testing status</span>
                      {detailTestingStatus || "—"}
                    </div>
                    <div>
                      <span className="block text-xs font-medium text-slate-500">Certification status</span>
                      {detailCertificationStatus || "—"}
                    </div>
                  </div>
                )}
                {atoWarnResendDelivery ? (
                  <p className="mt-3 text-sm text-amber-800 dark:text-amber-200">
                    Details changed — consider resending notification
                  </p>
                ) : null}
                {atoLastDelivery ? (
                  <p className="mt-3 text-xs text-slate-500">
                    Last edited by {atoLastDelivery.by} at {formatActiveTestingDetailTimestamp(atoLastDelivery.at)}
                  </p>
                ) : null}
              </div>

              <div className="partner-section-card mb-4">
                <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">Uploaded documents</h3>
                  <div className="flex flex-wrap gap-2">
                    {!atoEditDocs ? (
                      <button
                        type="button"
                        disabled={atoSaveBusy || !atoTestId}
                        onClick={() => {
                          setAtoDocDraft({
                            assay: String(order.assayRequest ?? "").trim(),
                            invoice: String(order.invoice ?? "").trim(),
                            lab: labReportDisplayName,
                            cert: String(order.certificatePdf ?? "").trim(),
                            compliance: String(order.complianceDocuments ?? "").trim(),
                          });
                          setAtoDocFiles({});
                          setAtoEditDocs(true);
                        }}
                        className="partner-outline-btn partner-outline-btn-sm"
                      >
                        Edit
                      </button>
                    ) : (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          className="h-8"
                          disabled={atoSaveBusy}
                          onClick={() =>
                            void runAtoSaveDocs({
                              testId: atoTestId,
                              orderRowId: order.orderId,
                              draft: atoDocDraft ?? {},
                              files: atoDocFiles,
                              hadNotif: atoHadNotif,
                            })
                          }
                        >
                          Save
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8"
                          disabled={atoSaveBusy}
                          onClick={() => {
                            setAtoEditDocs(false);
                            setAtoDocDraft(null);
                            setAtoDocFiles({});
                          }}
                        >
                          Cancel
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                {atoEditDocs && atoOrderCompleted ? (
                  <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
                    Editing completed testing record
                  </div>
                ) : null}
                <div className="grid gap-3">
                  {atoDocRows.map(({ key, label }) => {
                    const readValue = (() => {
                      if (key === "assay") return order.assayRequest;
                      if (key === "invoice") return order.invoice;
                      if (key === "lab") return labReportDisplayName || order.labReportPdf;
                      if (key === "cert") return order.certificatePdf;
                      return order.complianceDocuments;
                    })();
                    const displayName = String(readValue ?? "").trim();
                    const editingName =
                      key === "lab" && atoDocFiles.lab
                        ? atoDocFiles.lab.name
                        : atoEditDocs && atoDocDraft
                          ? String(atoDocDraft[key] ?? "").trim()
                          : displayName;
                    return (
                      <div
                        key={label}
                        className="flex flex-wrap items-center justify-between gap-4 border-b border-border py-2 last:border-0"
                      >
                        <span className="text-xs font-bold text-slate-600">{label}</span>
                        {atoEditDocs && atoDocDraft ? (
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <input
                              type="file"
                              className="sr-only"
                              id={`ato-doc-${order.id}-${key}`}
                              accept={key === "lab" ? ".pdf,application/pdf" : undefined}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (!f) return;
                                setAtoDocFiles((prev) => ({ ...prev, [key]: f }));
                                setAtoDocDraft((d) => (d ? { ...d, [key]: f.name } : d));
                                e.target.value = "";
                              }}
                            />
                            <span
                              className={
                                editingName
                                  ? "max-w-[200px] truncate text-xs font-semibold text-slate-800"
                                  : "text-xs italic text-slate-400"
                              }
                              title={editingName || undefined}
                            >
                              {editingName || "Not uploaded"}
                            </span>
                            <Button type="button" variant="outline" size="sm" className="h-7 text-xs" asChild>
                              <label htmlFor={`ato-doc-${order.id}-${key}`} className="cursor-pointer">
                                Upload
                              </label>
                            </Button>
                          </div>
                        ) : displayName ? (
                          <div className="flex items-center gap-2">
                            <FileText className="h-4 w-4 shrink-0 text-emerald-500" />
                            <span
                              className="max-w-[200px] truncate text-xs font-semibold text-slate-800"
                              title={displayName}
                            >
                              {displayName}
                            </span>
                            {key === "lab" ? (
                              <button
                                type="button"
                                onClick={() => toast.info("Download", { description: displayName })}
                                className="partner-outline-btn partner-outline-btn-xs"
                              >
                                Download
                              </button>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 shrink-0 text-xs font-bold text-emerald-600"
                                onClick={() => toast.info("Download", { description: displayName })}
                              >
                                Download
                              </Button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs italic text-slate-400">Not uploaded</span>
                        )}
                      </div>
                    );
                  })}
                </div>
                {atoWarnResendDocs ? (
                  <p className="mt-3 text-sm text-amber-800 dark:text-amber-200">
                    Details changed — consider resending notification
                  </p>
                ) : null}
                {atoLastDocs ? (
                  <p className="mt-3 text-xs text-slate-500">
                    Last edited by {atoLastDocs.by} at {formatActiveTestingDetailTimestamp(atoLastDocs.at)}
                  </p>
                ) : null}
              </div>

              <div className="partner-section-card mb-4">
                <h3 className="font-semibold text-slate-900 mb-4">Transaction details</h3>
                {transaction ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div><span className="text-muted-foreground block text-sm font-medium mb-0.5">Transaction ID</span>{transaction.id}</div>
                    <div><span className="text-muted-foreground block text-sm font-medium mb-0.5">Type</span>{transaction.orderType}</div>
                    <div><span className="text-muted-foreground block text-sm font-medium mb-0.5">Mineral</span>{transaction.mineral}</div>
                    <div><span className="text-muted-foreground block text-sm font-medium mb-0.5">Status</span>{transaction.status}</div>
                    <div><span className="text-muted-foreground block text-sm font-medium mb-0.5">Date</span>{formatActiveTestingDetailTimestamp(transaction.createdAt ?? transaction.date)}</div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No transaction found for this order.</p>
                )}
                {onNavigateToTransactions ? (
                  <button
                    type="button"
                    className="partner-link-text mt-3"
                    onClick={() => onNavigateToTransactions?.()}
                  >
                    View in Orders & Settlements →
                  </button>
                ) : null}
              </div>

              <div className="partner-section-card mb-4">
                <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">Financial info</h3>
                  <div className="flex flex-wrap gap-2">
                    {!atoEditFinance ? (
                      <button
                        type="button"
                        disabled={atoSaveBusy || !atoTestId}
                        onClick={() => {
                          const feeInit =
                            testingFeeRaw !== undefined &&
                            testingFeeRaw !== null &&
                            String(testingFeeRaw).trim() !== ""
                              ? String(testingFeeRaw)
                              : order.testingFee && String(order.testingFee).trim() !== ""
                                ? String(order.testingFee)
                                : "";
                          setAtoFinanceDraft({
                            fee: feeInit,
                            payStatus: mapPayForFinanceDraft(),
                            currency: currencyDisplay === "—" ? "" : currencyDisplay,
                          });
                          setAtoEditFinance(true);
                        }}
                        className="partner-outline-btn partner-outline-btn-sm"
                      >
                        Edit
                      </button>
                    ) : (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          className="h-8"
                          disabled={atoSaveBusy}
                          onClick={() =>
                            void runAtoSaveFinance({
                              testId: atoTestId,
                              orderRowId: order.orderId,
                              draft: atoFinanceDraft!,
                              hadNotif: atoHadNotif,
                            })
                          }
                        >
                          Save
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8"
                          disabled={atoSaveBusy}
                          onClick={() => {
                            setAtoEditFinance(false);
                            setAtoFinanceDraft(null);
                          }}
                        >
                          Cancel
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                {atoEditFinance && atoOrderCompleted ? (
                  <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
                    Editing completed testing record
                  </div>
                ) : null}
                {atoEditFinance && atoFinanceDraft ? (
                  <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                    <div className="space-y-1">
                      <span className="block text-xs font-medium text-slate-500">Testing fee</span>
                      <Input
                        type="number"
                        inputMode="decimal"
                        value={atoFinanceDraft.fee}
                        onChange={(e) =>
                          setAtoFinanceDraft((d) => (d ? { ...d, fee: e.target.value } : d))
                        }
                        className="h-9 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-xs font-medium text-slate-500">Payment status</span>
                      <Select
                        value={atoFinanceDraft.payStatus}
                        onValueChange={(v) =>
                          setAtoFinanceDraft((d) => (d ? { ...d, payStatus: v } : d))
                        }
                      >
                        <SelectTrigger className="h-9 text-sm">
                          <SelectValue placeholder="Payment status" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Pending">Pending</SelectItem>
                          <SelectItem value="Paid">Paid</SelectItem>
                          <SelectItem value="Partial">Partial</SelectItem>
                          <SelectItem value="Overdue">Overdue</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <span className="block text-xs font-medium text-slate-500">Currency</span>
                      <Input
                        value={atoFinanceDraft.currency}
                        onChange={(e) =>
                          setAtoFinanceDraft((d) => (d ? { ...d, currency: e.target.value } : d))
                        }
                        className="h-9 text-sm"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <span className="block text-xs font-medium text-slate-500">Testing fee</span>
                      {testingFeeDisplay}
                    </div>
                    <div>
                      <span className="block text-xs font-medium text-slate-500">Payment status</span>
                      {paymentStatusDisplay}
                    </div>
                    <div>
                      <span className="block text-xs font-medium text-slate-500">Currency</span>
                      {currencyDisplay}
                    </div>
                  </div>
                )}
                {atoWarnResendFinance ? (
                  <p className="mt-3 text-sm text-amber-800 dark:text-amber-200">
                    Details changed — consider resending notification
                  </p>
                ) : null}
                {atoLastFinance ? (
                  <p className="mt-3 text-xs text-slate-500">
                    Last edited by {atoLastFinance.by} at {formatActiveTestingDetailTimestamp(atoLastFinance.at)}
                  </p>
                ) : null}
                {onNavigateToCompliance ? (
                  <button
                    type="button"
                    className="partner-link-text mt-3"
                    onClick={() => onNavigateToCompliance?.()}
                  >
                    View in Financial & Reporting →
                  </button>
                ) : null}
              </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Detail Modal Placeholder */}
      <Dialog open={isDetailModalOpen} onOpenChange={setIsDetailModalOpen}>
        <DialogContent className="sm:max-w-md rounded-xl p-0 overflow-hidden border-none shadow-sm">
          <div className="bg-emerald-600 p-8 text-white relative">
            <div className="relative z-10">
              <p className="text-[10px] font-black uppercase tracking-widest text-emerald-100 mb-2">Detailed View</p>
              <h2 className="text-3xl font-black">Request {selectedRequest?.id}</h2>
              <div className="flex items-center gap-3 mt-4">
                <Badge className="bg-white/20 text-white border-none font-black">{selectedRequest?.status}</Badge>
                <Badge className="bg-white/20 text-white border-none font-black">{selectedRequest?.priority} Priority</Badge>
              </div>
            </div>
            <div className="absolute top-0 right-0 p-8 opacity-20">
              <Activity className="w-24 h-24" />
            </div>
          </div>
          <div className="p-8 space-y-6">
            <div className="grid grid-cols-2 gap-8">
              <div className="space-y-1">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Mineral Type</p>
                <p className="text-sm font-bold text-slate-900 dark:text-white">{selectedRequest?.mineral}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Lab Location</p>
                <p className="text-sm font-bold text-slate-900 dark:text-white">{selectedRequest?.location}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Requested</p>
                <p className="text-sm font-bold text-slate-900 dark:text-white">{selectedRequest?.requested}</p>
              </div>
              <div className="space-y-1">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Time Remaining</p>
                <p className={`text-sm font-bold ${selectedRequest?.remaining === 'EXPIRED' ? 'text-red-500' : 'text-emerald-600'}`}>
                  {selectedRequest?.remaining}
                </p>
              </div>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Completion Progress</p>
                <p className="text-xs font-black text-slate-900">{selectedRequest?.progress}%</p>
              </div>
              <Progress value={selectedRequest?.progress} className="h-2 bg-emerald-500" />
            </div>
          </div>
          <DialogFooter className="p-8 pt-0 flex gap-3">
            <Button variant="outline" className="flex-1 rounded-xl h-12 font-bold" onClick={() => setIsDetailModalOpen(false)}>Close View</Button>
            <Button className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl h-12" onClick={() => {
              toast.success("Full verification log exported to PDF.");
              setIsDetailModalOpen(false);
            }}>Export Full Log</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Testing Order Details (Active Testing Orders — View Details) */}
      <Sheet open={testingOrderDetailOpen} onOpenChange={setTestingOrderDetailOpen}>
        <SheetContent className="w-full sm:max-w-xl overflow-y-auto border-border bg-card">
          <SheetHeader className="border-b border-border pb-4">
            <SheetTitle className="text-2xl font-bold text-slate-900 dark:text-white">Testing order details</SheetTitle>
            <SheetDescription className="text-sm text-muted-foreground">
              Order {selectedTestingOrder?.orderId} — {selectedTestingOrder?.mineralType} · {selectedTestingOrder?.buyerSellerName}
            </SheetDescription>
          </SheetHeader>
          {selectedTestingOrder && (
            <div className="py-6 space-y-8">
              {/* A. Company Details */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <FlaskConical className="w-4 h-4 text-emerald-500" />
                  Company details
                </h3>
                <div className="grid gap-4 rounded-2xl border border-border p-5 bg-muted/30">
                  <div className="grid gap-1">
                    <Label className="text-sm font-medium text-muted-foreground">3rd party lab name</Label>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{selectedTestingOrder.labName || "—"}</p>
                  </div>
                  <div className="grid gap-1">
                    <Label className="text-sm font-medium text-muted-foreground">Lab registration number</Label>
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{selectedTestingOrder.labRegistrationNumber || "—"}</p>
                  </div>
                  <div className="grid gap-1">
                    <Label className="text-sm font-medium text-muted-foreground">Contact person</Label>
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{selectedTestingOrder.contactPerson || "—"}</p>
                  </div>
                  <div className="flex flex-wrap gap-6">
                    <div className="flex items-center gap-2">
                      <Phone className="w-4 h-4 text-slate-400" />
                      <span className="text-sm font-medium text-slate-600 dark:text-slate-400">{selectedTestingOrder.labPhone || "—"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-slate-400" />
                      <span className="text-sm font-medium text-slate-600 dark:text-slate-400 truncate max-w-[220px]">{selectedTestingOrder.labEmail || "—"}</span>
                    </div>
                  </div>
                  <div className="grid gap-1">
                    <Label className="text-sm font-medium text-muted-foreground">Lab address</Label>
                    <p className="text-sm font-medium text-slate-600 dark:text-slate-400">{selectedTestingOrder.labAddress || "—"}</p>
                  </div>
                </div>
              </div>

              {/* B. Uploaded Documents */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-emerald-500" />
                  Uploaded documents
                </h3>
                <div className="grid gap-3 rounded-2xl border border-border p-5 bg-muted/30">
                  {[
                    { label: "Assay request", value: selectedTestingOrder.assayRequest },
                    { label: "Invoice", value: selectedTestingOrder.invoice },
                    { label: "Lab report PDF", value: selectedTestingOrder.labReportPdf },
                    { label: "Certificate PDF", value: selectedTestingOrder.certificatePdf },
                    { label: "Compliance documents", value: selectedTestingOrder.complianceDocuments },
                  ].map(({ label, value }) => (
                    <div key={label} className="flex items-center justify-between gap-4 py-2 border-b border-border last:border-0">
                      <span className="text-sm font-medium text-slate-600 dark:text-slate-400">{label}</span>
                      {value ? (
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-emerald-500 shrink-0" />
                          <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate max-w-[200px]" title={value}>{value}</span>
                          <Button variant="ghost" size="sm" className="h-7 text-xs font-bold text-emerald-600 shrink-0" onClick={() => toast.info("Download", { description: value })}>Download</Button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 italic">Not uploaded</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <Button size="sm" className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-2" onClick={() => { toast.info("Upload Report", { description: selectedTestingOrder.orderId }); }}>
                  <Upload className="w-4 h-4" /> Upload report
                </Button>
                <Button size="sm" variant="outline" className="rounded-xl font-semibold gap-2" onClick={() => toast.info("Issue Certificate", { description: selectedTestingOrder.orderId })}>
                  <FileCheck className="w-4 h-4" /> Issue certificate
                </Button>
                <Button size="sm" variant="outline" className="rounded-xl font-semibold gap-2" onClick={() => toast.info("Download Certificate", { description: selectedTestingOrder.orderId })}>
                  <Download className="w-4 h-4" /> Download certificate
                </Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* New Test Request Dialog */}
      <Dialog open={isNewTestRequestOpen} onOpenChange={setIsNewTestRequestOpen}>
        <DialogContent className="sm:max-w-md rounded-xl border-border">
          <DialogHeader>
            <DialogTitle className="text-xl font-black text-slate-900 dark:text-white">New Test Request</DialogTitle>
            <DialogDescription>Create a new lab test request with your chosen 3rd party (SGS or Other). Order ID and mineral are required.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-6 py-4">
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-600 dark:text-slate-400">Testing partner</Label>
              <Select value={newTestForm.partner} onValueChange={(v) => setNewTestForm((f) => ({ ...f, partner: v as TestingPartner }))}>
                <SelectTrigger className="rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="SGS">SGS (3rd party)</SelectItem>
                  <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {newTestForm.partner === "Other" && (
              <div className="space-y-2">
                <Label className="text-xs font-bold text-slate-600 dark:text-slate-400">Other partner name</Label>
                <Input
                  placeholder="e.g. Bureau Veritas, TÜV"
                  value={newTestForm.otherPartnerName}
                  onChange={(e) => setNewTestForm((f) => ({ ...f, otherPartnerName: e.target.value }))}
                  className="rounded-lg"
                />
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs font-bold text-slate-600 dark:text-slate-400">Order ID</Label>
                <Input
                  placeholder="e.g. O-1244"
                  value={newTestForm.orderId}
                  onChange={(e) => setNewTestForm((f) => ({ ...f, orderId: e.target.value }))}
                  className="rounded-lg"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold text-slate-600 dark:text-slate-400">Mineral</Label>
                <Input
                  placeholder="e.g. Gold 50kg"
                  value={newTestForm.mineral}
                  onChange={(e) => setNewTestForm((f) => ({ ...f, mineral: e.target.value }))}
                  className="rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-xs font-bold text-slate-600 dark:text-slate-400">Test Type</Label>
                <Select value={newTestForm.type} onValueChange={(v) => setNewTestForm((f) => ({ ...f, type: v }))}>
                  <SelectTrigger className="rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Purity + Weight">Purity + Weight</SelectItem>
                    <SelectItem value="Full Assay">Full Assay</SelectItem>
                    <SelectItem value="Clarity + Cut">Clarity + Cut</SelectItem>
                    <SelectItem value="Composition">Composition</SelectItem>
                    <SelectItem value="Purity">Purity</SelectItem>
                    <SelectItem value="Concentration">Concentration</SelectItem>
                    <SelectItem value="Standard Assay">Standard Assay</SelectItem>
                    <SelectItem value="Full Analysis">Full Analysis</SelectItem>
                    <SelectItem value="Fast Track Purity">Fast Track Purity</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold text-slate-600 dark:text-slate-400">Priority</Label>
                <Select value={newTestForm.priority} onValueChange={(v: "Low" | "Medium" | "High" | "Critical") => setNewTestForm((f) => ({ ...f, priority: v }))}>
                  <SelectTrigger className="rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Low">Low</SelectItem>
                    <SelectItem value="Medium">Medium</SelectItem>
                    <SelectItem value="High">High</SelectItem>
                    <SelectItem value="Critical">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-600 dark:text-slate-400">Lab Location</Label>
              <Select value={newTestForm.location} onValueChange={(v) => setNewTestForm((f) => ({ ...f, location: v }))}>
                <SelectTrigger className="rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {apiLabs.length > 0
                    ? apiLabs.map((lab) => (
                        <SelectItem key={lab.id} value={lab.name}>{lab.name} — {lab.location}</SelectItem>
                      ))
                    : <>
                        <SelectItem value="Mumbai Lab">Mumbai Lab</SelectItem>
                        <SelectItem value="Lubumbashi Lab">Lubumbashi Lab</SelectItem>
                        <SelectItem value="Antwerp Lab">Antwerp Lab</SelectItem>
                        <SelectItem value="Perth Lab">Perth Lab</SelectItem>
                        <SelectItem value="Santiago Lab">Santiago Lab</SelectItem>
                      </>
                  }
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setIsNewTestRequestOpen(false)}>Cancel</Button>
            <Button className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={handleAddTestRequest}>Create Test Request</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
