import React, { useState, useEffect, useMemo } from "react";
import { 
  Users, 
  UserPlus, 
  CheckCircle2, 
  ShieldCheck, 
  FileCheck, 
  Download, 
  Zap, 
  Phone, 
  Search, 
  Filter, 
  MoreHorizontal, 
  ChevronRight, 
  ArrowUpRight, 
  ArrowDownLeft,
  ArrowLeft,
  ExternalLink,
  MapPin,
  Calendar,
  Shield,
  Clock,
  Mail,
  MoreVertical,
  History,
  Box,
  TrendingUp,
  AlertCircle,
  X,
  Eye,
  Trash2,
  Ban,
  CheckCircle,
  FileText,
  Map as MapIcon,
  CreditCard,
  Building,
  Smartphone,
  Check,
  Upload,
  Globe,
  Navigation,
  FileSearch,
  History as HistoryIcon,
  Activity,
  UserCheck,
  AlertTriangle,
  Truck,
  FlaskConical,
  MessageSquare,
  ShieldAlert,
  Save,
  RefreshCw,
  FileSignature,
  Fingerprint,
  Link,
  Lock,
  LogOut,
  Maximize2,
  Minimize2,
  RotateCw,
  ShieldQuestion,
  Info,
  ChevronDown,
  LockKeyhole,
  FileBarChart,
  HardDrive,
  UserX,
  Scale,
  Dna,
  UserRoundSearch,
  History as AuditIcon,
  StickyNote,
  Plus,
  Warehouse,
  FileDown,
  Settings,
  ShieldIcon,
  Monitor,
  Video
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "../ui/card";
import { Button } from "../ui/button";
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
  DialogHeader, 
  DialogTitle, 
  DialogTrigger,
  DialogFooter
} from "../ui/dialog";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "../ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "../ui/avatar";
import { Progress } from "../ui/progress";
import { Checkbox } from "../ui/checkbox";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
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
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "../ui/breadcrumb";
import { toast } from "sonner@2.0.3";
import { motion, AnimatePresence } from "motion/react";
import { ImageWithFallback } from "../figma/ImageWithFallback";
import { useDashboardStore, getUserDetails, getKycVerificationResult, getVerificationLogForEntity, apiUserToRegistryStatus, type RegistryUserRow, type Order, type Transaction, type Facility, type LinkedPaymentMethod } from "../../store/dashboardStore";
import { useRoleOptional } from "../../contexts/RoleContext";
import type { LoginAttempt, DeviceSession, SecurityNote, ActivityEvent, VideoCallEntry, ArtisanalProfile, ArtisanalDocumentRequest } from "../../types/userDetails";
import { StatusBadge } from "../ui/status-badge";
import { fetchUser, fetchUserAddresses, fetchUserPaymentMethods, fetchUserArtisanalProfile, fetchUserArtisanalEquipmentRequests, fetchUserArtisanalIncidentReports, fetchLoginHistory, fetchKyc, updateUser as apiUpdateUser, updateKyc as apiUpdateKyc, updatePaymentMethod as apiUpdatePaymentMethod, deletePaymentMethod as apiDeletePaymentMethod, createFacility, deleteFacility, deleteUser as apiDeleteUser, sendNotificationToUser, createKycDocumentRequest, updateAccessRequest, mapApiPaymentMethodToLinked, type ApiAddress, type ApiPaymentMethod, type ApiArtisanalProfile, type ApiLoginHistoryEntry, type ApiKycDoc, type ApiUser } from "../../lib/dashboardApi";
import { deliverUserMessage, describeDeliveryResult } from "../../lib/userChannelDelivery";
import { UserEmailLink } from "../common/UserEmailLink";
import { getBuyOrderPriceDisplay } from "../../lib/buyOrderCatalogPrice";
import { hidePriceAmounts } from "../../lib/pricingFlags";

function UserPaymentMethodRow({
  pm,
  onRemove,
}: {
  pm: LinkedPaymentMethod;
  onRemove?: () => void;
}) {
  const isCrypto = String(pm.type || "").toLowerCase() === "crypto";
  return (
    <motion.div
      layout
      className="flex flex-wrap items-start justify-between gap-4 p-4 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30"
    >
      <motion.div layout className="flex items-start gap-4 min-w-0 flex-1">
        <div className="w-12 h-12 rounded-lg bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 flex items-center justify-center shrink-0">
          <CreditCard className="w-6 h-6 text-slate-500" />
        </div>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium text-slate-900 dark:text-white">{pm.label}</p>
            <Badge variant="outline" className="text-[10px] uppercase tracking-wide">
              {isCrypto ? "Crypto" : "Bank"}
            </Badge>
            {pm.verified && (
              <Badge variant="outline" className="text-xs text-emerald-700 border-emerald-200">
                Verified
              </Badge>
            )}
          </div>
          {isCrypto ? (
            <motion.div layout className="text-sm text-muted-foreground space-y-0.5">
              {pm.cryptoLabel && pm.cryptoLabel !== pm.label && (
                <p>
                  <span className="text-slate-500">Label:</span> {pm.cryptoLabel}
                </p>
              )}
              {pm.network && (
                <p>
                  <span className="text-slate-500">Network:</span> {pm.network}
                </p>
              )}
              {pm.cryptoAddress && (
                <p className="break-all font-mono text-xs">
                  <span className="text-slate-500 font-sans">Address:</span> {pm.cryptoAddress}
                </p>
              )}
            </motion.div>
          ) : (
            <motion.div layout className="text-sm text-muted-foreground space-y-0.5">
              {pm.accountName && (
                <p>
                  <span className="text-slate-500">Account holder:</span> {pm.accountName}
                </p>
              )}
              {pm.bankName && (
                <p>
                  <span className="text-slate-500">Bank:</span> {pm.bankName}
                </p>
              )}
              {pm.accountNumber && (
                <p className="font-mono text-xs break-all">
                  <span className="text-slate-500 font-sans">Account:</span> {pm.accountNumber}
                </p>
              )}
              {pm.swiftBic && (
                <p>
                  <span className="text-slate-500">SWIFT / BIC:</span> {pm.swiftBic}
                </p>
              )}
            </motion.div>
          )}
          <p className="text-xs text-muted-foreground">Added in app: {pm.lastUsed}</p>
        </div>
      </motion.div>
      {onRemove && (
        <Button variant="ghost" size="sm" className="text-slate-400 hover:text-red-600 shrink-0" onClick={onRemove}>
          Remove
        </Button>
      )}
    </motion.div>
  );
}

// --- Shared Document State ---
const KYC_DOCUMENTS = [
  { 
    id: "doc_1", 
    name: "Mining License (Front)", 
    label: "Corporate / Mining License", 
    status: "Verified", 
    img: "https://images.unsplash.com/photo-1544256718-3bcf237f3974?w=800&h=600&fit=crop",
    uploadDate: "Jan 28, 2026 • 09:12",
    size: "2.4 MB",
    device: "iPhone 15 Pro"
  },
  { 
    id: "doc_2", 
    name: "Mining License (Back)", 
    label: "Optional Appendix", 
    status: "Verified", 
    img: "https://images.unsplash.com/photo-1534067783941-51c9c23ecefd?w=800&h=600&fit=crop",
    uploadDate: "Jan 28, 2026 • 09:14",
    size: "1.8 MB",
    device: "iPhone 15 Pro"
  },
  { 
    id: "doc_3", 
    name: "Tax ID / Business Reg", 
    label: "Institutional ID", 
    status: "Pending Review", 
    img: "https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=800&h=600&fit=crop",
    uploadDate: "Feb 02, 2026 • 10:45",
    size: "1.1 MB",
    device: "Web Browser"
  },
  { 
    id: "doc_4", 
    name: "Export Permit (Gold)", 
    label: "Trade Certification", 
    status: "Verified", 
    img: "https://images.unsplash.com/photo-1518458028785-8fbcd101ebb9?w=800&h=600&fit=crop",
    uploadDate: "Jan 29, 2026 • 11:20",
    size: "3.5 MB",
    device: "iPhone 15 Pro"
  },
  { 
    id: "doc_5", 
    name: "Utility Bill / Residence", 
    label: "Proof of Address", 
    status: "Verified", 
    img: "https://images.unsplash.com/photo-1586769852836-bc069f19e1b6?w=800&h=600&fit=crop",
    uploadDate: "Jan 30, 2026 • 15:05",
    size: "0.9 MB",
    device: "Android Device"
  }
];

const BIOMETRIC_DATA = {
  name: "Live Identity Verification",
  label: "Biometric Selfie",
  status: "Passed",
  img: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=800&h=600&fit=crop",
  liveness: "Passed",
  matchScore: 98,
  spoofDetection: "Passed",
  metadata: "Front Camera (12MP) • HDR Active"
};

const ADDITIONAL_DOCUMENTS_FROM_APP = [
  { id: "add-1", name: "Export Permit (Gold) - Supplementary", label: "Additional document from app", status: "Pending Review", uploadDate: "Feb 02, 2026 • 10:45" },
];

/** User is artisanal if store hydration already set role (profile + African country check done there). */
const isArtisanalUser = (u: RegistryUserRow) => u.role === "Artisanal Collector";

/** Map API/DB artisanal profile (minerType, region, method, workers, etc.) to dashboard ArtisanalProfile shape */
function mapApiArtisanalToProfile(api: Record<string, unknown> | null): ArtisanalProfile | null {
  if (!api || !api.country) return null;
  const minerType = String(api.minerType ?? "individual");
  const opTypeMap: Record<string, ArtisanalProfile["operationType"]> = { individual: "Independent Miner", group: "Cooperative Group", cooperative: "Cooperative Group", ngo: "Supporting NGO" };
  const miningArea = Array.isArray(api.miningAreaType) ? api.miningAreaType as string[] : [];
  const created = api.createdAt ? new Date(api.createdAt as string).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—";
  return {
    operationType: opTypeMap[minerType] ?? "Independent Miner",
    country: String(api.country),
    stateProvince: api.region ? String(api.region) : undefined,
    district: api.district ? String(api.district) : undefined,
    villageTown: api.village ? String(api.village) : undefined,
    gpsLocation: api.gps ? String(api.gps) : undefined,
    miningAreaType: miningArea.length ? miningArea as ArtisanalProfile["miningAreaType"] : ["River / Alluvial"],
    mineralType: api.mineralType ? String(api.mineralType) : undefined,
    operationQuantity: api.operationQuantity != null && !Number.isNaN(Number(api.operationQuantity)) ? Number(api.operationQuantity) : undefined,
    operationQuantityUnit: api.operationQuantityUnit ? String(api.operationQuantityUnit) as ArtisanalProfile["operationQuantityUnit"] : undefined,
    miningMethod: (api.method || api.miningMethod) ? String(api.method ?? api.miningMethod) as ArtisanalProfile["miningMethod"] : undefined,
    yearsOfExperience: api.yearsExperience != null ? Number(api.yearsExperience) : undefined,
    numberOfWorkers: api.workers != null ? Number(api.workers) : undefined,
    miningLicenseUploaded: !!(api.licenseUrl ?? api.licenseUri),
    miningLicenseUrl: api.licenseUrl ? String(api.licenseUrl) : api.licenseUri ? String(api.licenseUri) : undefined,
    cooperativeGroup: minerType === "group" || minerType === "cooperative",
    childLaborDeclaration: Boolean(api.childLaborFree ?? api.childLaborProhibition),
    safePracticesEnvironmental: api.safePractices != null ? Boolean(api.safePractices) : undefined,
    submittedAt: created,
  };
}

const ETHICAL_QUESTIONS = [
  { id: "minors", label: "No minors under legal age (18) employed" },
  { id: "forcedLabor", label: "No forced or compulsory labor" },
  { id: "safeConditions", label: "Safe working conditions (PPE)" },
  { id: "environmental", label: "Environmental protections followed" },
  { id: "licenses", label: "Valid licenses and permits" },
  { id: "childLabor", label: "No child labor or hazardous work" },
  { id: "legalSource", label: "Legally sourced minerals" },
  { id: "workersRights", label: "Workers' rights respected" },
];

function FieldRow({ label, value, isLast }: { label: string; value: React.ReactNode; isLast?: boolean }) {
  return (
    <div className={`flex items-center justify-between py-3 ${!isLast ? "border-b border-slate-100 dark:border-slate-800" : ""}`}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <span className="text-sm font-medium text-slate-900 dark:text-slate-100 text-right">{value ?? "—"}</span>
    </div>
  );
}

/** Full artisanal profile from API (same data as app More -> Artisanal Mining Profile) */
function FullArtisanalProfileDisplay({ api }: { api: Record<string, unknown> }) {
  const p = api;
  const gps = p.gps as { latitude?: number; lat?: number; longitude?: number; lng?: number } | null;
  const gpsLat = gps?.latitude ?? gps?.lat;
  const gpsLng = gps?.longitude ?? gps?.lng;
  const hasGps = gpsLat != null && gpsLng != null;
  const formatCoord = (v: unknown) => (v != null && !Number.isNaN(Number(v)) ? Math.abs(Number(v)).toFixed(4) : "—");
  const latStr = gpsLat != null ? `${formatCoord(gpsLat)}° ${Number(gpsLat) >= 0 ? "N" : "S"}` : "—";
  const lngStr = gpsLng != null ? `${formatCoord(gpsLng)}° ${Number(gpsLng) >= 0 ? "E" : "W"}` : "—";

  const minerType = String(p.minerType ?? "individual");
  const minerTypeLabel = minerType.charAt(0).toUpperCase() + minerType.slice(1);
  const workers = p.workers != null ? Number(p.workers) : null;
  const workersLabel = workers != null ? (workers === 1 ? "1 Person" : `${workers} Persons`) : "—";
  const years = p.yearsExperience != null ? Number(p.yearsExperience) : null;
  const experienceLabel = years != null ? (years === 1 ? "1 Year" : `${years} Years`) : "—";
  const mineralLabel = p.mineralType ? String(p.mineralType) : "—";
  const opQty = p.operationQuantity != null ? Number(p.operationQuantity) : null;
  const opUnit = p.operationQuantityUnit ? String(p.operationQuantityUnit) : "";
  const operationQtyLabel = opQty != null && !Number.isNaN(opQty) && opUnit ? `${opQty} ${opUnit}` : "—";
  const outputLabel = p.monthlyOutput ? `${p.monthlyOutput} ${p.outputUnit || "kg"} / Month` : "—";
  const equipmentList = Array.isArray(p.equipment) ? (p.equipment as string[]) : [];
  const ethicalAnswers = (p.ethicalAnswers || {}) as Record<string, string | boolean>;

  const areaTypeMap: Record<string, string> = { river: "River", openpit: "Open Pit", mountain: "Mountain", underground: "Underground" };
  const areaRaw = p.miningAreaType;
  const areaLabel = areaRaw ? (Array.isArray(areaRaw) ? (areaRaw as string[]).map((a) => areaTypeMap[String(a).toLowerCase()] || String(a)).join(", ") : areaTypeMap[String(areaRaw).toLowerCase()] || String(areaRaw)) : "—";
  const methodMap: Record<string, string> = { manual: "Manual", "semi-mech": "Semi-Mechanized", mechanized: "Mechanized" };
  const methodLabel = p.method ? (methodMap[String(p.method).toLowerCase()] || String(p.method)) : "—";

  return (
    <div className="space-y-6">
      {/* Hero / Summary */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-900 dark:bg-slate-800 p-5 text-white">
        <p className="text-lg font-bold text-white mb-1">{mineralLabel} — {minerTypeLabel}</p>
        <p className="text-xs text-white/70 mb-4">{p.country || "—"} · {p.district || "—"}</p>
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-white/10 rounded-lg p-3 text-center"><p className="text-[9px] font-bold text-white/60 uppercase tracking-wider mb-1">Operation type</p><p className="text-sm font-bold text-amber-400">{minerTypeLabel}</p></div>
          <div className="bg-white/10 rounded-lg p-3 text-center"><p className="text-[9px] font-bold text-white/60 uppercase tracking-wider mb-1">Workforce</p><p className="text-sm font-bold text-amber-400">{workersLabel}</p></div>
          <div className="bg-white/10 rounded-lg p-3 text-center"><p className="text-[9px] font-bold text-white/60 uppercase tracking-wider mb-1">Experience</p><p className="text-sm font-bold text-amber-400">{experienceLabel}</p></div>
        </div>
      </div>

      {/* Geographic Traceability */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4 space-y-2">
        <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">Geographic traceability</h4>
        {hasGps && (
          <div className="flex items-center justify-between py-3 border-b border-slate-200 dark:border-slate-700">
            <div className="flex items-center gap-3">
              <MapPin className="w-5 h-5 text-emerald-600" />
              <div><p className="text-[10px] font-bold text-muted-foreground uppercase">Coordinates</p><p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{latStr}, {lngStr}</p></div>
            </div>
            <Badge className="bg-blue-100 text-blue-700 dark:bg-blue-900/30 text-[10px] font-bold uppercase">Anchored</Badge>
          </div>
        )}
        <FieldRow label="Country" value={p.country ? String(p.country) : null} />
        <FieldRow label="Region / State" value={p.region ? String(p.region) : null} />
        <FieldRow label="District" value={p.district ? String(p.district) : null} />
        <FieldRow label="Village / Town" value={p.village ? String(p.village) : null} />
        <FieldRow label="Mining area type" value={areaLabel} isLast />
      </div>

      {/* Operational Details */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4 space-y-2">
        <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">Operational details</h4>
        <FieldRow label="Mineral name" value={mineralLabel} />
        <FieldRow label="Quantity" value={operationQtyLabel} />
        <FieldRow label="Mining method" value={methodLabel} />
        <FieldRow label="Years of experience" value={experienceLabel} />
        <FieldRow label="Number of workers" value={workersLabel} isLast />
      </div>

      {/* Production Capacity */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4 space-y-2">
        <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">Production capacity</h4>
        <FieldRow label="Primary mineral" value={mineralLabel} />
        <FieldRow label="Monthly output" value={outputLabel} />
        <FieldRow label="Equipment" value={equipmentList.length > 0 ? equipmentList.map((e) => String(e).charAt(0).toUpperCase() + String(e).slice(1)).join(", ") : "None"} isLast />
      </div>

      {/* Regulatory & Compliance */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4 space-y-2">
        <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">Regulatory & compliance</h4>
        {p.licenseName && (
          <FieldRow
            label="Mining license file"
            value={
              p.licenseUrl || p.licenseUri || p.miningLicenseUrl ? (
                <button
                  type="button"
                  className="text-[13px] font-semibold text-indigo-600 hover:text-indigo-700 hover:underline"
                  onClick={() => {
                    const url = String(p.licenseUrl || p.licenseUri || p.miningLicenseUrl || "");
                    if (!url) return;
                    window.open(url, "_blank", "noopener,noreferrer");
                  }}
                >
                  {String(p.licenseName)}
                </button>
              ) : (
                p.licenseName ? String(p.licenseName) : null
              )
            }
          />
        )}
        <FieldRow label="Child labor" value={p.childLaborFree ? "Accepted" : "Not Accepted"} />
        <FieldRow label="Labor pledge" value={p.laborPledgeSigned ? "Signed" : "Not Signed"} />
        <FieldRow label="Status" value={p.status ? String(p.status).charAt(0).toUpperCase() + String(p.status).slice(1) : "Draft"} isLast />
      </div>

      {/* Ethical Verification */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4 space-y-2">
        <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">Ethical verification</h4>
        {ETHICAL_QUESTIONS.map((q, idx) => {
          const answer = ethicalAnswers[q.id];
          const isYes = answer === "yes" || answer === true;
          const isNo = answer === "no" || answer === false;
          const answered = isYes || isNo;
          return (
            <div key={q.id} className={`flex items-center justify-between py-2.5 ${idx < ETHICAL_QUESTIONS.length - 1 ? "border-b border-slate-100 dark:border-slate-800" : ""}`}>
              <span className="text-sm text-slate-700 dark:text-slate-300">{q.label}</span>
              <span className={`text-sm font-semibold ${answered ? (isYes ? "text-emerald-600" : "text-red-600") : "text-slate-400"}`}>{isYes ? "Yes" : isNo ? "No" : "—"}</span>
            </div>
          );
        })}
      </div>

      {(p.createdAt || p.updatedAt) && (
        <p className="text-xs text-muted-foreground">
          Submitted {p.createdAt ? new Date(p.createdAt as string).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : p.updatedAt ? new Date(p.updatedAt as string).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"}
        </p>
      )}
    </div>
  );
}

function ArtisanalProfileDisplay({ profile }: { profile: ArtisanalProfile }) {
  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4 space-y-3">
        <h4 className="text-sm font-medium text-muted-foreground mb-2">Operation type</h4>
        <p className="text-sm text-slate-900 dark:text-slate-100">{profile.operationType}</p>
      </div>
      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4 space-y-3">
        <h4 className="text-sm font-medium text-muted-foreground mb-2">Location details</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div><span className="text-muted-foreground block text-xs font-medium mb-0.5">Country</span><span className="text-slate-900 dark:text-slate-100">{profile.country}</span></div>
          {profile.stateProvince && <div><span className="text-muted-foreground block text-xs font-medium mb-0.5">State / Province</span><span className="text-slate-900 dark:text-slate-100">{profile.stateProvince}</span></div>}
          {profile.district && <div><span className="text-muted-foreground block text-xs font-medium mb-0.5">District</span><span className="text-slate-900 dark:text-slate-100">{profile.district}</span></div>}
          {profile.villageTown && <div><span className="text-muted-foreground block text-xs font-medium mb-0.5">Village / Town</span><span className="text-slate-900 dark:text-slate-100">{profile.villageTown}</span></div>}
          {profile.gpsLocation && <div className="sm:col-span-2"><span className="text-muted-foreground block text-xs font-medium mb-0.5">GPS Location</span><span className="text-slate-900 dark:text-slate-100">{profile.gpsLocation}</span></div>}
          <div className="sm:col-span-2"><span className="text-muted-foreground block text-xs font-medium mb-0.5">Mining area type</span><span className="text-slate-900 dark:text-slate-100">{(Array.isArray(profile.miningAreaType) ? profile.miningAreaType : []).join(", ") || "—"}</span></div>
        </div>
      </div>
      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4 space-y-3">
        <h4 className="text-sm font-medium text-muted-foreground mb-2">Operation details</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          {profile.mineralType && <div><span className="text-muted-foreground block text-xs font-medium mb-0.5">Mineral name</span><span className="text-slate-900 dark:text-slate-100">{profile.mineralType}</span></div>}
          {(profile.operationQuantity != null && profile.operationQuantityUnit) && (
            <div>
              <span className="text-muted-foreground block text-xs font-medium mb-0.5">Quantity</span>
              <span className="text-slate-900 dark:text-slate-100">{profile.operationQuantity} {profile.operationQuantityUnit}</span>
            </div>
          )}
          {profile.miningMethod && <div><span className="text-muted-foreground block text-xs font-medium mb-0.5">Mining method</span><span className="text-slate-900 dark:text-slate-100">{profile.miningMethod}</span></div>}
          {profile.yearsOfExperience != null && <div><span className="text-muted-foreground block text-xs font-medium mb-0.5">Years of experience</span><span className="text-slate-900 dark:text-slate-100">{profile.yearsOfExperience}</span></div>}
          {profile.numberOfWorkers != null && <div><span className="text-muted-foreground block text-xs font-medium mb-0.5">Number of workers</span><span className="text-slate-900 dark:text-slate-100">{profile.numberOfWorkers}</span></div>}
        </div>
      </div>
      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4 space-y-3">
        <h4 className="text-sm font-medium text-muted-foreground mb-2">Compliance & trust</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div><span className="text-muted-foreground block text-xs font-medium mb-0.5">Mining license uploaded</span><Badge variant={profile.miningLicenseUploaded ? "default" : "secondary"} className="text-xs">{profile.miningLicenseUploaded ? "Yes" : "No"}</Badge></div>
          {profile.cooperativeGroup != null && <div><span className="text-muted-foreground block text-xs font-medium mb-0.5">Cooperative / group</span><Badge variant="outline" className="text-xs">{profile.cooperativeGroup ? "Yes" : "No"}</Badge></div>}
          <div className="flex items-center gap-2"><span className="text-muted-foreground block text-xs font-medium mb-0.5">Child labor declaration (no minors)</span><CheckCircle className={`w-4 h-4 shrink-0 mt-0.5 ${profile.childLaborDeclaration ? "text-emerald-600" : "text-slate-300"}`} /></div>
          {profile.safePracticesEnvironmental != null && <div><span className="text-muted-foreground block text-xs font-medium mb-0.5">Safe practices / environmental</span><Badge variant="outline" className="text-xs">{profile.safePracticesEnvironmental ? "Yes" : "No"}</Badge></div>}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Submitted at {profile.submittedAt}</p>
    </div>
  );
}

// --- Sub-Components ---

const OrderStepFlow = ({ steps }: { steps: Order['flowSteps'] }) => (
  <div className="flex justify-between items-start w-full relative">
     <div className="absolute top-6 left-0 right-0 h-1 bg-slate-100 -z-0" />
     {steps.map((step, i) => (
       <div key={i} className="flex flex-col items-center gap-4 relative z-10 w-32">
          <div className={`w-12 h-12 rounded-full flex items-center justify-center border-4 transition-all duration-500 ${
             step.completed ? 'bg-emerald-600 border-emerald-600 text-white' : 
             step.active ? 'bg-white border-emerald-600 text-[emerald-600] shadow-lg shadow-emerald-500/20' : 
             'bg-white border-slate-100 text-slate-300'
          }`}>
             {step.completed ? <Check className="w-6 h-6" /> : <span className="text-xs font-semibold">{i + 1}</span>}
          </div>
          <p className={`text-xs font-medium text-center leading-tight ${step.active || step.completed ? 'text-slate-900 dark:text-white' : 'text-slate-400'}`}>
             {step.label}
          </p>
       </div>
     ))}
  </div>
);

const StatCard = ({ label, value, sub, trend, variant = "default" }: any) => (
  <Card className={`border-none shadow-sm ${variant === "dark" ? "bg-slate-900 text-white dark:bg-slate-800" : ""}`}>
    <CardContent className="p-4">
      <div className="flex justify-between items-start">
        <p className={`text-xs font-medium ${variant === "dark" ? "text-emerald-400" : "text-muted-foreground"}`}>{label}</p>
        {trend && (
          <span className={`text-xs font-medium ${trend.startsWith('+') ? 'text-emerald-600' : 'text-red-600'}`}>
            {trend}
          </span>
        )}
      </div>
      <h3 className="text-2xl font-bold mt-1 leading-none text-slate-900 dark:text-white">{value}</h3>
      {sub && (
        <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-700">
          {sub.map((s: any, i: number) => (
            <div key={i}>
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className={`text-sm font-medium ${variant === "dark" ? "text-white" : "text-slate-900 dark:text-white"}`}>{s.value}</p>
            </div>
          ))}
        </div>
      )}
    </CardContent>
  </Card>
);

const TimelineItem = ({ title, source, time, icon: Icon, admin, color = "emerald" }: any) => (
  <div className="flex gap-3 relative group">
    <div className="flex flex-col items-center">
      <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
        color === "emerald" ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/20" : 
        color === "blue" ? "bg-blue-50 text-blue-600 dark:bg-blue-900/20" : "bg-slate-100 text-slate-500 dark:bg-slate-800"
      }`}>
        <Icon className="w-4 h-4" />
      </div>
      <div className="w-px h-full bg-slate-100 dark:bg-slate-800 group-last:bg-transparent my-1" />
    </div>
    <div className="pt-0.5 pb-6 flex-1">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-slate-900 dark:text-white leading-none">{title}</p>
        <span className="text-xs text-muted-foreground">{time}</span>
      </div>
      <div className="flex items-center gap-2 mt-1">
        <Badge variant="outline" className="text-xs font-medium text-muted-foreground">
          Source: {source}
        </Badge>
        {admin && (
          <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
            <UserCheck className="w-3 h-3" /> Admin: {admin}
          </span>
        )}
      </div>
    </div>
  </div>
);

const StatusBadge = ({ status }: { status: string }) => {
  const styles: any = {
    Approved: "bg-emerald-600 text-white",
    Verified: "bg-emerald-600 text-white",
    Active: "bg-emerald-600 text-white",
    "Under Review": "bg-amber-500 text-white",
    Suspended: "bg-red-600 text-white",
    Rejected: "bg-red-500 text-white",
    Revoked: "bg-slate-700 text-white",
    Limited: "bg-slate-500 text-white",
    "Not Submitted": "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-400",
  };
  return <Badge className={`${styles[status] || 'bg-slate-200 dark:bg-slate-700'} border-none text-xs font-medium`}>{status}</Badge>;
};

const RiskBadge = ({ level }: { level: "Low" | "Medium" | "High" | string }) => {
  const styles: any = {
    Low: "bg-emerald-50 text-emerald-700 border-emerald-100 dark:bg-emerald-900/20 dark:text-emerald-400",
    Medium: "bg-amber-50 text-amber-700 border-amber-100 dark:bg-amber-900/20 dark:text-amber-400",
    High: "bg-red-50 text-red-700 border-red-100 dark:bg-red-900/20 dark:text-red-400",
  };
  return <Badge variant="outline" className={`${styles[level] || styles.Medium} text-xs font-medium`}>{level} Risk</Badge>;
};

// --- Main Page Component ---

export interface UserManagementProps {
  initialSelectedUserId?: string;
  onNavigateToEnquiries?: (userId: string, openUserChats?: boolean) => void;
}

export function UserManagement({ initialSelectedUserId, onNavigateToEnquiries }: UserManagementProps = {}) {
  const { state, dispatch } = useDashboardStore();
  const roleContext = useRoleOptional();
  const currentVerifyingAdmin = roleContext?.user?.name || "Admin Dashboard";
  const [view, setView] = useState<"list" | "detail">("list");
  useEffect(() => {
    if (!initialSelectedUserId) return;
    const u = state.registryUsers.find((r) => r.id === initialSelectedUserId);
    if (u) {
      setSelectedUserId(u.id);
      setView("detail");
    }
  }, [initialSelectedUserId, state.registryUsers]);
  const [activeTab, setActiveTab] = useState("overview");
  const [selectedFacility, setSelectedFacility] = useState<Facility | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderView, setOrderView] = useState<"list" | "detail">("list");
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [isTxDrawerOpen, setIsTxDrawerOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<ActivityEvent | null>(null);
  const [isEventDrawerOpen, setIsEventDrawerOpen] = useState(false);
  const [activityFilter, setActivityFilter] = useState<"All" | "System" | "User" | "Admin" | "Compliance">("All");
  const [isAddFacilityOpen, setIsAddFacilityOpen] = useState(false);
  const [facilityToRemove, setFacilityToRemove] = useState<Facility | null>(null);
  const [userToDelete, setUserToDelete] = useState<RegistryUserRow | null>(null);
  const [userListSegment, setUserListSegment] = useState<"all" | "artisanal">("all");
  const [accessRequestUpdatingId, setAccessRequestUpdatingId] = useState<string | null>(null);

  const handleAccessRequestStatus = async (
    req: { id: string; name: string },
    status: "approved" | "rejected",
  ) => {
    setAccessRequestUpdatingId(req.id);
    try {
      await updateAccessRequest(req.id, { status });
      dispatch({ type: "UPDATE_ACCESS_REQUEST", payload: { id: req.id, status } });
      if (status === "approved") {
        toast.success("Access approved", { description: `${req.name} can now be added to registry.` });
      } else {
        toast.success("Access request rejected");
      }
    } catch (err) {
      toast.error("Failed to update access request", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setAccessRequestUpdatingId(null);
    }
  };
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [riskFilter, setRiskFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 6;
  const [restrictDialogOpen, setRestrictDialogOpen] = useState(false);
  const [suspendDialogOpen, setSuspendDialogOpen] = useState(false);
  const [newFacility, setNewFacility] = useState({ name: "", street: "", city: "", state: "", postalCode: "", country: "", phone: "", email: "", permitNumber: "" });
  const [isManualRegistrationOpen, setIsManualRegistrationOpen] = useState(false);
  const [newUser, setNewUser] = useState({ name: "", email: "", phone: "", role: "Seller / License Holder", country: "Ghana", flag: "🇬🇭" });
  const [videoCallDialogOpen, setVideoCallDialogOpen] = useState(false);
  const [videoCallPlatform, setVideoCallPlatform] = useState<VideoCallEntry["platform"]>("Google Meet");
  const [videoCallLink, setVideoCallLink] = useState("");
  const [videoCallSentVia, setVideoCallSentVia] = useState<"app" | "email">("app");
  const [videoCallNote, setVideoCallNote] = useState("");
  const [docRequestDialogOpen, setDocRequestDialogOpen] = useState(false);
  const [docRequestType, setDocRequestType] = useState<ArtisanalDocumentRequest["documentType"]>("Mining License");
  const [docRequestMessage, setDocRequestMessage] = useState("");
  const [docRequestSentVia, setDocRequestSentVia] = useState<"app" | "email">("app");
  const [rejectKycDialogOpen, setRejectKycDialogOpen] = useState(false);
  const [rejectKycReason, setRejectKycReason] = useState("");
  const [kycRequestDocDialogOpen, setKycRequestDocDialogOpen] = useState(false);
  const [kycRequestDocMessage, setKycRequestDocMessage] = useState("");
  const [kycRequestSentVia, setKycRequestSentVia] = useState<"app" | "email" | "both">("app");
  const [contactDialogOpen, setContactDialogOpen] = useState(false);
  const [contactChannel, setContactChannel] = useState<"app" | "email">("app");
  const [contactTitle, setContactTitle] = useState("Message from Mineral Bridge");
  const [contactBody, setContactBody] = useState("");
  const [contactSending, setContactSending] = useState(false);

  const registryUsers = state.registryUsers;
  const selectedRegistryUser = useMemo(
    () => (selectedUserId ? registryUsers.find((u) => u.id === selectedUserId) ?? null : null),
    [registryUsers, selectedUserId],
  );
  const facilities = state.facilities;
  const userDetails = getUserDetails(state, selectedRegistryUser?.id);
  const paymentMethodsFromStore = state.paymentMethods;
  const suspendedUserIds = state.suspendedUserIds;
  const restrictedUserIds = state.restrictedUserIds;

  const [apiFetchedPMs, setApiFetchedPMs] = useState<LinkedPaymentMethod[]>([]);
  const [apiFetchedAddresses, setApiFetchedAddresses] = useState<ApiAddress[]>([]);
  const [apiFetchedArtisanal, setApiFetchedArtisanal] = useState<ApiArtisanalProfile | null>(null);
  const [apiFetchedAssetRequests, setApiFetchedAssetRequests] = useState<import("../../types/userDetails").ArtisanalAssetRequest[] | null>(null);
  const [apiFetchedIncidentLog, setApiFetchedIncidentLog] = useState<import("../../types/userDetails").ArtisanalIncidentEntry[] | null>(null);
  const [artisanalDataRefreshing, setArtisanalDataRefreshing] = useState(false);
  const [apiFetchedLoginHistory, setApiFetchedLoginHistory] = useState<ApiLoginHistoryEntry[]>([]);
  const [apiFetchedKyc, setApiFetchedKyc] = useState<ApiKycDoc[]>([]);
  const [apiFetchedUser, setApiFetchedUser] = useState<ApiUser | null>(null);

  useEffect(() => {
    if (!selectedRegistryUser) {
      setApiFetchedKyc([]);
      setApiFetchedLoginHistory([]);
      setImageApprovals({});
      setApiFetchedUser(null);
      return;
    }
    const uid = selectedRegistryUser.id;
    setApiFetchedPMs([]);
    fetchUser(uid).then((u) => {
      setApiFetchedUser(u);
      if (u?.kycStatus) {
        const s = String(u.kycStatus).toLowerCase();
        setCurrentKycStatus(s === "approved" || s === "verified" ? "Approved" : s === "rejected" ? "Rejected" : "Pending");
      }
    }).catch(() => setApiFetchedUser(null));
    fetchKyc({ userId: uid }).then((docs) => {
      setApiFetchedKyc(docs);
      setApprovedDocs(docs.filter((d) => d.status === "approved" || d.status === "verified").map((d) => d.id));
    }).catch(() => setApiFetchedKyc([]));
    fetchUserPaymentMethods(uid)
      .then((list) => setApiFetchedPMs((Array.isArray(list) ? list : []).map((p) => mapApiPaymentMethodToLinked(p, uid))))
      .catch(() => setApiFetchedPMs([]));
    fetchUserAddresses(uid).then(setApiFetchedAddresses).catch(() => {});
    fetchUserArtisanalProfile(uid).then(setApiFetchedArtisanal).catch(() => setApiFetchedArtisanal(null));
    fetchLoginHistory(uid).then(setApiFetchedLoginHistory).catch(() => {});
    setApiFetchedAssetRequests(null);
    setApiFetchedIncidentLog(null);
  }, [selectedRegistryUser?.id]);

  const fetchArtisanalLiveData = React.useCallback(async (userId: string) => {
    setArtisanalDataRefreshing(true);
    try {
      const [equipmentRes, incidentsRes] = await Promise.all([
        fetchUserArtisanalEquipmentRequests(userId).catch(() => []),
        fetchUserArtisanalIncidentReports(userId).catch(() => []),
      ]);
      const equipmentList = Array.isArray(equipmentRes) ? equipmentRes : [];
      const incidentsList = Array.isArray(incidentsRes) ? incidentsRes : [];
      const mapStatus = (s: string) => {
        const low = (s || "").toLowerCase();
        if (low === "completed" || low === "fulfilled" || low === "delivered") return "fulfilled";
        if (low === "cancelled" || low === "rejected") return "rejected";
        if (low === "approved") return "approved";
        return "pending";
      };
      const assetTypeFromItem = (name: string): "Certified PPE Kit" | "Pneumatic Drill Unit" | "Institutional Pump" => {
        const n = (name || "").toLowerCase();
        if (n.includes("drill")) return "Pneumatic Drill Unit";
        if (n.includes("pump")) return "Institutional Pump";
        return "Certified PPE Kit";
      };
      setApiFetchedAssetRequests(equipmentList.map((r) => ({
        id: r.id,
        assetType: assetTypeFromItem(r.itemName),
        priceCap: r.tier || r.creditRatio != null ? `Tier ${r.tier || "—"}, ${r.creditRatio ?? "—"}% credit` : "—",
        requestedAt: r.requestedAt || "—",
        status: mapStatus(r.status) as "pending" | "approved" | "fulfilled" | "rejected",
      })));
      setApiFetchedIncidentLog(incidentsList.map((r) => ({
        id: r.id,
        category: r.categoryDisplay || r.category || "Incident",
        detailedReport: r.description,
        evidenceSubmitted: !!r.photoUrl,
        emergencyAlertDispatched: !!r.dispatchedAt,
        dispatchedAt: r.dispatchedAt || "—",
        status: (r.status || "submitted") as "submitted" | "acknowledged" | "resolved",
      })));
    } finally {
      setArtisanalDataRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedRegistryUser?.id || !isArtisanalUser(selectedRegistryUser)) return;
    fetchArtisanalLiveData(selectedRegistryUser.id);
  }, [selectedRegistryUser?.id, fetchArtisanalLiveData]);

  const paymentMethods = useMemo(() => {
    const uid = selectedRegistryUser?.id;
    if (!uid) return [];
    const fromApi = apiFetchedPMs.filter((p) => p.userId === uid);
    if (fromApi.length > 0) return fromApi;
    return paymentMethodsFromStore.filter((p) => p.userId === uid);
  }, [apiFetchedPMs, paymentMethodsFromStore, selectedRegistryUser?.id]);

  const baseFilteredUsers = userListSegment === "artisanal" ? registryUsers.filter(isArtisanalUser) : registryUsers;
  const filteredRegistryUsers = baseFilteredUsers.filter((u) => {
    const matchSearch = !searchTerm.trim() || [u.name, u.email, u.phone, u.id, u.country].some((v) => (v || "").toLowerCase().includes(searchTerm.toLowerCase()));
    const matchRole = roleFilter === "all" || u.role.toLowerCase().includes(roleFilter.toLowerCase());
    const matchStatus = statusFilter === "all" || u.status.toLowerCase() === statusFilter.toLowerCase();
    const matchRisk = riskFilter === "all" || u.risk.toLowerCase() === riskFilter.toLowerCase();
    return matchSearch && matchRole && matchStatus && matchRisk;
  });
  const totalPages = Math.max(1, Math.ceil(filteredRegistryUsers.length / pageSize));
  const paginatedUsers = filteredRegistryUsers.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const handleExportUsers = () => {
    const headers = ["ID", "Name", "Email", "Phone", "Role", "Country", "Status", "Risk", "Pre-homepage details", "LTV"];
    const rows = filteredRegistryUsers.map((u) => [u.id, u.name, u.email, u.phone, u.role, u.country, u.status, u.risk, u.detailsVerifiedAt ? "Verified" : "Pending", u.ltv].join(","));
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `users-export-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Users exported", { description: `${filteredRegistryUsers.length} rows downloaded.` });
  };

  const handleRestrictAccount = async () => {
    if (!selectedRegistryUser) return;
    const userId = selectedRegistryUser.id.trim();
    if (!/^[a-f0-9]{24}$/i.test(userId)) {
      toast.error("Cannot restrict this user", {
        description: "This row is not linked to a live app account. Select a user synced from the API.",
      });
      return;
    }
    const alreadyRestricted =
      restrictedUserIds.has(userId) || selectedRegistryUser.status === "Restricted";
    const nextStatus = alreadyRestricted ? "active" : "restricted";
    try {
      await apiUpdateUser(userId, { accountStatus: nextStatus });
      const refreshed = await fetchUser(userId).catch(() => null);
      const displayStatus = refreshed
        ? apiUserToRegistryStatus(refreshed)
        : nextStatus === "restricted"
          ? "Restricted"
          : "Active";
      dispatch({
        type: "UPDATE_USER_STATUS",
        payload: { userId, restricted: nextStatus === "restricted" },
      });
      dispatch({
        type: "UPDATE_REGISTRY_USER",
        payload: { userId, updates: { status: displayStatus } },
      });
      if (refreshed) setApiFetchedUser(refreshed);
      setRestrictDialogOpen(false);
      if (nextStatus === "restricted") {
        toast.success("Account restricted", {
          description: `${selectedRegistryUser.name} is blocked from signing in and using the app.`,
        });
      } else {
        toast.success("Restriction lifted", {
          description: `${selectedRegistryUser.name} can sign in and use the app again.`,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to update account access";
      toast.error(alreadyRestricted ? "Unrestrict failed" : "Restrict failed", { description: msg });
    }
  };

  const handleSendContactUser = async () => {
    if (!selectedRegistryUser || !contactTitle.trim() || !contactBody.trim()) {
      toast.error("Title and message are required");
      return;
    }
    setContactSending(true);
    try {
      const result = await deliverUserMessage({
        userId: selectedRegistryUser.id,
        title: contactTitle.trim(),
        body: contactBody.trim(),
        channel: contactChannel,
        data: { type: "admin_contact" },
      });
      setContactDialogOpen(false);
      setContactBody("");
      const msg = describeDeliveryResult(contactChannel, result);
      if (msg.variant === "success") toast.success(msg.title, { description: msg.description });
      else toast.error(msg.title, { description: msg.description });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to send";
      toast.error("Send failed", { description: msg });
    } finally {
      setContactSending(false);
    }
  };

  const handleSuspendUser = async () => {
    if (!selectedRegistryUser) return;
    const userId = selectedRegistryUser.id.trim();
    if (!/^[a-f0-9]{24}$/i.test(userId)) {
      toast.error("Cannot suspend this user", {
        description: "This row is not linked to a live app account. Select a user synced from the API.",
      });
      return;
    }
    const alreadySuspended =
      suspendedUserIds.has(userId) || selectedRegistryUser.status === "Suspended";
    const nextStatus = alreadySuspended ? "active" : "suspended";
    try {
      await apiUpdateUser(userId, { accountStatus: nextStatus });
      const refreshed = await fetchUser(userId).catch(() => null);
      const displayStatus = refreshed
        ? apiUserToRegistryStatus(refreshed)
        : nextStatus === "suspended"
          ? "Suspended"
          : "Active";
      dispatch({
        type: "UPDATE_USER_STATUS",
        payload: { userId, suspended: nextStatus === "suspended" },
      });
      dispatch({
        type: "UPDATE_REGISTRY_USER",
        payload: { userId, updates: { status: displayStatus } },
      });
      if (refreshed) setApiFetchedUser(refreshed);
      setSuspendDialogOpen(false);
      toast.success(
        nextStatus === "suspended" ? "User suspended" : "Suspension lifted",
        {
          description:
            nextStatus === "suspended"
              ? `${selectedRegistryUser.name} cannot sign in or use the app.`
              : `${selectedRegistryUser.name} can use the app again.`,
        },
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to update suspension";
      toast.error(alreadySuspended ? "Unsuspend failed" : "Suspend failed", { description: msg });
    }
  };

  const handleRemovePaymentMethod = async (id: string) => {
    if (!/^[a-f0-9]{24}$/i.test(id)) {
      dispatch({ type: "REMOVE_PAYMENT_METHOD", payload: id });
      toast.success("Payment method removed locally");
      return;
    }
    try {
      await apiDeletePaymentMethod(id);
      dispatch({ type: "REMOVE_PAYMENT_METHOD", payload: id });
      if (selectedRegistryUser) {
        const list = await fetchUserPaymentMethods(selectedRegistryUser.id).catch(() => []);
        setApiFetchedPMs(
          (Array.isArray(list) ? list : []).map((p) => mapApiPaymentMethodToLinked(p, selectedRegistryUser.id)),
        );
      }
      toast.success("Payment method removed", { description: "Deleted from the database." });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to remove payment method";
      toast.error("Remove failed", { description: msg });
    }
  };

  const handleSendVideoCallLink = async () => {
    if (!selectedRegistryUser || !videoCallLink.trim()) {
      toast.error("Missing link", { description: "Enter the video call or chat link." });
      return;
    }
    const entry: VideoCallEntry = {
      id: `vc-${Date.now()}`,
      platform: videoCallPlatform,
      link: videoCallLink.trim(),
      sentVia: videoCallSentVia,
      sentAt: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) + " • " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
      note: videoCallNote.trim() || undefined,
    };
    dispatch({ type: "ADD_VIDEO_CALL", payload: { userId: selectedRegistryUser.id, entry } });
    setVideoCallDialogOpen(false);
    setVideoCallLink("");
    setVideoCallNote("");
    try {
      const result = await deliverUserMessage({
        userId: selectedRegistryUser.id,
        title: `${videoCallPlatform}: ${videoCallNote.trim() || "Video call link"}`,
        body: videoCallSentVia === "app" ? "Tap to join in the Mineral Bridge app." : "Click the link below to join the call.",
        data: { type: "video_call", link: videoCallLink.trim(), platform: videoCallPlatform, note: videoCallNote.trim() || undefined },
        channel: videoCallSentVia,
        link: videoCallLink.trim(),
      });
      const msg = describeDeliveryResult(videoCallSentVia, result);
      if (msg.variant === "success") {
        toast.success(msg.title, { description: `${msg.description} Recorded in user data.` });
      } else {
        toast.error(msg.title, { description: msg.description });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error("Delivery failed", { description: msg });
    }
  };

  const handleSendDocumentRequest = () => {
    if (!selectedRegistryUser) return;
    const entry: ArtisanalDocumentRequest = {
      id: `docreq-${Date.now()}`,
      documentType: docRequestType,
      message: docRequestMessage.trim() || undefined,
      sentVia: docRequestSentVia,
      sentAt: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) + " • " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
      status: "sent",
    };
    dispatch({ type: "ADD_ARTISANAL_DOCUMENT_REQUEST", payload: { userId: selectedRegistryUser.id, entry } });
    setDocRequestDialogOpen(false);
    setDocRequestMessage("");
    toast.success(
      docRequestSentVia === "app" ? "Request sent via app notification" : "Request sent via email",
      { description: docRequestSentVia === "app" ? "User will receive this document request in the app. Recorded in dashboard." : "Document request has been sent by email." }
    );
  };

  const displayFacility = selectedFacility ?? facilities[0] ?? null;

  const handleAddFacility = async () => {
    if (!newFacility.name.trim() || !newFacility.street.trim() || !newFacility.city.trim() || !newFacility.country.trim()) {
      toast.error("Missing required fields", { description: "Please fill in entity name, street, city, and country." });
      return;
    }
    try {
      const res = await createFacility({
        name: newFacility.name,
        street: newFacility.street,
        city: newFacility.city,
        state: newFacility.state,
        postalCode: newFacility.postalCode,
        country: newFacility.country,
        phone: newFacility.phone,
        email: newFacility.email,
        permitNumber: newFacility.permitNumber,
      });
      const fac: Facility = {
        id: res.id,
        name: res.name,
        street: res.street ?? "",
        city: res.city ?? "",
        state: res.state ?? "",
        postalCode: res.postalCode ?? "",
        country: res.country ?? "",
        phone: res.phone ?? "",
        email: res.email ?? "",
        status: res.status ?? "Active",
        isPrimary: facilities.length === 0,
        isSaved: true,
        permitNumber: res.permitNumber ?? "",
        addedVia: res.addedVia ?? "Dashboard",
        addedAt: res.addedAt ?? new Date().toLocaleString(),
        usageCount: res.usageCount ?? { buy: 0, sell: 0 },
        usageHistory: (res.usageHistory ?? []) as Facility["usageHistory"],
      };
      dispatch({ type: "ADD_FACILITY", payload: fac });
      setSelectedFacility(fac);
      setNewFacility({ name: "", street: "", city: "", state: "", postalCode: "", country: "", phone: "", email: "", permitNumber: "" });
      setIsAddFacilityOpen(false);
      toast.success("Facility registered", { description: `${fac.name} has been added to the address registry.` });
    } catch (err) {
      toast.error("Failed to add facility", { description: (err as Error).message });
    }
  };

  const handleManualRegistration = () => {
    if (!newUser.name.trim() || !newUser.email.trim()) {
      toast.error("Required fields", { description: "Name and email are required." });
      return;
    }
    const id = `MB-USR-${Date.now().toString().slice(-6)}`;
    const user: RegistryUserRow = {
      id,
      name: newUser.name.trim(),
      email: newUser.email.trim(),
      phone: newUser.phone.trim() || "—",
      role: newUser.role,
      country: newUser.country,
      flag: newUser.flag,
      status: "Under Review",
      risk: "Low",
      ltv: "$0",
      lastActive: "Just now",
      avatar: "",
    };
    dispatch({ type: "ADD_REGISTRY_USER", payload: user });
    setNewUser({ name: "", email: "", phone: "", role: "Seller / License Holder", country: "Ghana", flag: "🇬🇭" });
    setIsManualRegistrationOpen(false);
    toast.success("User registered", { description: `${user.name} has been added to the registry.` });
  };

  // KYC Verification State
  const [approvedDocs, setApprovedDocs] = useState<string[]>([]);
  const [imageApprovals, setImageApprovals] = useState<Record<string, { front?: "approved" | "rejected"; back?: "approved" | "rejected" }>>({});
  const [biometricStatus, setBiometricStatus] = useState<"pending" | "verified" | "overridden">("pending");
  const [decisionReason, setDecisionReason] = useState("");
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [currentKycStatus, setCurrentKycStatus] = useState("Verified");

  const defaultDetailUser = {
    id: "MB-USR-4412-S",
    name: "Samuel Osei",
    email: "s.osei@ghana-lithium.com",
    phone: "+233 24 555 0192",
    otpVerified: true,
    role: "Seller",
    country: "Ghana",
    countryCode: "🇬🇭",
    kycStatus: currentKycStatus,
    activeOrders: 1,
    ltv: "$4.05M",
    riskLevel: "Low",
    status: "Active",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop"
  };

  const selectedUser = selectedRegistryUser
    ? {
        id: selectedRegistryUser.id,
        name: selectedRegistryUser.name,
        email: selectedRegistryUser.email,
        phone: selectedRegistryUser.phone,
        otpVerified: true,
        role: selectedRegistryUser.role.split(" / ")[0] || selectedRegistryUser.role,
        country: selectedRegistryUser.country,
        countryCode: selectedRegistryUser.flag,
        kycStatus: currentKycStatus,
        activeOrders: 1,
        ltv: selectedRegistryUser.ltv,
        riskLevel: selectedRegistryUser.risk,
        status: suspendedUserIds.has(selectedRegistryUser.id) || selectedRegistryUser.status === "Suspended"
          ? "Suspended"
          : restrictedUserIds.has(selectedRegistryUser.id) || selectedRegistryUser.status === "Restricted"
            ? "Restricted"
            : selectedRegistryUser.status === "Suspended"
              ? "Suspended"
              : selectedRegistryUser.status || "Active",
        avatar: (apiFetchedUser as { avatarUrl?: string | null } | null)?.avatarUrl ?? selectedRegistryUser.avatar ?? ""
      }
    : defaultDetailUser;

  const toggleDocApproval = (docId: string) => {
    setApprovedDocs(prev => 
      prev.includes(docId) ? prev.filter(id => id !== docId) : [...prev, docId]
    );
    const isApproving = !approvedDocs.includes(docId);
    if (selectedRegistryUser && isApproving) {
      dispatch({
        type: "RECORD_VERIFICATION",
        payload: {
          id: `ver-${Date.now()}`,
          at: new Date().toISOString(),
          source: "manual",
          kind: "doc_approval",
          entityId: selectedRegistryUser.id,
          entityType: "user",
          result: "approved",
          label: `Document approved: ${docId}`,
          actor: "Admin",
        },
      });
    }
    toast.success(isApproving ? "Document approved" : "Approval removed");
  };

  const handleFinalApproval = async () => {
    if (apiFetchedKyc.length === 0) {
      toast.error("Compliance Error", { description: "No KYC documents to approve. User must upload documents in the app first." });
      return;
    }
    const totalKycItems = apiFetchedKyc.length + apiFetchedKyc.filter((d) => d.selfieUrl).length;
    const approvedKycItems = approvedDocs.length + apiFetchedKyc.filter((d) => approvedDocs.includes(d.id) && d.selfieUrl).length;
    if (approvedKycItems < totalKycItems) {
      toast.error("Compliance Error", { description: "All required documents and selfie must be approved before final KYC clearance." });
      return;
    }

    setCurrentKycStatus("Approved");
    if (selectedRegistryUser) {
      const now = new Date();
      const nowIso = now.toISOString();
      const whenDisplay = now.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) + " • " + now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
      const result = { source: "manual" as const, lastVerifiedAt: whenDisplay, biometricSource: "manual" as const };
      dispatch({ type: "SET_KYC_VERIFICATION", payload: { userId: selectedRegistryUser.id, result } });
      dispatch({
        type: "RECORD_VERIFICATION",
        payload: {
          id: `ver-${Date.now()}`,
          at: nowIso,
          source: "manual",
          kind: "kyc_approval",
          entityId: selectedRegistryUser.id,
          entityType: "user",
          result: "approved",
          label: "KYC Verification Approved",
          actor: currentVerifyingAdmin,
          metadata: {},
        },
      });
      await apiUpdateUser(selectedRegistryUser.id, {
        kycStatus: "approved",
        verificationSource: "manual",
      }).catch(() => {});
      const u = await fetchUser(selectedRegistryUser.id).catch(() => null);
      if (u) setApiFetchedUser(u);
    }
    toast.success("KYC Approved", { description: `Entity ${selectedUser.id} has been granted full platform access.` });
  };

  const handleRejectKyc = async () => {
    if (!selectedRegistryUser || !rejectKycReason.trim()) {
      toast.error("Reason required", { description: "Please specify grounds for KYC rejection." });
      return;
    }
    try {
      await apiUpdateUser(selectedRegistryUser.id, {
        kycStatus: "rejected",
        kycRejectionReason: rejectKycReason.trim(),
      });
      setCurrentKycStatus("Rejected");
      setRejectKycDialogOpen(false);
      setRejectKycReason("");
      dispatch({
        type: "RECORD_VERIFICATION",
        payload: {
          id: `ver-${Date.now()}`,
          at: new Date().toISOString(),
          source: "manual",
          kind: "kyc_approval",
          entityId: selectedRegistryUser.id,
          entityType: "user",
          result: "rejected",
          label: "KYC Rejected",
          actor: currentVerifyingAdmin,
          metadata: { reason: rejectKycReason.trim() },
        },
      });
      dispatch({
        type: "UPDATE_REGISTRY_USER",
        payload: { userId: selectedRegistryUser.id, updates: { status: "Under Review" } },
      });
      const u = await fetchUser(selectedRegistryUser.id).catch(() => null);
      if (u) setApiFetchedUser(u);
      toast.success("KYC Rejected", {
        description: "User is blocked from the app home until verification is approved again.",
      });
    } catch {
      toast.error("Failed to reject KYC");
    }
  };

  const handleKycRequestDocument = async () => {
    if (!selectedRegistryUser || !kycRequestDocMessage.trim()) {
      toast.error("Message required", { description: "Enter the document request message for the user." });
      return;
    }
    try {
      const result = await createKycDocumentRequest(selectedRegistryUser.id, {
        message: kycRequestDocMessage.trim(),
        channel: kycRequestSentVia,
      });
      setKycRequestDocDialogOpen(false);
      setKycRequestDocMessage("");
      const via =
        kycRequestSentVia === "both"
          ? "app notification and email"
          : kycRequestSentVia === "email"
            ? "email"
            : "app notification";
      toast.success("Request sent", {
        description: `Document request sent via ${via}.${result.pushSent === false && kycRequestSentVia !== "email" ? " (No push token — user may not receive app alert.)" : ""}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to send document request";
      toast.error("Failed to send document request", { description: msg });
    }
  };

  const handleDetailTabChange = (tab: string) => {
    if (tab === "notes" && selectedRegistryUser && onNavigateToEnquiries) {
      onNavigateToEnquiries(selectedRegistryUser.id, true);
      return;
    }
    setActiveTab(tab);
  };

  const handleBack = () => { setSelectedUserId(null); setView("list"); };

  return (
    <div className="flex flex-col h-[100vh] max-h-[100vh] text-slate-900 dark:text-slate-100">
      <AnimatePresence mode="wait">
        {view === "list" ? (
          <motion.div key="list" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="p-6 space-y-6 h-full overflow-y-auto">
            <div>
               <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                  <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white">User Management</h1>
                    <p className="text-muted-foreground">Operational index of mineral participants. App and dashboard stay in sync.</p>
                  </div>
               </div>

               {/* Stat cards - same style as Orders & Settlements */}
               <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                 <Card className="border border-slate-200 dark:border-slate-700 shadow-sm">
                   <CardContent className="p-4">
                     <p className="text-xs font-medium text-muted-foreground">Total users</p>
                     <h3 className="text-2xl font-bold text-slate-900 dark:text-white">{state.registryUsers.length}</h3>
                   </CardContent>
                 </Card>
                 <Card className="border border-slate-200 dark:border-slate-700 shadow-sm">
                   <CardContent className="p-4">
                     <p className="text-xs font-medium text-muted-foreground">Verified</p>
                     <h3 className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{state.registryUsers.filter((u) => u.status === "Verified").length}</h3>
                   </CardContent>
                 </Card>
                 <Card className="border border-slate-200 dark:border-slate-700 shadow-sm">
                   <CardContent className="p-4">
                     <p className="text-xs font-medium text-muted-foreground">Under review</p>
                     <h3 className="text-2xl font-bold text-amber-600 dark:text-amber-400">{state.registryUsers.filter((u) => u.status === "Under Review").length}</h3>
                   </CardContent>
                 </Card>
                 <Card className="border border-slate-200 dark:border-slate-700 shadow-sm">
                   <CardContent className="p-4">
                     <p className="text-xs font-medium text-muted-foreground">Pending access requests</p>
                     <h3 className="text-2xl font-bold text-blue-600 dark:text-blue-400">{state.accessRequests.filter((r) => r.status === "pending").length}</h3>
                   </CardContent>
                 </Card>
               </div>

               {/* Pending access requests: users who filled pre-homepage details and await verification */}
               {state.accessRequests.filter((r) => r.status === "pending").length > 0 && (
                 <Card className="border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-900/10 mt-6 overflow-hidden">
                   <CardHeader className="pb-2">
                     <CardTitle className="text-base flex items-center gap-2">
                       <FileText className="w-4 h-4 text-amber-600" />
                       Pending access requests ({state.accessRequests.filter((r) => r.status === "pending").length})
                     </CardTitle>
                     <CardDescription>Users who completed pre-homepage details (Request Access). Verify and approve to grant access.</CardDescription>
                   </CardHeader>
                   <CardContent className="pt-0">
                     <Table>
                       <TableHeader>
                         <TableRow>
                           <TableHead className="text-xs">Request ID</TableHead>
                           <TableHead className="text-xs">Name</TableHead>
                           <TableHead className="text-xs">Email</TableHead>
                           <TableHead className="text-xs">Company</TableHead>
                           <TableHead className="text-xs">Requested role</TableHead>
                           <TableHead className="text-xs">Submitted</TableHead>
                           <TableHead className="text-xs text-right">Action</TableHead>
                         </TableRow>
                       </TableHeader>
                       <TableBody>
                         {state.accessRequests.filter((r) => r.status === "pending").map((req) => (
                           <TableRow key={req.id}>
                             <TableCell className="text-xs font-mono">{req.id}</TableCell>
                             <TableCell className="text-sm font-medium">{req.name}</TableCell>
                             <TableCell className="text-xs text-muted-foreground">{req.email}</TableCell>
                             <TableCell className="text-xs">{req.company}</TableCell>
                             <TableCell className="text-xs"><Badge variant="secondary">{req.requestedRole}</Badge></TableCell>
                             <TableCell className="text-xs text-muted-foreground">{new Date(req.submittedAt).toLocaleDateString()}</TableCell>
                             <TableCell className="text-right">
                               <Button
                                 size="sm"
                                 variant="outline"
                                 className="mr-1"
                                 disabled={accessRequestUpdatingId === req.id}
                                 onClick={() => void handleAccessRequestStatus(req, "rejected")}
                               >
                                 Reject
                               </Button>
                               <Button
                                 size="sm"
                                 className="bg-emerald-600 hover:bg-emerald-700"
                                 disabled={accessRequestUpdatingId === req.id}
                                 onClick={() => void handleAccessRequestStatus(req, "approved")}
                               >
                                 Approve
                               </Button>
                             </TableCell>
                           </TableRow>
                         ))}
                       </TableBody>
                     </Table>
                   </CardContent>
                 </Card>
               )}
               <Card className="border-none shadow-sm mt-6 overflow-hidden">
                  <div className="space-y-0">
                    {/* All Users vs Artisanal (African only) */}
                    <div className="px-6 pt-4 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <Tabs value={userListSegment} onValueChange={(v) => setUserListSegment(v as "all" | "artisanal")} className="w-full">
                        <TabsList className="h-10 bg-slate-100 dark:bg-slate-800 p-1 gap-1 rounded-lg">
                          <TabsTrigger value="all" className="rounded-md text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400">All Users</TabsTrigger>
                          <TabsTrigger value="artisanal" className="rounded-md text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400">Artisanal Sellers (African only)</TabsTrigger>
                        </TabsList>
                      </Tabs>
                      {userListSegment === "artisanal" && (
                        <p className="text-xs text-muted-foreground mt-2">Seller only (not buyers) — small-scale miners, cooperatives, or individuals (African only). Additional ASM regulatory onboarding details collected from app; review and approve or reject below.</p>
                      )}
                    </div>
                    {/* Registry Search & Filtering */}
                    <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 flex flex-wrap items-center justify-between gap-4">
                       <div className="flex flex-wrap items-center gap-3">
                          <div className="relative">
                             <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                             <Input placeholder="Search name, ID, or license..." className="h-10 w-72 rounded-lg pl-9 text-sm" value={searchTerm} onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }} />
                          </div>
                          <div className="flex gap-2">
                             <Select value={roleFilter} onValueChange={(v) => { setRoleFilter(v); setCurrentPage(1); }}>
                                <SelectTrigger className="w-[140px] h-10">
                                  <SelectValue placeholder="Role" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="all">All Roles</SelectItem>
                                  <SelectItem value="Seller">Seller</SelectItem>
                                  <SelectItem value="Buyer">Buyer</SelectItem>
                                  <SelectItem value="Artisanal">Artisanal</SelectItem>
                                  <SelectItem value="Mining">Mining</SelectItem>
                                  <SelectItem value="Institutional">Institutional</SelectItem>
                                </SelectContent>
                             </Select>
                             <Select value={riskFilter} onValueChange={(v) => { setRiskFilter(v); setCurrentPage(1); }}>
                                <SelectTrigger className="w-[120px] h-10">
                                  <SelectValue placeholder="Risk" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="all">All Risk</SelectItem>
                                  <SelectItem value="Low">Low</SelectItem>
                                  <SelectItem value="Medium">Medium</SelectItem>
                                  <SelectItem value="High">High</SelectItem>
                                </SelectContent>
                             </Select>
                             <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setCurrentPage(1); }}>
                                <SelectTrigger className="w-[130px] h-10">
                                  <SelectValue placeholder="Status" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="all">All Status</SelectItem>
                                  <SelectItem value="Verified">Verified</SelectItem>
                                  <SelectItem value="Under Review">Under Review</SelectItem>
                                  <SelectItem value="Suspended">Suspended</SelectItem>
                                  <SelectItem value="Limited">Limited</SelectItem>
                                </SelectContent>
                             </Select>
                          </div>
                       </div>
                       <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">Displaying {filteredRegistryUsers.length} {userListSegment === "artisanal" ? "Artisanal" : ""} Results</span>
                          <Button variant="ghost" size="icon" className="h-9 w-9" onClick={handleExportUsers}><Download className="w-4 h-4" /></Button>
                       </div>
                    </div>

                    {/* Main User Registry Table */}
                    <Table>
                       <TableHeader>
                          <TableRow>
                             <TableHead className="text-xs font-medium text-muted-foreground">User / Identity</TableHead>
                             <TableHead className="text-xs font-medium text-muted-foreground">Operational Role</TableHead>
                             <TableHead className="text-xs font-medium text-muted-foreground">Origin Node</TableHead>
                             <TableHead className="text-xs font-medium text-muted-foreground">Compliance Status</TableHead>
                             <TableHead className="text-xs font-medium text-muted-foreground">Risk Profile</TableHead>
                             <TableHead className="text-xs font-medium text-muted-foreground">Pre-homepage details</TableHead>
                             <TableHead className="text-xs font-medium text-muted-foreground text-right">Lifetime Volume</TableHead>
                             <TableHead className="text-xs font-medium text-muted-foreground text-center">Video chat</TableHead>
                             <TableHead className="text-xs font-medium text-muted-foreground text-right">Action</TableHead>
                          </TableRow>
                       </TableHeader>
                       <TableBody>
                          {paginatedUsers.map((u) => {
                            const ud = getUserDetails(state, u.id);
                            const videoCount = ud.videoCalls?.length ?? 0;
                            return (
                            <TableRow 
                              key={u.id} 
                              className="border-slate-50 group hover:bg-slate-50/80 transition-colors cursor-pointer"
                              onClick={() => { setSelectedUserId(u.id); setView("detail"); }}
                            >
                               <TableCell className="py-4">
                                  <div className="flex items-center gap-3">
                                     <Avatar className="w-10 h-10 shrink-0 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
                                        <AvatarImage src={u.avatar || undefined} className="object-cover" alt="" />
                                        <AvatarFallback className="bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300 text-sm font-medium">
                                          {(u.name && u.name.trim())
                                            ? u.name.trim().split(/\s+/).map((n) => n[0]).join("").slice(0, 2).toUpperCase()
                                            : (u.id || "?").slice(0, 2)}
                                        </AvatarFallback>
                                     </Avatar>
                                     <div className="space-y-0.5 min-w-0">
                                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{u.name || "—"}</p>
                                        <p className="text-xs text-muted-foreground truncate">{u.id}</p>
                                     </div>
                                  </div>
                               </TableCell>
                               <TableCell className="py-4">
                                  <Badge variant="secondary" className="text-xs font-medium">{u.role}</Badge>
                               </TableCell>
                               <TableCell className="py-4">
                                  <div className="flex items-center gap-2">
                                     <span className="text-sm">{u.flag}</span>
                                     <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{u.country}</span>
                                  </div>
                               </TableCell>
                               <TableCell className="py-4">
                                  <StatusBadge
                                    status={
                                      suspendedUserIds.has(u.id) || u.status === "Suspended"
                                        ? "Suspended"
                                        : restrictedUserIds.has(u.id) || u.status === "Restricted"
                                          ? "Restricted"
                                          : u.status
                                    }
                                  />
                               </TableCell>
                               <TableCell className="py-4">
                                  <RiskBadge level={u.risk} />
                               </TableCell>
                               <TableCell className="py-4">
                                  {u.detailsVerifiedAt ? (
                                    <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400 border-none text-[10px] font-medium">Verified</Badge>
                                  ) : (
                                    <Badge variant="outline" className="text-amber-700 border-amber-200 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-800 text-[10px] font-medium">Pending verification</Badge>
                                  )}
                               </TableCell>
                               <TableCell className="py-4 text-right">
                                  <div className="space-y-0.5">
                                     <p className="text-sm font-medium text-slate-900 dark:text-white">{u.ltv}</p>
                                     <p className="text-xs text-muted-foreground">Total Volume</p>
                                  </div>
                               </TableCell>
                               <TableCell className="py-4 text-center">
                                  <div className="flex items-center justify-center gap-1.5">
                                    <Video className="w-4 h-4 text-slate-400" />
                                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{videoCount}</span>
                                  </div>
                               </TableCell>
                               <TableCell className="py-4 text-right">
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <Button size="icon" variant="ghost" className="h-9 w-9 text-muted-foreground hover:text-emerald-600" onClick={(e) => e.stopPropagation()}>
                                        <MoreVertical className="w-4 h-4" />
                                      </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                                      <DropdownMenuItem onClick={() => { setSelectedUserId(u.id); setView("detail"); }}>
                                        <Eye className="w-4 h-4 mr-2" />
                                        View details
                                      </DropdownMenuItem>
                                      <DropdownMenuSeparator />
                                      <DropdownMenuItem className="text-red-600 focus:text-red-600 focus:bg-red-50 dark:focus:bg-red-900/20" onClick={() => setUserToDelete(u)}>
                                        <Trash2 className="w-4 h-4 mr-2" />
                                        Delete user
                                      </DropdownMenuItem>
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                               </TableCell>
                            </TableRow>
                          );
                          })}
                       </TableBody>
                    </Table>

                    {/* Pagination Context */}
                    <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/30">
                       <p className="text-xs text-muted-foreground">
                          Displaying {(currentPage - 1) * pageSize + 1}-{Math.min(currentPage * pageSize, filteredRegistryUsers.length)} of {filteredRegistryUsers.length} {userListSegment === "artisanal" ? "Artisanal" : "Registered"} Entities
                       </p>
                       <div className="flex gap-2">
                          <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}>Previous</Button>
                          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                            <Button key={p} variant="outline" size="sm" className={currentPage === p ? "bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700 hover:text-white" : ""} onClick={() => setCurrentPage(p)}>{p}</Button>
                          ))}
                          <Button variant="outline" size="sm" disabled={currentPage >= totalPages} onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}>Next</Button>
                       </div>
                    </div>
                  </div>
               </Card>
            </div>
          </motion.div>
        ) : (
          <motion.div key="detail" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} className="flex flex-col h-full min-h-0">
            {/* --- PART A: MASTER IDENTITY HEADER --- */}
            <div className="sticky top-0 z-50 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-6 shadow-sm">
              <Breadcrumb className="mb-4">
                <BreadcrumbList>
                  <BreadcrumbItem>
                    <BreadcrumbLink asChild>
                      <button type="button" onClick={handleBack} className="text-xs font-medium text-muted-foreground hover:text-emerald-600 transition-colors">
                        User Management
                      </button>
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbPage className="text-xs font-medium text-slate-900 dark:text-white">{selectedUser.name}</BreadcrumbPage>
                  </BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="flex items-center gap-6">
                  <div className="relative group cursor-pointer" onClick={handleBack}>
                    <Avatar className="w-16 h-16 rounded-lg border-2 border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden">
                      <AvatarImage src={selectedUser.avatar} />
                      <AvatarFallback className="text-xl font-semibold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">{selectedUser.name[0]}</AvatarFallback>
                    </Avatar>
                    <div className="absolute -bottom-1 -right-1 bg-emerald-600 text-white p-1 rounded-md border-2 border-white">
                       <ShieldCheck className="w-3.5 h-3.5" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-2xl font-bold text-slate-900 dark:text-white leading-none">{selectedUser.name}</h2>
                      <Badge variant="outline" className="text-xs font-medium text-muted-foreground">{selectedUser.id}</Badge>
                      <Badge className="bg-emerald-600 text-white border-none text-xs font-medium">{selectedUser.status}</Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1.5 px-2 py-1 bg-slate-100 dark:bg-slate-800 rounded-md">
                         <span className="text-sm">{selectedUser.countryCode}</span>
                         <span className="text-xs font-medium text-slate-600 dark:text-slate-400">{selectedUser.country}</span>
                      </div>
                      <Badge variant="secondary" className="text-xs font-medium">{selectedUser.role}</Badge>
                      <div className="flex items-center gap-1.5 px-2 py-1 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 rounded-md border border-emerald-100 dark:border-emerald-800">
                        <Smartphone className="w-3 h-3" />
                        <span className="text-xs font-medium">Verified OTP {selectedUser.phone}</span>
                      </div>
                      <div className="flex items-center gap-1.5 px-2 py-1 bg-slate-50 dark:bg-slate-800 rounded-md">
                        <Mail className="w-3 h-3 text-muted-foreground" />
                        <UserEmailLink email={selectedUser.email} className="text-xs font-medium" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-2">
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setContactTitle("Message from Mineral Bridge");
                        setContactBody("");
                        setContactChannel("app");
                        setContactDialogOpen(true);
                      }}
                    >
                      Contact User
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className={
                        restrictedUserIds.has(selectedRegistryUser.id) || selectedRegistryUser.status === "Restricted"
                          ? "text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/20"
                          : "text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-900/20"
                      }
                      onClick={() => setRestrictDialogOpen(true)}
                    >
                      {restrictedUserIds.has(selectedRegistryUser.id) || selectedRegistryUser.status === "Restricted"
                        ? "Unrestrict Account"
                        : "Restrict Account"}
                    </Button>
                    <Button variant="outline" size="sm" className="text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20" onClick={() => setSuspendDialogOpen(true)}>Suspend User</Button>
                  </div>
                </div>
              </div>

              {/* Nav Tabs - scrollable on small viewports so all tabs stay visible */}
              <div className="mt-6 w-full min-w-0 overflow-x-auto pb-1 -mx-1 px-1">
                <div className="inline-flex min-w-full bg-slate-100 dark:bg-slate-800 rounded-lg">
                  <Tabs value={activeTab} onValueChange={handleDetailTabChange} className="w-full">
                    <TabsList className="h-10 bg-transparent p-1 gap-1 w-max min-w-full inline-flex flex-nowrap">
                    {[
                      { id: "overview", label: "Overview", icon: Globe },
                      ...(selectedRegistryUser && isArtisanalUser(selectedRegistryUser) ? [{ id: "artisanal", label: "Artisanal profile", icon: FileCheck }] : []),
                      { id: "kyc", label: "Identity & KYC", icon: ShieldCheck },
                      { id: "facilities", label: "Facilities & Addresses", icon: Building },
                      { id: "orders", label: "Orders", icon: Box },
                      { id: "financial", label: "Financial History", icon: CreditCard },
                      { id: "videochat", label: "Video chat", icon: Video },
                      { id: "notes", label: "Communication & Notes", icon: MessageSquare }
                    ].map((tab) => (
                      <TabsTrigger 
                        key={tab.id} 
                        value={tab.id}
                        className="rounded-md px-3 text-sm font-medium data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-emerald-600 dark:data-[state=active]:bg-slate-700 dark:data-[state=active]:text-emerald-400 flex items-center gap-2 shrink-0"
                      >
                        <tab.icon className="w-4 h-4 shrink-0" />
                        <span className="whitespace-nowrap">{tab.label}</span>
                      </TabsTrigger>
                    ))}
                    </TabsList>
                  </Tabs>
                </div>
              </div>
            </div>

            {/* --- TAB CONTENT AREA --- */}
            <div className="flex-1 min-h-0 p-6 overflow-y-auto">
              <div>
                <AnimatePresence mode="wait">
                  
                  {activeTab === "overview" && (
                    <motion.div key="overview" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-10">
                        {/* Personal Information (mirrors app profile) */}
                        <Card className="border-none shadow-sm p-6">
                          <h4 className="text-sm font-medium text-muted-foreground mb-2">Personal Information</h4>
                          <p className="text-xs text-muted-foreground mb-4">Synced from app profile. Name is locked to KYC verification.</p>
                          <div className="flex flex-col sm:flex-row gap-6 items-start">
                            <Avatar className="w-16 h-16 rounded-lg border shadow-sm shrink-0">
                              <AvatarImage src={selectedUser.avatar} />
                              <AvatarFallback className="text-lg font-semibold bg-slate-100 text-slate-500">{selectedUser.name[0]}</AvatarFallback>
                            </Avatar>
                            <div className="space-y-3 flex-1">
                              <div>
                                <p className="text-sm font-medium text-slate-900 dark:text-white">{selectedUser.name}</p>
                                <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">Name is locked to KYC verification</p>
                              </div>
                              <div className="flex flex-wrap items-center gap-3">
                                <div className="flex items-center gap-2">
                                  <Smartphone className="w-4 h-4 text-muted-foreground" />
                                  <span className="text-sm font-medium text-slate-900 dark:text-white">{selectedUser.phone}</span>
                                  <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border-none text-xs font-medium">Verified</Badge>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm">{selectedUser.countryCode}</span>
                                  <span className="text-sm font-medium text-slate-900 dark:text-white">{selectedUser.country || "—"}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Mail className="w-4 h-4 text-muted-foreground" />
                                  <UserEmailLink email={selectedUser.email} className="text-sm font-medium text-slate-900 dark:text-white" />
                                </div>
                              </div>
                            </div>
                          </div>
                        </Card>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          {(() => {
                            const userId = selectedRegistryUser?.id;
                            const userOrders = userId ? state.buyOrders.concat(state.sellOrders).filter((o) => o.userId === userId) : [];
                            const buyOrders = userOrders.filter((o) => o.type === "Buy");
                            const sellOrders = userOrders.filter((o) => o.type === "Sell");
                            const userTx = userId ? state.transactions.filter((t) => t.userId === userId) : [];
                            const buyCompletedTx = userTx.filter((t) => t.orderType === "Buy" && t.status === "Completed");
                            const sellCompletedTx = userTx.filter((t) => t.orderType === "Sell" && t.status === "Completed");

                            const parseAmount = (val: string | undefined): number => {
                              if (!val) return 0;
                              const n = parseFloat(val.replace(/[^0-9.-]/g, ""));
                              return Number.isNaN(n) ? 0 : n;
                            };

                            const sumAmount = (txs: typeof userTx) => txs.reduce((sum, t) => sum + parseAmount(t.finalAmount), 0);
                            const buySuccessRate = buyOrders.length > 0 ? Math.round((buyCompletedTx.length / buyOrders.length) * 100) : 0;
                            const sellActiveCount = sellOrders.filter((o) => o.status !== "Completed" && o.status !== "Cancelled").length;
                            const buyTotal = sumAmount(buyCompletedTx);
                            const sellTotal = sumAmount(sellCompletedTx);

                            const fmtValue = (amount: number) => {
                              if (amount >= 1_000_000) {
                                return `$${(amount / 1_000_000).toFixed(2)}M`;
                              }
                              return `$${amount.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
                            };

                            const buyValueDisplay = buyTotal > 0 ? fmtValue(buyTotal) : "—";
                            const sellValueDisplay = sellTotal > 0 ? fmtValue(sellTotal) : "—";

                            return (
                              <>
                                <StatCard
                                  label="Buy Orders"
                                  value={String(buyOrders.length)}
                                  sub={[
                                    { label: "Success", value: buyOrders.length > 0 ? `${buySuccessRate}%` : "—" },
                                    { label: "Value", value: buyValueDisplay },
                                  ]}
                                />
                                <StatCard
                                  label="Sell Orders"
                                  value={String(sellOrders.length)}
                                  sub={[
                                    { label: "Active", value: String(sellActiveCount) },
                                    { label: "Value", value: sellValueDisplay },
                                  ]}
                                />
                              </>
                            );
                          })()}
                        </div>

                        <Card className="border-slate-100 shadow-none rounded-lg bg-white p-8">
                          <div className="flex items-center justify-between mb-4">
                            <div className="space-y-1">
                              <h4 className="text-lg font-bold text-slate-900 dark:text-white">Payment Methods</h4>
                              <p className="text-xs text-muted-foreground">
                                Bank and crypto details from the app (More → Payment Methods), saved in the database.
                              </p>
                            </div>
                            {paymentMethods.length > 0 && (
                              <Badge variant="secondary" className="text-xs">
                                {paymentMethods.length} linked
                              </Badge>
                            )}
                          </div>
                          {paymentMethods.length === 0 ? (
                            <div className="py-10 text-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50">
                              <CreditCard className="h-10 w-10 mx-auto text-slate-400 mb-2" />
                              <p className="text-sm text-muted-foreground">No payment methods on file.</p>
                              <p className="text-xs text-muted-foreground mt-1">
                                Methods appear when the user adds them in the mobile app.
                              </p>
                            </div>
                          ) : (
                            <motion.div layout className="space-y-3">
                              {paymentMethods.map((pm) => (
                                <UserPaymentMethodRow key={pm.id} pm={pm} />
                              ))}
                            </motion.div>
                          )}
                          {paymentMethods.length > 0 && (
                            <Button
                              onClick={() => setActiveTab("financial")}
                              variant="outline"
                              className="w-full mt-6 bg-slate-50 hover:bg-emerald-50 dark:bg-slate-800 h-10 rounded-lg"
                            >
                              Open Financial & Settlement
                            </Button>
                          )}
                        </Card>

                        <Card className="border-slate-100 shadow-none rounded-lg bg-white p-8">
                           <div className="flex items-center justify-between mb-8">
                              <div className="space-y-1">
                                 <h4 className="text-lg font-bold text-slate-900 dark:text-white">Identity & KYC Summary</h4>
                                 {(() => {
                                   const kycResult = selectedRegistryUser ? getKycVerificationResult(state, selectedRegistryUser.id) : null;
                                   const verificationLogForUser = selectedRegistryUser ? getVerificationLogForEntity(state, selectedRegistryUser.id, 1) : [];
                                   const lastKycApproval = verificationLogForUser.find((e) => e.kind === "kyc_approval");
                                   const whenStr = kycResult?.lastVerifiedAt ?? lastKycApproval ? (new Date(lastKycApproval.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) + " • " + new Date(lastKycApproval.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })) : null;
                                   const whoStr = lastKycApproval?.actor ?? (kycResult?.source === "manual" ? currentVerifyingAdmin : null);
                                   return (
                                     <p className="text-xs text-muted-foreground">
                                       {whenStr && whoStr ? `Verified on ${whenStr} • Admin: ${whoStr}` : whenStr ? `Verified on ${whenStr}` : "Not yet verified — complete verification in Identity & KYC tab."}
                                     </p>
                                   );
                                 })()}
                              </div>
                              <StatusBadge status={currentKycStatus} />
                           </div>
                           <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                              {apiFetchedKyc.length === 0 ? (
                                <div className="md:col-span-3 py-8 text-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50">
                                  <ShieldCheck className="h-10 w-10 mx-auto text-slate-400 mb-2" />
                                  <p className="text-sm text-muted-foreground">No KYC documents uploaded yet.</p>
                                  <p className="text-xs text-muted-foreground mt-1">Documents will appear here when the user uploads ID in the app.</p>
                                </div>
                              ) : (
                                apiFetchedKyc.map((doc) => {
                                  const label = doc.idType?.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) || "ID Document";
                                  const hasFront = !!doc.frontUrl;
                                  const hasBack = !!doc.backUrl;
                                  return (
                                    <div key={doc.id} className="space-y-3 group cursor-pointer" onClick={() => setActiveTab("kyc")}>
                                      <div className="grid grid-cols-2 gap-2">
                                        <div className="min-h-[140px] bg-slate-50 rounded-xl overflow-hidden border border-slate-100 relative flex items-center justify-center">
                                          {hasFront ? (
                                            <ImageWithFallback src={doc.frontUrl!} className="w-full h-full min-h-[140px] object-contain opacity-80 group-hover:opacity-100 transition-opacity" />
                                          ) : (
                                            <div className="w-full h-full min-h-[140px] flex items-center justify-center bg-slate-100">
                                              <FileCheck className="w-8 h-8 text-slate-400" />
                                            </div>
                                          )}
                                          <div className="absolute bottom-0 left-0 right-0 bg-black/50 text-white text-[9px] font-bold py-0.5 text-center">Front</div>
                                        </div>
                                        <div className="min-h-[140px] bg-slate-50 rounded-xl overflow-hidden border border-slate-100 relative flex items-center justify-center">
                                          {hasBack ? (
                                            <ImageWithFallback src={doc.backUrl!} className="w-full h-full min-h-[140px] object-contain opacity-80 group-hover:opacity-100 transition-opacity" />
                                          ) : (
                                            <div className="w-full h-full min-h-[140px] flex items-center justify-center bg-slate-100">
                                              <FileCheck className="w-8 h-8 text-slate-400" />
                                            </div>
                                          )}
                                          <div className="absolute bottom-0 left-0 right-0 bg-black/50 text-white text-[9px] font-bold py-0.5 text-center">Back</div>
                                        </div>
                                      </div>
                                      <div className="space-y-0.5">
                                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{label}</p>
                                        <p className="text-xs font-bold text-slate-700">{doc.status || "Pending"}</p>
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                           </div>
                           <Button onClick={() => setActiveTab("kyc")} variant="outline" className="w-full mt-6 bg-slate-50 hover:bg-emerald-50 dark:bg-slate-800 dark:hover:bg-emerald-900/20 text-slate-900 dark:text-white h-10 rounded-lg">
                              Open Full Identity & KYC Verification Workspace
                           </Button>
                        </Card>

                    </motion.div>
                  )}

                  {/* ARTISANAL PROFILE (ASM REGULATORY ONBOARDING) — seller only, not buyers */}
                  {activeTab === "artisanal" && selectedRegistryUser && isArtisanalUser(selectedRegistryUser) && (
                    <motion.div key="artisanal" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-10">
                      <Card className="border-none shadow-sm p-6">
                        <h4 className="text-sm font-medium text-muted-foreground mb-2">ASM Regulatory Onboarding</h4>
                        <p className="text-xs text-muted-foreground mb-6">Artisanal users here are seller only (not buyers). All details collected from this artisanal seller in the app. Review and approve or reject the entire profile.</p>
                        {(apiFetchedArtisanal ?? userDetails.artisanalProfile) ? (
                          <>
                            {apiFetchedArtisanal ? (
                              <FullArtisanalProfileDisplay api={apiFetchedArtisanal as Record<string, unknown>} />
                            ) : (
                              <ArtisanalProfileDisplay profile={userDetails.artisanalProfile as ArtisanalProfile} />
                            )}
                            <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                              <span className="text-xs text-muted-foreground">
                                Status: {((apiFetchedArtisanal as { status?: string })?.status ?? userDetails.artisanalProfileStatus ?? "pending") === "approved" ? "Approved" : ((apiFetchedArtisanal as { status?: string })?.status ?? userDetails.artisanalProfileStatus ?? "pending") === "rejected" ? "Rejected" : "Pending review"}
                              </span>
                              <div className="flex flex-wrap items-center gap-2">
                                {((apiFetchedArtisanal as { status?: string })?.status ?? userDetails.artisanalProfileStatus ?? "pending") !== "approved" && (
                                  <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700" onClick={() => { dispatch({ type: "UPDATE_ARTISANAL_PROFILE_STATUS", payload: { userId: selectedRegistryUser.id, status: "approved" } }); toast.success("Profile approved", { description: `${selectedRegistryUser.name} is now verified as artisanal seller.` }); }}>
                                    Approve
                                  </Button>
                                )}
                                {((apiFetchedArtisanal as { status?: string })?.status ?? userDetails.artisanalProfileStatus ?? "pending") !== "rejected" && (
                                  <Button size="sm" variant="outline" className="text-red-600 border-red-200 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-900/20" onClick={() => { dispatch({ type: "UPDATE_ARTISANAL_PROFILE_STATUS", payload: { userId: selectedRegistryUser.id, status: "rejected" } }); toast.success("Profile rejected", { description: "Artisanal profile has been rejected." }); }}>
                                    Reject
                                  </Button>
                                )}
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="py-12 text-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50">
                            <FileCheck className="h-12 w-12 mx-auto text-slate-400 dark:text-slate-500 mb-3" />
                            <p className="text-sm text-muted-foreground">No ASM onboarding profile submitted yet.</p>
                            <p className="text-xs text-muted-foreground mt-1">Data will appear here when this user completes the Artisanal Profile flow in the app.</p>
                          </div>
                        )}
                      </Card>

                      {/* Sell listings & orders — same data as Sell Management -> Users sell list */}
                      <Card className="border-none shadow-sm p-6">
                        <h4 className="text-sm font-medium text-muted-foreground mb-2">Sell listings & orders</h4>
                        <p className="text-xs text-muted-foreground mb-4">Mineral submissions and sell orders from this artisanal seller. Same as Sell Management → Users sell list for this user.</p>
                        {(() => {
                          const userSubmissions = state.mineralSubmissions.filter((s) => (s as { sellerId?: string }).sellerId === selectedRegistryUser?.id);
                          const userSellOrders = state.sellOrders.filter((o) => o.userId === selectedRegistryUser?.id);
                          const hasAny = userSubmissions.length > 0 || userSellOrders.length > 0;
                          if (!hasAny) return <div className="py-8 text-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50"><p className="text-xs text-muted-foreground">No sell listings or orders yet.</p></div>;
                          return (
                            <div className="space-y-4">
                              {userSubmissions.length > 0 && (
                                <div>
                                  <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">Listings ({userSubmissions.length})</p>
                                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                                    <Table>
                                      <TableHeader><TableRow><TableHead className="text-xs">Mineral</TableHead><TableHead className="text-xs">Qty</TableHead><TableHead className="text-xs">Status</TableHead></TableRow></TableHeader>
                                      <TableBody>
                                        {userSubmissions.map((s) => (
                                          <TableRow key={s.id}><TableCell className="text-sm font-medium">{s.mineralType}</TableCell><TableCell>{s.quantity} {s.unit}</TableCell><TableCell><Badge variant="outline" className="text-xs">{s.status}</Badge></TableCell></TableRow>
                                        ))}
                                      </TableBody>
                                    </Table>
                                  </div>
                                </div>
                              )}
                              {userSellOrders.length > 0 && (
                                <div>
                                  <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">Sell orders ({userSellOrders.length})</p>
                                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                                    <Table>
                                      <TableHeader><TableRow><TableHead className="text-xs">Order ID</TableHead><TableHead className="text-xs">Mineral</TableHead><TableHead className="text-xs">Qty</TableHead><TableHead className="text-xs">Status</TableHead></TableRow></TableHeader>
                                      <TableBody>
                                        {userSellOrders.map((o) => (
                                          <TableRow key={o.id} className="cursor-pointer hover:bg-slate-50" onClick={() => { setSelectedOrder(o); setActiveTab("orders"); setOrderView("detail"); }}>
                                            <TableCell className="text-sm font-medium text-emerald-600">{o.id}</TableCell><TableCell>{o.mineral}</TableCell><TableCell>{o.qty} {o.unit}</TableCell><TableCell><Badge variant="outline" className="text-xs">{o.status}</Badge></TableCell>
                                          </TableRow>
                                        ))}
                                      </TableBody>
                                    </Table>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </Card>

                      <Card className="border-none shadow-sm p-6">
                        <h4 className="text-sm font-medium text-muted-foreground mb-2">Document requests</h4>
                        <p className="text-xs text-muted-foreground mb-4">After they enter the homepage, you can request documents from this artisanal user (e.g. Mining License, ASM Verification, PPE/Equipment receipt, Incident Report). You send the request to the user via the app (they receive it in the app) or by email. Requests you send via the app are recorded here.</p>
                        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                          <span className="text-xs text-muted-foreground">{(userDetails.artisanalDocumentRequests?.length ?? 0)} request(s) sent</span>
                          <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 gap-2" onClick={() => setDocRequestDialogOpen(true)}>
                            <FileCheck className="w-4 h-4" />
                            Send document request
                          </Button>
                        </div>
                        {(userDetails.artisanalDocumentRequests?.length ?? 0) === 0 ? (
                          <div className="py-8 text-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50">
                            <p className="text-xs text-muted-foreground">No document requests sent yet. Send a request via app notification or email.</p>
                          </div>
                        ) : (
                          <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead className="text-xs font-medium text-muted-foreground">Document type</TableHead>
                                  <TableHead className="text-xs font-medium text-muted-foreground">Sent via</TableHead>
                                  <TableHead className="text-xs font-medium text-muted-foreground">Sent at</TableHead>
                                  <TableHead className="text-xs font-medium text-muted-foreground">Status</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {(userDetails.artisanalDocumentRequests ?? []).map((req) => (
                                  <TableRow key={req.id}>
                                    <TableCell className="text-sm max-w-[220px]" title={req.message ? `${req.documentType}: ${req.message}` : req.documentType}>{req.documentType}{req.message ? ` — ${req.message.length > 40 ? req.message.slice(0, 40) + "…" : req.message}` : ""}</TableCell>
                                    <TableCell className="text-xs">{req.sentVia === "app" ? "App notification" : "Email"}</TableCell>
                                    <TableCell className="text-xs text-muted-foreground">{req.sentAt}</TableCell>
                                    <TableCell><Badge variant="outline" className="text-xs">{req.status}</Badge></TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        )}
                      </Card>

                      <Card className="border-none shadow-sm p-6">
                        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                          <h4 className="text-sm font-medium text-muted-foreground">Asset requests</h4>
                          <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" disabled={artisanalDataRefreshing} onClick={() => selectedRegistryUser && fetchArtisanalLiveData(selectedRegistryUser.id)}>
                            <RefreshCw className={`w-3.5 h-3.5 ${artisanalDataRefreshing ? "animate-spin" : ""}`} />
                            {artisanalDataRefreshing ? "Refreshing…" : "Refresh"}
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground mb-4">When this artisanal user requests equipment in the app (Certified PPE Kit, Pneumatic Drill Unit, or Institutional Pump from Asset Hub), the request appears here in real time. Price and CAP (repayment period) are linked to this user&apos;s transactions—repayment is tracked in their transaction history.</p>
                        {((apiFetchedAssetRequests ?? userDetails.artisanalAssetRequests)?.length ?? 0) === 0 ? (
                          <div className="py-8 text-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50">
                            <p className="text-xs text-muted-foreground">No asset requests yet. Requests from the app will appear here.</p>
                          </div>
                        ) : (
                          <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead className="text-xs font-medium text-muted-foreground">Asset type</TableHead>
                                  <TableHead className="text-xs font-medium text-muted-foreground">Price / CAP</TableHead>
                                  <TableHead className="text-xs font-medium text-muted-foreground">Requested at</TableHead>
                                  <TableHead className="text-xs font-medium text-muted-foreground">Status</TableHead>
                                  <TableHead className="text-xs font-medium text-muted-foreground">Transactions</TableHead>
                                  <TableHead className="text-xs font-medium text-muted-foreground text-right">Actions</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {(apiFetchedAssetRequests ?? userDetails.artisanalAssetRequests ?? []).map((req) => (
                                  <TableRow key={req.id}>
                                    <TableCell className="text-sm">{req.assetType}</TableCell>
                                    <TableCell className="text-xs text-muted-foreground" title="Linked to this user's repayment transactions">{req.priceCap}</TableCell>
                                    <TableCell className="text-xs text-muted-foreground">{req.requestedAt}</TableCell>
                                    <TableCell><Badge variant="outline" className="text-xs">{req.status}</Badge></TableCell>
                                    <TableCell className="text-xs">
                                      <Button variant="ghost" size="sm" className="h-7 text-xs text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/30" onClick={() => toast.info("Transactions", { description: "View this user's transactions for price/CAP repayment." })}>
                                        View
                                      </Button>
                                    </TableCell>
                                    <TableCell className="text-xs text-right">
                                      {req.status === "pending" && selectedRegistryUser && (
                                        <div className="flex items-center justify-end gap-1">
                                          <Button size="sm" variant="outline" className="h-7 text-xs text-red-600 border-red-200 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-900/20" onClick={() => { dispatch({ type: "UPDATE_ARTISANAL_ASSET_REQUEST", payload: { userId: selectedRegistryUser.id, requestId: req.id, status: "rejected" } }); toast.success("Request rejected", { description: `${req.assetType} request has been rejected.` }); }}>
                                            Reject
                                          </Button>
                                          <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700" onClick={() => { dispatch({ type: "UPDATE_ARTISANAL_ASSET_REQUEST", payload: { userId: selectedRegistryUser.id, requestId: req.id, status: "approved" } }); toast.success("Request approved", { description: `${req.assetType} request approved. You can mark it fulfilled when equipment is delivered.` }); }}>
                                            Approve
                                          </Button>
                                        </div>
                                      )}
                                      {req.status === "approved" && selectedRegistryUser && (
                                        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { dispatch({ type: "UPDATE_ARTISANAL_ASSET_REQUEST", payload: { userId: selectedRegistryUser.id, requestId: req.id, status: "fulfilled" } }); toast.success("Marked fulfilled", { description: `${req.assetType} has been marked as fulfilled.` }); }}>
                                          Mark fulfilled
                                        </Button>
                                      )}
                                      {(req.status === "rejected" || req.status === "fulfilled") && <span className="text-muted-foreground">—</span>}
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        )}
                      </Card>

                      <Card className="border-none shadow-sm p-6">
                        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                          <h4 className="text-sm font-medium text-muted-foreground">Incident / emergency log</h4>
                          <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" disabled={artisanalDataRefreshing} onClick={() => selectedRegistryUser && fetchArtisanalLiveData(selectedRegistryUser.id)}>
                            <RefreshCw className={`w-3.5 h-3.5 ${artisanalDataRefreshing ? "animate-spin" : ""}`} />
                            {artisanalDataRefreshing ? "Refreshing…" : "Refresh"}
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground mb-4">When this user is in an emergency and submits an incident (category, report, evidence) or dispatches an emergency alert in the app, it appears here in real time as part of their profile.</p>
                        {((apiFetchedIncidentLog ?? userDetails.artisanalIncidentLog)?.length ?? 0) === 0 ? (
                          <div className="py-8 text-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50">
                            <p className="text-xs text-muted-foreground">No incidents or emergency alerts yet.</p>
                          </div>
                        ) : (
                          <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead className="text-xs font-medium text-muted-foreground">Category</TableHead>
                                  <TableHead className="text-xs font-medium text-muted-foreground">Summary</TableHead>
                                  <TableHead className="text-xs font-medium text-muted-foreground">Evidence</TableHead>
                                  <TableHead className="text-xs font-medium text-muted-foreground">Emergency alert</TableHead>
                                  <TableHead className="text-xs font-medium text-muted-foreground">Dispatched at</TableHead>
                                  <TableHead className="text-xs font-medium text-muted-foreground">Status</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {(apiFetchedIncidentLog ?? userDetails.artisanalIncidentLog ?? []).map((inc) => (
                                  <TableRow key={inc.id} className={inc.emergencyAlertDispatched ? "bg-red-50/50 dark:bg-red-950/20" : undefined}>
                                    <TableCell className="text-sm">{inc.category}</TableCell>
                                    <TableCell className="text-xs text-muted-foreground max-w-[200px]" title={inc.detailedReport}>{inc.detailedReport ? (inc.detailedReport.length > 50 ? inc.detailedReport.slice(0, 50) + "…" : inc.detailedReport) : "—"}</TableCell>
                                    <TableCell className="text-xs">{inc.evidenceSubmitted ? "Yes" : "No"}</TableCell>
                                    <TableCell>
                                      {inc.emergencyAlertDispatched ? <Badge variant="destructive" className="text-xs">Dispatched</Badge> : <span className="text-xs text-muted-foreground">—</span>}
                                    </TableCell>
                                    <TableCell className="text-xs text-muted-foreground">{inc.emergencyAlertDispatched ? inc.dispatchedAt : "—"}</TableCell>
                                    <TableCell><Badge variant="outline" className="text-xs">{inc.status}</Badge></TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        )}
                      </Card>
                    </motion.div>
                  )}

                  {/* IDENTITY & KYC TAB (VERIFICATION WORKSPACE) */}
                  {activeTab === "kyc" && (
                    <motion.div key="kyc" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-10 pb-32 relative">
                      
                      {/* 1️⃣ Tab Header (Context First) */}
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 border-b border-slate-100 pb-10">
                        <div className="space-y-4">
                          <div className="flex items-center gap-4">
                            <h3 className="text-2xl font-bold text-slate-900 tracking-tight">{selectedUser.name}</h3>
                            <Badge variant="outline" className="bg-slate-50 border-slate-200 font-bold text-xs text-slate-500 rounded-lg">{selectedUser.id}</Badge>
                          </div>
                          <div className="flex flex-wrap items-center gap-6">
                            <div className="flex items-center gap-3">
                              <StatusBadge status={selectedUser.kycStatus} />
                              <div className="flex items-center gap-2">
                                <div className="w-24 h-2 bg-slate-100 rounded-full overflow-hidden p-0.5 border border-slate-200">
                                  <Progress
                                    value={
                                      (() => {
                                        const total = apiFetchedKyc.length + apiFetchedKyc.filter((d) => d.selfieUrl).length;
                                        const approved = approvedDocs.length + apiFetchedKyc.filter((d) => approvedDocs.includes(d.id) && d.selfieUrl).length;
                                        return total ? Math.round((approved / total) * 100) : 0;
                                      })()
                                    }
                                    className="h-full bg-emerald-500"
                                  />
                                </div>
                                <span className="text-[10px] font-black text-emerald-600 uppercase">
                                  {(() => {
                                    const total = apiFetchedKyc.length + apiFetchedKyc.filter((d) => d.selfieUrl).length;
                                    const approved = approvedDocs.length + apiFetchedKyc.filter((d) => approvedDocs.includes(d.id) && d.selfieUrl).length;
                                    return `${approved} of ${total} Verified`;
                                  })()}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            className={
                              currentKycStatus === "Approved"
                                ? "bg-emerald-100 text-emerald-800 font-black h-12 px-6 rounded-xl cursor-default hover:bg-emerald-100"
                                : "bg-emerald-600 hover:bg-emerald-700 text-white font-black h-12 px-6 rounded-xl shadow-xl shadow-emerald-500/20"
                            }
                            onClick={handleFinalApproval}
                            disabled={currentKycStatus === "Approved" || currentKycStatus === "Rejected"}
                          >
                            {currentKycStatus === "Approved" ? (
                              <>
                                <CheckCircle className="w-4 h-4 mr-2 inline" />
                                Approved
                              </>
                            ) : (
                              "Approve KYC"
                            )}
                          </Button>
                          <Button variant="outline" className="border-slate-200 text-amber-600 font-black rounded-xl h-12 px-6 hover:bg-amber-50" onClick={() => setKycRequestDocDialogOpen(true)}>Request Document</Button>
                          <Button variant="outline" className="border-slate-200 text-red-600 font-black rounded-xl h-12 px-6 hover:bg-red-50" onClick={() => setRejectKycDialogOpen(true)}>Reject KYC</Button>
                        </div>
                      </div>

                      {/* Document Verification Section (CORE) */}
                      <div className="space-y-10">
                          <div className="space-y-6">
                            <h4 className="text-sm font-black text-slate-400 uppercase tracking-[0.3em] flex items-center gap-2">
                              <FileCheck className="w-4 h-4 text-emerald-500" /> KYC Documents (from app)
                            </h4>
                            {apiFetchedKyc.length === 0 ? (
                              <div className="py-12 text-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50">
                                <FileCheck className="h-12 w-12 mx-auto text-slate-400 mb-3" />
                                <p className="text-sm text-muted-foreground">No KYC documents uploaded yet.</p>
                                <p className="text-xs text-muted-foreground mt-1">Documents will appear here when the user uploads ID in the app.</p>
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 gap-8">
                                {apiFetchedKyc.map((doc) => {
                                  const label = doc.idType?.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) || "ID Document";
                                  const imgStatus = imageApprovals[doc.id] ?? {};
                                  const docStatus = doc.status === "approved" || doc.status === "verified";
                                  const frontStatus = imgStatus.front ?? (docStatus ? "approved" : undefined);
                                  const backStatus = imgStatus.back ?? (docStatus ? "approved" : undefined);
                                  const isDocApproved = approvedDocs.includes(doc.id) || docStatus;
                                  const isDocRejected = doc.status === "rejected" || frontStatus === "rejected" || backStatus === "rejected";
                                  const setImgStatus = (side: "front" | "back", value: "approved" | "rejected") => {
                                    const docId = doc.id;
                                    setImageApprovals((p) => ({
                                      ...p,
                                      [docId]: { ...(p[docId] ?? {}), [side]: value },
                                    }));
                                  };
                                  return (
                                    <Card key={doc.id} className={`border-slate-100 shadow-none rounded-lg overflow-hidden group transition-all ${isDocApproved ? "ring-2 ring-emerald-500 bg-emerald-50/10" : isDocRejected ? "ring-2 ring-red-300 bg-red-50/10" : "bg-white"}`}>
                                      <div className="p-6 border-b border-slate-50 flex items-center justify-between bg-slate-50/30">
                                        <span className="text-xs font-black text-slate-900">{label}</span>
                                        <Badge className={`${isDocApproved ? "bg-emerald-500" : isDocRejected ? "bg-red-500" : "bg-slate-200"} text-white font-black text-[8px] uppercase px-2 h-5 tracking-widest`}>
                                          {isDocApproved ? "Approved" : isDocRejected ? "Rejected" : (doc.status || "Pending")}
                                        </Badge>
                                      </div>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-6 bg-slate-50/30">
                                        <div className="space-y-2">
                                          <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Front</p>
                                          <div className="min-h-[200px] bg-slate-900 rounded-lg overflow-hidden relative flex items-center justify-center">
                                            {doc.frontUrl ? (
                                              <ImageWithFallback src={doc.frontUrl} className="w-full h-full min-h-[200px] object-contain opacity-90 group-hover:opacity-100 transition-opacity" />
                                            ) : (
                                              <div className="w-full h-full min-h-[200px] flex flex-col items-center justify-center text-slate-500">
                                                <FileCheck className="w-12 h-12 mb-1" />
                                                <span className="text-[10px]">No front image</span>
                                              </div>
                                            )}
                                          </div>
                                          {doc.frontUrl && (
                                            <div className="flex gap-2">
                                              <Button
                                                size="sm"
                                                className={`flex-1 h-8 rounded-lg text-[10px] font-bold ${frontStatus === "approved" ? "bg-emerald-600 text-white" : "bg-emerald-50 text-emerald-600 hover:bg-emerald-100"}`}
                                                onClick={async () => {
                                                  if (frontStatus !== "approved") {
                                                    setImgStatus("front", "approved");
                                                    if (backStatus === "approved" || !doc.backUrl) {
                                                      try {
                                                        await apiUpdateKyc(doc.id, { status: "approved" });
                                                        setApprovedDocs((p) => (p.includes(doc.id) ? p : [...p, doc.id]));
                                                        toast.success("Front approved");
                                                      } catch {
                                                        toast.error("Failed to approve");
                                                      }
                                                    } else {
                                                      toast.success("Front approved");
                                                    }
                                                  }
                                                }}
                                              >
                                                {frontStatus === "approved" ? "Approved" : "Approve"}
                                              </Button>
                                              <Button
                                                size="sm"
                                                variant="ghost"
                                                className={`flex-1 h-8 rounded-lg text-[10px] font-bold ${frontStatus === "rejected" ? "bg-red-100 text-red-600" : "text-slate-400 hover:text-red-500"}`}
                                                onClick={async () => {
                                                  setImgStatus("front", "rejected");
                                                  try {
                                                    await apiUpdateKyc(doc.id, { status: "rejected" });
                                                    const docId = doc.id;
                                                    setApiFetchedKyc((prev) =>
                                                      prev.map((d) => (d.id === docId ? Object.assign({}, d, { status: "rejected" as const }) : d))
                                                    );
                                                    toast.success("Front rejected", { description: "Document marked as rejected." });
                                                  } catch {
                                                    toast.error("Failed to reject");
                                                  }
                                                }}
                                              >
                                                {frontStatus === "rejected" ? "Rejected" : "Reject"}
                                              </Button>
                                            </div>
                                          )}
                                        </div>
                                        <div className="space-y-2">
                                          <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Back</p>
                                          <div className="min-h-[200px] bg-slate-900 rounded-lg overflow-hidden relative flex items-center justify-center">
                                            {doc.backUrl ? (
                                              <ImageWithFallback src={doc.backUrl} className="w-full h-full min-h-[200px] object-contain opacity-90 group-hover:opacity-100 transition-opacity" />
                                            ) : (
                                              <div className="w-full h-full min-h-[200px] flex flex-col items-center justify-center text-slate-500">
                                                <FileCheck className="w-12 h-12 mb-1" />
                                                <span className="text-[10px]">No back image</span>
                                              </div>
                                            )}
                                          </div>
                                          {doc.backUrl && (
                                            <div className="flex gap-2">
                                              <Button
                                                size="sm"
                                                className={`flex-1 h-8 rounded-lg text-[10px] font-bold ${backStatus === "approved" ? "bg-emerald-600 text-white" : "bg-emerald-50 text-emerald-600 hover:bg-emerald-100"}`}
                                                onClick={async () => {
                                                  if (backStatus !== "approved") {
                                                    setImgStatus("back", "approved");
                                                    if (frontStatus === "approved" || !doc.frontUrl) {
                                                      try {
                                                        await apiUpdateKyc(doc.id, { status: "approved" });
                                                        setApprovedDocs((p) => (p.includes(doc.id) ? p : [...p, doc.id]));
                                                        toast.success("Back approved");
                                                      } catch {
                                                        toast.error("Failed to approve");
                                                      }
                                                    } else {
                                                      toast.success("Back approved");
                                                    }
                                                  }
                                                }}
                                              >
                                                {backStatus === "approved" ? "Approved" : "Approve"}
                                              </Button>
                                              <Button
                                                size="sm"
                                                variant="ghost"
                                                className={`flex-1 h-8 rounded-lg text-[10px] font-bold ${backStatus === "rejected" ? "bg-red-100 text-red-600" : "text-slate-400 hover:text-red-500"}`}
                                                onClick={async () => {
                                                  setImgStatus("back", "rejected");
                                                  try {
                                                    await apiUpdateKyc(doc.id, { status: "rejected" });
                                                    const docId = doc.id;
                                                    setApiFetchedKyc((prev) =>
                                                      prev.map((d) => (d.id === docId ? Object.assign({}, d, { status: "rejected" as const }) : d))
                                                    );
                                                    toast.success("Back rejected", { description: "Document marked as rejected." });
                                                  } catch {
                                                    toast.error("Failed to reject");
                                                  }
                                                }}
                                              >
                                                {backStatus === "rejected" ? "Rejected" : "Reject"}
                                              </Button>
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    </Card>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          <div className="space-y-6">
                            <h4 className="text-sm font-black text-slate-400 uppercase tracking-[0.3em] flex items-center gap-2">
                              <Upload className="w-4 h-4 text-emerald-500" /> Selfie / identity verification
                            </h4>
                            <p className="text-[10px] font-bold text-slate-500">Selfies captured during KYC upload in the app.</p>
                            <div className="rounded-2xl border border-slate-100 bg-slate-50/50 p-6">
                              {apiFetchedKyc.some((d) => d.selfieUrl) ? (
                                <div className="space-y-2">
                                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">KYC selfies</p>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {apiFetchedKyc.filter((d) => d.selfieUrl).map((d) => {
                                      const selfieStatus = d.status === "approved" || d.status === "verified" ? "approved" : d.status === "rejected" ? "rejected" : "pending";
                                      return (
                                        <div key={d.id} className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3">
                                          <div className="w-full aspect-square max-w-[160px] mx-auto rounded-lg overflow-hidden border border-slate-200 shrink-0">
                                            <ImageWithFallback src={d.selfieUrl!} className="w-full h-full object-cover" />
                                          </div>
                                          <div>
                                            <p className="text-sm font-bold text-slate-900">{d.idType?.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())} selfie</p>
                                            <p className="text-xs text-slate-500 mb-2">Status: {d.status || "Pending"}</p>
                                            <div className="flex gap-2">
                                              <Button
                                                size="sm"
                                                className={`flex-1 h-8 rounded-lg text-[10px] font-bold ${selfieStatus === "approved" ? "bg-emerald-600 text-white" : "bg-emerald-50 text-emerald-600 hover:bg-emerald-100"}`}
                                                onClick={async () => {
                                                  if (selfieStatus !== "approved") {
                                                    try {
                                                      await apiUpdateKyc(d.id, { status: "approved" });
                                                      setApprovedDocs((p) => (p.includes(d.id) ? p : [...p, d.id]));
                                                      setApiFetchedKyc((prev) =>
                                                        prev.map((x) => (x.id === d.id ? Object.assign({}, x, { status: "approved" as const }) : x))
                                                      );
                                                      toast.success("Selfie approved", { description: "Selfie verification approved." });
                                                    } catch {
                                                      toast.error("Failed to approve");
                                                    }
                                                  }
                                                }}
                                              >
                                                {selfieStatus === "approved" ? "Approved" : "Approve"}
                                              </Button>
                                              <Button
                                                size="sm"
                                                variant="ghost"
                                                className={`flex-1 h-8 rounded-lg text-[10px] font-bold ${selfieStatus === "rejected" ? "bg-red-100 text-red-600" : "text-slate-400 hover:text-red-500"}`}
                                                onClick={async () => {
                                                  if (selfieStatus !== "rejected") {
                                                    try {
                                                      await apiUpdateKyc(d.id, { status: "rejected" });
                                                      setApiFetchedKyc((prev) =>
                                                        prev.map((x) => (x.id === d.id ? Object.assign({}, x, { status: "rejected" as const }) : x))
                                                      );
                                                      toast.success("Selfie rejected", { description: "Selfie verification rejected." });
                                                    } catch {
                                                      toast.error("Failed to reject");
                                                    }
                                                  }
                                                }}
                                              >
                                                {selfieStatus === "rejected" ? "Rejected" : "Reject"}
                                              </Button>
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              ) : (
                                <p className="text-sm font-bold text-slate-400">No KYC selfie uploaded yet. User will capture during KYC in the app.</p>
                              )}
                            </div>
                          </div>
                      </div>
                    </motion.div>
                  )}

                  {activeTab === "facilities" && (
                    <motion.div key="facilities" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-10">
                       <Card className="border-none shadow-sm rounded-lg bg-white p-8">
                          <div className="flex flex-wrap items-center justify-between gap-8">
                             <div className="flex items-center gap-6">
                                <Avatar className="w-16 h-16 rounded-lg border-4 border-slate-50 shadow-sm">
                                   <AvatarImage src={selectedUser.avatar} />
                                   <AvatarFallback className="bg-emerald-500 text-white font-black">{selectedUser.name.charAt(0)}</AvatarFallback>
                                </Avatar>
                                <div>
                                   <h3 className="text-xl font-black text-slate-900 tracking-tight">{selectedUser.name}</h3>
                                   <div className="flex items-center gap-3 mt-1">
                                      <Badge className="bg-slate-900 text-white border-none font-black text-[9px] uppercase tracking-widest px-2 h-5">{selectedUser.id}</Badge>
                                      <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1">
                                         <ShieldCheck className="w-3 h-3 text-emerald-500" /> {selectedUser.kycStatus}
                                      </span>
                                   </div>
                                </div>
                             </div>
                             <div className="flex items-center gap-10">
                                <div className="text-center">
                                   <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">User Role</p>
                                   <p className="text-sm font-black text-slate-900">{selectedUser.role}</p>
                                </div>
                                <div className="text-center border-l border-slate-100 pl-10">
                                   <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Country</p>
                                   <p className="text-sm font-black text-slate-900 flex items-center gap-2">{selectedUser.countryCode} {selectedUser.country}</p>
                                </div>
                             </div>
                          </div>
                       </Card>

                       {/* User addresses from app */}
                       <Card className="border-none shadow-sm rounded-lg bg-white dark:bg-slate-900 p-6">
                          <h3 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight mb-2">User details from app</h3>
                          <p className="text-xs text-muted-foreground mb-4">Addresses and facilities saved by this user in the app.</p>
                          {apiFetchedAddresses.length === 0 ? (
                            <p className="text-sm text-muted-foreground">No addresses saved in the app yet.</p>
                          ) : (
                            <div className="space-y-4">
                              {apiFetchedAddresses.map((addr) => (
                                <div key={addr.id} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 p-4">
                                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
                                    {(addr as { label?: string }).label && <div><span className="text-muted-foreground block text-xs font-medium mb-0.5">Label</span><span className="font-medium">{(addr as { label: string }).label}</span></div>}
                                    {(addr as { street?: string }).street && <div><span className="text-muted-foreground block text-xs font-medium mb-0.5">Street</span><span>{(addr as { street: string }).street}</span></div>}
                                    {(addr as { city?: string }).city && <div><span className="text-muted-foreground block text-xs font-medium mb-0.5">City</span><span>{(addr as { city: string }).city}</span></div>}
                                    {(addr as { state?: string }).state && <div><span className="text-muted-foreground block text-xs font-medium mb-0.5">State</span><span>{(addr as { state: string }).state}</span></div>}
                                    {(addr as { postalCode?: string }).postalCode && <div><span className="text-muted-foreground block text-xs font-medium mb-0.5">Postal code</span><span>{(addr as { postalCode: string }).postalCode}</span></div>}
                                    {(addr as { country?: string }).country && <div><span className="text-muted-foreground block text-xs font-medium mb-0.5">Country</span><span>{(addr as { country: string }).country}</span></div>}
                                    {(addr as { phone?: string }).phone && <div><span className="text-muted-foreground block text-xs font-medium mb-0.5">Phone</span><span>{(addr as { phone: string }).phone}</span></div>}
                                    {(addr as { email?: string }).email && <div><span className="text-muted-foreground block text-xs font-medium mb-0.5">Email</span><span>{(addr as { email: string }).email}</span></div>}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                       </Card>

                    </motion.div>
                  )}

                  {activeTab === "orders" && (
                    <motion.div key="orders" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-10">
                       {orderView === "list" ? (
                         <Card className="border-none shadow-sm rounded-lg bg-white overflow-hidden">
                            <p className="text-xs text-muted-foreground px-6 py-3 border-b border-slate-100 dark:border-slate-800">
                              {selectedRegistryUser ? `Orders for ${selectedRegistryUser.name} (buy + sell)` : "Orders"}
                            </p>
                            <Table>
                               <TableHeader className="bg-slate-50/50">
                                  <TableRow className="border-none">
                                     <TableHead className="px-10 py-6 text-[11px] font-black uppercase tracking-widest text-slate-400">Type</TableHead>
                                     <TableHead className="px-10 py-6 text-[11px] font-black uppercase tracking-widest text-slate-400">Order ID</TableHead>
                                     <TableHead className="py-6 text-[11px] font-black uppercase tracking-widest text-slate-400">Mineral</TableHead>
                                     <TableHead className="py-6 text-[11px] font-black uppercase tracking-widest text-slate-400">Quantity</TableHead>
                                     <TableHead className="py-6 text-[11px] font-black uppercase tracking-widest text-slate-400">Delivery Node</TableHead>
                                     <TableHead className="py-6 text-[11px] font-black uppercase tracking-widest text-slate-400">Estimate</TableHead>
                                     <TableHead className="py-6 text-[11px] font-black uppercase tracking-widest text-slate-400">Status</TableHead>
                                     <TableHead className="text-right px-10 py-6 text-[11px] font-black uppercase tracking-widest text-slate-400">Date</TableHead>
                                  </TableRow>
                               </TableHeader>
                               <TableBody>
                                  {(() => {
                                    const allOrders = [...state.buyOrders, ...state.sellOrders];
                                    const userOrders = selectedRegistryUser ? allOrders.filter((o) => o.userId === selectedRegistryUser.id) : allOrders;
                                    if (userOrders.length === 0) return <TableRow><TableCell colSpan={8} className="py-12 text-center text-muted-foreground">No orders for this user yet.</TableCell></TableRow>;
                                    return userOrders.map((order) => (
                                    <TableRow key={order.id} className="border-slate-50 hover:bg-slate-50 cursor-pointer" onClick={() => { setSelectedOrder(order); setOrderView("detail"); }}>
                                       <TableCell className="px-10 py-6"><Badge variant="outline" className="text-[10px] font-bold">{order.type}</Badge></TableCell>
                                       <TableCell className="px-10 py-6 font-black text-sm text-[emerald-600]">{order.id}</TableCell>
                                       <TableCell className="py-6 font-bold text-slate-900">{order.mineral}</TableCell>
                                       <TableCell className="py-6 font-bold text-slate-500">{order.qty} {order.unit}</TableCell>
                                       <TableCell className="py-6 text-xs font-black text-slate-900">{order.facility.name}</TableCell>
                                       <TableCell className="py-6 font-black text-slate-900">{getBuyOrderPriceDisplay(order, state.minerals)}</TableCell>
                                       <TableCell className="py-6">
                                          <Badge className={`border-none font-black text-[9px] uppercase px-3 h-6 tracking-widest ${order.status === 'Completed' ? 'bg-emerald-500 text-white' : 'bg-slate-900 text-white'}`}>{order.status}</Badge>
                                       </TableCell>
                                       <TableCell className="text-right px-10 py-6 text-sm font-black text-slate-400">{order.createdAt}</TableCell>
                                    </TableRow>
                                  ));
                                  })()}
                               </TableBody>
                            </Table>
                         </Card>
                       ) : (
                         <div className="space-y-10">
                            <button onClick={() => setOrderView("list")} className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 hover:text-emerald-500 transition-colors">
                               <ArrowLeft className="w-4 h-4" /> Back to Order Registry
                            </button>
                            <Card className="border-none shadow-sm rounded-lg bg-white p-12 space-y-12">
                               <div className="flex items-center justify-between border-b border-slate-50 pb-8">
                                  <h3 className="text-2xl font-bold text-slate-900">Order #{selectedOrder?.id}</h3>
                                  <Badge className="bg-slate-900 text-white font-black text-[11px] uppercase h-8 px-5 tracking-widest">{selectedOrder?.createdAt}</Badge>
                               </div>
                               <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
                                  <div className="space-y-6">
                                     <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Mineral Asset</p>
                                     <p className="text-2xl font-black text-slate-900">{selectedOrder?.mineral}</p>
                                     <p className="text-sm font-bold text-slate-500">{selectedOrder?.description}</p>
                                     <p className="text-2xl font-bold text-slate-900 tracking-tighter">{selectedOrder?.qty} <span className="text-sm font-bold text-slate-400 uppercase">{selectedOrder?.unit}</span></p>
                                  </div>
                                  <div className="bg-slate-50 rounded-lg p-8 space-y-4">
                                     <p className="text-[11px] font-black text-emerald-600 uppercase tracking-widest">AI Market Estimation</p>
                                     <h4 className="text-4xl font-black text-slate-900 tracking-tighter">{selectedOrder ? getBuyOrderPriceDisplay(selectedOrder, state.minerals) : "—"} <span className="text-base text-slate-400 uppercase font-bold">{selectedOrder?.currency}</span></h4>
                                  </div>
                               </div>
                               <div className="pt-10 border-t border-slate-50">
                                  <OrderStepFlow steps={selectedOrder?.flowSteps || []} />
                               </div>

                               {/* Sent to user (transport link, QR/bank details, etc.) — dashboard → app */}
                               {(selectedOrder?.sentToUser && selectedOrder.sentToUser.length > 0) && (
                                 <div className="pt-10 border-t border-slate-50">
                                   <h4 className="text-xs font-medium text-muted-foreground mb-3 flex items-center gap-2">
                                     <Link className="w-4 h-4 text-emerald-500" /> Links & details sent to user (via app)
                                   </h4>
                                   <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                     {selectedOrder.sentToUser.map((item, idx) => (
                                       <div key={idx} className="p-4 rounded-2xl border border-slate-100 bg-slate-50/50 flex items-start gap-3">
                                         <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                                           {item.type === "transport_link" ? <Truck className="w-5 h-5" /> : item.type === "testing_certificate" || item.type === "lab_report" ? <FileCheck className="w-5 h-5" /> : <CreditCard className="w-5 h-5" />}
                                         </div>
                                         <div className="min-w-0">
                                           <p className="text-sm font-black text-slate-900">{item.label}</p>
                                           <p className="text-[10px] font-bold text-slate-500 mt-0.5">{item.date} • {item.channel}</p>
                                           {item.detail && <p className="text-xs font-bold text-slate-600 mt-1">{item.detail}</p>}
                                         </div>
                                       </div>
                                     ))}
                                   </div>
                                 </div>
                               )}

                               {/* Communication log (dashboard activity) */}
                               <div className="pt-10 border-t border-slate-50">
                                 <h4 className="text-xs font-medium text-muted-foreground mb-3 flex items-center gap-2">
                                   <MessageSquare className="w-4 h-4 text-slate-400" /> Activity log
                                 </h4>
                                 <div className="space-y-3 max-h-48 overflow-y-auto">
                                   {selectedOrder?.commLog.map((log, idx) => (
                                     <div key={idx} className="flex items-start gap-3 py-2 border-b border-slate-50 last:border-0">
                                       <Clock className="w-3.5 h-3.5 text-slate-300 mt-0.5 shrink-0" />
                                       <div>
                                         <p className="text-xs font-black text-slate-900">{log.event}</p>
                                         <p className="text-[10px] font-bold text-slate-400">{log.date} {log.admin !== "System" ? `• ${log.admin}` : ""}</p>
                                         {log.note && <p className="text-[10px] font-bold text-slate-500 mt-0.5">{log.note}</p>}
                                       </div>
                                     </div>
                                   ))}
                                 </div>
                               </div>
                            </Card>
                         </div>
                       )}
                    </motion.div>
                  )}

                  {activeTab === "financial" && (
                    <motion.div key="financial" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-10">
                       {/* Payment Methods / Linked Accounts (same as app profile) */}
                       <Card className="border-none shadow-sm rounded-lg bg-white p-8">
                          <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1">Payment Methods</h3>
                          <p className="text-xs text-muted-foreground mb-4">Linked Accounts — synced from app profile. Used for payouts and settlement.</p>
                          <div className="space-y-4">
                             {paymentMethods.length === 0 ? (
                               <p className="text-sm text-muted-foreground py-6 text-center">No payment methods linked for this user.</p>
                             ) : (
                               paymentMethods.map((pm) => (
                                 <UserPaymentMethodRow
                                   key={pm.id}
                                   pm={pm}
                                   onRemove={() => handleRemovePaymentMethod(pm.id)}
                                 />
                               ))
                             )}
                          </div>
                       </Card>

                       <Card className="border-none shadow-sm rounded-lg bg-white overflow-hidden">
                          <CardHeader className="p-8 border-b border-slate-50">
                             <CardTitle className="text-lg font-bold text-slate-900 dark:text-white">Transaction History</CardTitle>
                             <CardDescription className="text-xs text-muted-foreground">Settlements linked to this user&apos;s orders — Buy and Sell shown separately</CardDescription>
                          </CardHeader>
                          <CardContent className="p-0">
                            {(() => {
                              const userTransactions = selectedRegistryUser
                                ? state.transactions.filter((tx) => tx.userId === selectedRegistryUser.id)
                                : [];
                              const buyTx = userTransactions.filter((tx) => (tx.orderType || "Buy") === "Buy");
                              const sellTx = userTransactions.filter((tx) => tx.orderType === "Sell");
                              const renderTxTable = (transactions: typeof userTransactions, title: string, emptyMessage: string) => (
                                <div className="border-b border-slate-50 last:border-b-0">
                                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest px-10 py-4 bg-slate-50/50 border-b border-slate-100">{title}</p>
                                  <Table>
                                    <TableHeader className="bg-slate-50/50">
                                      <TableRow className="border-none">
                                        <TableHead className="px-10 py-6 text-[11px] font-black uppercase tracking-widest text-slate-400">Transaction ID</TableHead>
                                        <TableHead className="py-6 text-[11px] font-black uppercase tracking-widest text-slate-400">Order ID</TableHead>
                                        <TableHead className="py-6 text-[11px] font-black uppercase tracking-widest text-slate-400">Mineral</TableHead>
                                        {!hidePriceAmounts() && (
                                          <TableHead className="py-6 text-[11px] font-black uppercase tracking-widest text-slate-400">Final Amount</TableHead>
                                        )}
                                        <TableHead className="py-6 text-[11px] font-black uppercase tracking-widest text-slate-400">Method</TableHead>
                                        <TableHead className="py-6 text-[11px] font-black uppercase tracking-widest text-slate-400">Status</TableHead>
                                        <TableHead className="text-right px-10 py-6 text-[11px] font-black uppercase tracking-widest text-slate-400">Settlement Date</TableHead>
                                      </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                      {transactions.length === 0 ? (
                                        <TableRow>
                                          <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                                            {emptyMessage}
                                          </TableCell>
                                        </TableRow>
                                      ) : (
                                        transactions.map((tx) => (
                                          <TableRow key={tx.id} className="border-slate-50 hover:bg-slate-50 cursor-pointer" onClick={() => { setSelectedTx(tx); setIsTxDrawerOpen(true); }}>
                                            <TableCell className="px-10 py-7 font-black text-sm">{tx.id}</TableCell>
                                            <TableCell className="py-7 font-black text-sm text-[emerald-600]">{tx.orderId}</TableCell>
                                            <TableCell className="py-7 font-bold text-slate-900">{tx.mineral}</TableCell>
                                            {!hidePriceAmounts() && (
                                              <TableCell className="py-7 font-black text-lg text-slate-900">{tx.finalAmount}</TableCell>
                                            )}
                                            <TableCell className="py-7 font-black text-xs text-slate-600 uppercase tracking-widest">{tx.method}</TableCell>
                                            <TableCell className="py-7">
                                              <Badge className={`border-none font-black text-[9px] uppercase px-3 h-6 tracking-widest ${tx.status === "Completed" ? "bg-emerald-500 text-white" : "bg-amber-500 text-white"}`}>{tx.status}</Badge>
                                            </TableCell>
                                            <TableCell className="text-right px-10 py-7 text-sm font-black text-slate-400">{tx.date}</TableCell>
                                          </TableRow>
                                        ))
                                      )}
                                    </TableBody>
                                  </Table>
                                </div>
                              );
                              return (
                                <>
                                  {renderTxTable(buyTx, "Buy transactions", "No buy transactions for this user.")}
                                  {renderTxTable(sellTx, "Sell transactions", "No sell transactions for this user.")}
                                </>
                              );
                            })()}
                          </CardContent>
                       </Card>
                    </motion.div>
                  )}

                  {activeTab === "videochat" && (
                    <motion.div key="videochat" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-8">
                      <Card className="border-none shadow-sm p-6">
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                          <div>
                            <h4 className="text-base font-semibold text-slate-900 dark:text-white">Video call / chat</h4>
                            <p className="text-sm text-muted-foreground mt-1">Links sent to this user (WhatsApp, Google Meet, Zoom, etc.). Sent via app notification or email. All videos are recorded in their user data.</p>
                          </div>
                          <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 gap-2" onClick={() => setVideoCallDialogOpen(true)}>
                            <Video className="w-4 h-4" />
                            Send video call link
                          </Button>
                        </div>
                        {(userDetails.videoCalls?.length ?? 0) === 0 ? (
                          <div className="py-12 text-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/50">
                            <Video className="h-12 w-12 mx-auto text-slate-400 dark:text-slate-500 mb-3" />
                            <p className="text-sm text-muted-foreground mb-2">No video calls recorded for this user yet.</p>
                            <p className="text-xs text-muted-foreground mb-4">Send a link via app notification or email to start.</p>
                            <Button size="sm" variant="outline" onClick={() => setVideoCallDialogOpen(true)}>Send video call link</Button>
                          </div>
                        ) : (
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="text-xs font-medium text-muted-foreground">Platform</TableHead>
                                <TableHead className="text-xs font-medium text-muted-foreground">Link</TableHead>
                                <TableHead className="text-xs font-medium text-muted-foreground">Sent via</TableHead>
                                <TableHead className="text-xs font-medium text-muted-foreground">Date</TableHead>
                                <TableHead className="text-xs font-medium text-muted-foreground">Recording</TableHead>
                                <TableHead className="text-xs font-medium text-muted-foreground">Note</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {(userDetails.videoCalls ?? []).map((vc) => (
                                <TableRow key={vc.id}>
                                  <TableCell><Badge variant="outline" className="text-xs">{vc.platform}</Badge></TableCell>
                                  <TableCell className="max-w-[200px]">
                                    <a href={vc.link} target="_blank" rel="noopener noreferrer" className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline truncate block">{vc.link}</a>
                                  </TableCell>
                                  <TableCell className="text-xs">{vc.sentVia === "app" ? "App notification" : "Email"}</TableCell>
                                  <TableCell className="text-xs text-muted-foreground">{vc.sentAt}</TableCell>
                                  <TableCell className="text-xs">
                                    {vc.recordingUrl ? (
                                      <a href={vc.recordingUrl} target="_blank" rel="noopener noreferrer" className="text-emerald-600 dark:text-emerald-400 hover:underline">View recording</a>
                                    ) : (
                                      <span className="text-muted-foreground">—</span>
                                    )}
                                  </TableCell>
                                  <TableCell className="text-xs text-muted-foreground max-w-[180px]">{vc.note ?? "—"}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        )}
                      </Card>
                    </motion.div>
                  )}

                  {activeTab === "notes" && (
                    <motion.div key="notes" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-12">
<div className="w-full max-w-[800px] mx-auto space-y-8">
                          {selectedEvent ? (
                            /* Chat history / event detail page */
                            <div className="space-y-6">
                              <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-emerald-600 -ml-2 gap-2" onClick={() => setSelectedEvent(null)}>
                                <ArrowLeft className="w-4 h-4" />
                                Back to activity
                              </Button>
                              <Card className="border-none shadow-sm rounded-lg bg-white p-8 relative overflow-hidden">
                                <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500 opacity-40" />
                                <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                                  <Badge className={`font-black text-[8px] uppercase tracking-[0.2em] px-3 h-6 border-none ${selectedEvent.type === "Admin" ? "bg-amber-500 text-white" : "bg-emerald-500 text-white"}`}>{selectedEvent.type}</Badge>
                                  <span className="text-[10px] font-black text-slate-300 uppercase tracking-widest flex items-center gap-2"><Clock className="w-3 h-3" /> {selectedEvent.date} • {selectedEvent.time}</span>
                                </div>
                                <h2 className="text-2xl font-black text-slate-900 tracking-tight mb-2">{selectedEvent.title}</h2>
                                <p className="text-sm font-bold text-slate-500 leading-relaxed italic mb-6">"{selectedEvent.description}"</p>
                                <p className="text-xs text-muted-foreground mb-6">Source: {selectedEvent.source}</p>
                                {selectedEvent.metadata?.fullDetails && (
                                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 p-4 mb-6">
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Full details</p>
                                    <p className="text-sm text-slate-700 dark:text-slate-300">{selectedEvent.metadata.fullDetails}</p>
                                  </div>
                                )}
                                <div className="border-t border-slate-100 dark:border-slate-800 pt-6">
                                  <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4">Chat history / internal notes</h4>
                                  {(selectedEvent.notes?.length ?? 0) === 0 ? (
                                    <p className="text-sm text-muted-foreground">No internal notes for this event.</p>
                                  ) : (
                                    <div className="space-y-4">
                                      {selectedEvent.notes!.map((n, i) => (
                                        <div key={i} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/50 p-4">
                                          <div className="flex flex-wrap items-center gap-2 mb-2">
                                            <span className="font-semibold text-sm text-slate-900 dark:text-white">{n.admin}</span>
                                            <span className="text-xs text-muted-foreground">{n.timestamp}</span>
                                          </div>
                                          <p className="text-sm text-slate-600 dark:text-slate-400">{n.text}</p>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </Card>
                            </div>
                          ) : (
                          userDetails.activityLog.map((event) => (
                            <Card
                              key={event.id}
                              role="button"
                              tabIndex={0}
                              className="border-none shadow-sm rounded-lg bg-white p-8 relative overflow-hidden group cursor-pointer hover:ring-2 hover:ring-emerald-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 transition-shadow"
                              onClick={() => setSelectedEvent(event)}
                              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelectedEvent(event); } }}
                            >
                               <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500 opacity-40" />
                               <div className="flex items-center justify-between mb-6">
                                  <Badge className={`font-black text-[8px] uppercase tracking-[0.2em] px-3 h-6 border-none ${event.type === 'Admin' ? 'bg-amber-500 text-white' : 'bg-emerald-500 text-white'}`}>{event.type}</Badge>
                                  <span className="text-[10px] font-black text-slate-300 uppercase tracking-widest flex items-center gap-2"><Clock className="w-3 h-3" /> {event.date} • {event.time}</span>
                               </div>
                               <div className="space-y-2">
                                  <h4 className="text-xl font-black text-slate-900 tracking-tight leading-none mb-2">{event.title}</h4>
                                  <p className="text-sm font-bold text-slate-500 leading-relaxed italic">“{event.description}”</p>
                               </div>
                               <div className="pt-6 mt-6 border-t border-slate-50 flex items-center justify-between">
                                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Source: {event.source}</span>
                                  <Button variant="ghost" className="h-8 px-4 text-[9px] font-black uppercase text-slate-400 hover:text-emerald-600 transition-colors" onClick={(e) => { e.stopPropagation(); setSelectedEvent(event); }}>Details <ChevronRight className="w-3 h-3 ml-1" /></Button>
                               </div>
                            </Card>
                          )))}
                       </div>
                    </motion.div>
                  )}

                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Sheet open={isTxDrawerOpen} onOpenChange={setIsTxDrawerOpen}>
         <SheetContent className="sm:max-w-[800px] border-none shadow-sm p-0 bg-white">
            {selectedTx && (
               <div className="h-full flex flex-col">
                  <div className="bg-slate-900 p-12 text-white">
                     <SheetHeader className="space-y-4">
                        <div className="flex items-center justify-between">
                           <Badge className="bg-emerald-500 text-white border-none font-black text-[10px] uppercase h-7 px-4 tracking-widest">Financial Audit</Badge>
                           <SheetClose className="text-white/40 hover:text-white transition-colors"><X className="w-6 h-6" /></SheetClose>
                        </div>
                        <SheetTitle className="text-4xl font-black text-white tracking-tight leading-none">Settlement Details</SheetTitle>
                        <SheetDescription className="text-emerald-400 font-bold uppercase text-[11px] tracking-[0.2em]">{selectedTx.id} • Linked to {selectedTx.orderId}</SheetDescription>
                     </SheetHeader>
                  </div>
                  <div className="flex-1 overflow-y-auto p-12 space-y-12 no-scrollbar">
                     <div className="grid grid-cols-2 gap-10">
                        <div className="space-y-1">
                           <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Type</p>
                           <p className="text-lg font-black text-slate-900">{selectedTx.orderType} Settlement</p>
                        </div>
                        <div className="space-y-1">
                           <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</p>
                           <StatusBadge status={selectedTx.status} />
                        </div>
                     </div>
                     {!hidePriceAmounts() && (
                       <div className="space-y-6">
                          <p className="text-[11px] font-black text-slate-400 uppercase tracking-[0.2em] border-b border-slate-50 pb-4">Financial Breakdown</p>
                          <Card className="border-none bg-slate-50 rounded-lg p-8 space-y-6">
                             <div className="flex justify-between items-center"><span className="text-xs font-black text-slate-400 uppercase">AI Estimate</span><span className="text-sm font-black text-slate-600">{selectedTx.aiEstimate}</span></div>
                             <div className="flex justify-between items-center pt-6 border-t border-slate-200/50"><span className="text-xs font-black text-slate-400 uppercase">Final Confirmed</span><span className="text-xl font-black text-slate-900">{selectedTx.finalAmount}</span></div>
                             <div className="flex justify-between items-center"><span className="text-xs font-black text-slate-400 uppercase">Service Fee</span><span className="text-sm font-black text-red-500">-{selectedTx.serviceFee}</span></div>
                             <div className="flex justify-between items-center pt-6 border-t-2 border-slate-900/10"><span className="text-xs font-black text-slate-900 uppercase">Net Settlement</span><span className="text-2xl font-black text-emerald-600">{selectedTx.netAmount} <span className="text-xs text-slate-400 uppercase font-black">{selectedTx.currency}</span></span></div>
                          </Card>
                       </div>
                     )}
                     {selectedTx.paymentDetails && (selectedTx.paymentDetails.accountName || selectedTx.paymentDetails.bankName || selectedTx.paymentDetails.maskedAccount || selectedTx.paymentDetails.reference || selectedTx.paymentDetails.network || selectedTx.paymentDetails.hash) && (
                       <div className="space-y-6">
                         <p className="text-[11px] font-black text-slate-400 uppercase tracking-[0.2em] border-b border-slate-50 pb-4">Payment details</p>
                         <Card className="border-none bg-slate-50 rounded-lg p-8 space-y-4">
                           {selectedTx.paymentDetails.accountName && <div className="flex justify-between"><span className="text-xs font-black text-slate-400 uppercase">Account name</span><span className="text-sm font-black text-slate-900">{selectedTx.paymentDetails.accountName}</span></div>}
                           {selectedTx.paymentDetails.bankName && <div className="flex justify-between"><span className="text-xs font-black text-slate-400 uppercase">Bank</span><span className="text-sm font-black text-slate-900">{selectedTx.paymentDetails.bankName}</span></div>}
                           {selectedTx.paymentDetails.maskedAccount && <div className="flex justify-between"><span className="text-xs font-black text-slate-400 uppercase">Account</span><span className="text-sm font-mono font-black text-slate-900">{selectedTx.paymentDetails.maskedAccount}</span></div>}
                           {selectedTx.paymentDetails.reference && <div className="flex justify-between"><span className="text-xs font-black text-slate-400 uppercase">Reference</span><span className="text-sm font-mono font-black text-slate-900">{selectedTx.paymentDetails.reference}</span></div>}
                           {selectedTx.paymentDetails.network && <div className="flex justify-between"><span className="text-xs font-black text-slate-400 uppercase">Network</span><span className="text-sm font-black text-slate-900">{selectedTx.paymentDetails.network}</span></div>}
                           {selectedTx.paymentDetails.hash && <div className="flex justify-between gap-4"><span className="text-xs font-black text-slate-400 uppercase shrink-0">Tx hash</span><span className="text-xs font-mono font-bold text-slate-600 break-all text-right">{selectedTx.paymentDetails.hash}</span></div>}
                         </Card>
                       </div>
                     )}
                  </div>
               </div>
            )}
         </SheetContent>
      </Sheet>

      <Dialog open={isAddFacilityOpen} onOpenChange={setIsAddFacilityOpen}>
        <DialogContent className="sm:max-w-md max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Register facility</DialogTitle>
            <DialogDescription>Add a new institutional address. This will sync to the user&apos;s app profile.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4 overflow-y-auto overflow-x-hidden flex-1 min-h-0 pr-1">
            <div className="grid gap-2">
              <Label htmlFor="fac-name">Institutional entity name</Label>
              <Input id="fac-name" value={newFacility.name} onChange={(e) => setNewFacility((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Alpha Mining Ltd." />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="fac-street">Street name and number</Label>
              <Input id="fac-street" value={newFacility.street} onChange={(e) => setNewFacility((f) => ({ ...f, street: e.target.value }))} placeholder="Enter street" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="fac-city">City</Label>
                <Input id="fac-city" value={newFacility.city} onChange={(e) => setNewFacility((f) => ({ ...f, city: e.target.value }))} placeholder="City" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="fac-state">State / Region</Label>
                <Input id="fac-state" value={newFacility.state} onChange={(e) => setNewFacility((f) => ({ ...f, state: e.target.value }))} placeholder="State" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="fac-zip">Postal code</Label>
                <Input id="fac-zip" value={newFacility.postalCode} onChange={(e) => setNewFacility((f) => ({ ...f, postalCode: e.target.value }))} placeholder="e.g. 8001" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="fac-country">Country</Label>
                <Input id="fac-country" value={newFacility.country} onChange={(e) => setNewFacility((f) => ({ ...f, country: e.target.value }))} placeholder="Country" />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="fac-phone">Contact phone</Label>
              <Input id="fac-phone" value={newFacility.phone} onChange={(e) => setNewFacility((f) => ({ ...f, phone: e.target.value }))} placeholder="+1 234 567 8900" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="fac-email">Contact email</Label>
              <Input id="fac-email" type="email" value={newFacility.email} onChange={(e) => setNewFacility((f) => ({ ...f, email: e.target.value }))} placeholder="logistics@company.com" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="fac-permit">Permit / license number</Label>
              <Input id="fac-permit" value={newFacility.permitNumber} onChange={(e) => setNewFacility((f) => ({ ...f, permitNumber: e.target.value }))} placeholder="Optional" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddFacilityOpen(false)}>Cancel</Button>
            <Button onClick={handleAddFacility} className="bg-emerald-600 hover:bg-emerald-700">Register facility</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={videoCallDialogOpen} onOpenChange={(open) => { setVideoCallDialogOpen(open); if (!open) { setVideoCallLink(""); setVideoCallNote(""); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Send video call link</DialogTitle>
            <DialogDescription>Send a WhatsApp, Google Meet, Zoom or other link to this user. Delivered via app notification or email. Recorded in their user data.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Platform</Label>
              <Select value={videoCallPlatform} onValueChange={(v) => setVideoCallPlatform(v as VideoCallEntry["platform"])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="WhatsApp">WhatsApp</SelectItem>
                  <SelectItem value="Google Meet">Google Meet</SelectItem>
                  <SelectItem value="Zoom">Zoom</SelectItem>
                  <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="vc-link">Link (meeting or chat URL) *</Label>
              <Input id="vc-link" value={videoCallLink} onChange={(e) => setVideoCallLink(e.target.value)} placeholder="https://meet.google.com/... or https://wa.me/..." />
            </div>
            <div className="grid gap-2">
              <Label>Send via</Label>
              <Select value={videoCallSentVia} onValueChange={(v) => setVideoCallSentVia(v as "app" | "email")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="app">App notification</SelectItem>
                  <SelectItem value="email">Email</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="vc-note">Note (optional)</Label>
              <Input id="vc-note" value={videoCallNote} onChange={(e) => setVideoCallNote(e.target.value)} placeholder="e.g. KYC verification call" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVideoCallDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSendVideoCallLink} className="bg-emerald-600 hover:bg-emerald-700">Send link</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={rejectKycDialogOpen} onOpenChange={(open) => { setRejectKycDialogOpen(open); if (!open) setRejectKycReason(""); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject KYC</DialogTitle>
            <DialogDescription>Specify the grounds for rejection. The user can re-submit documents from the app after addressing the issue.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Reason for rejection (required)</Label>
              <Input
                placeholder="e.g. Document expired, face not visible, wrong document type"
                value={rejectKycReason}
                onChange={(e) => setRejectKycReason(e.target.value)}
                className="min-h-[80px]"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setRejectKycDialogOpen(false); setRejectKycReason(""); }}>Cancel</Button>
            <Button className="bg-red-600 hover:bg-red-700" onClick={handleRejectKyc} disabled={!rejectKycReason.trim()}>Reject KYC</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={kycRequestDocDialogOpen} onOpenChange={(open) => { setKycRequestDocDialogOpen(open); if (!open) setKycRequestDocMessage(""); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Request Document</DialogTitle>
            <DialogDescription>Send a request for additional KYC document(s). Choose app notification, email, or both.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Message to user (required)</Label>
              <Input
                placeholder="e.g. Please upload a clear copy of your national ID front and back."
                value={kycRequestDocMessage}
                onChange={(e) => setKycRequestDocMessage(e.target.value)}
                className="min-h-[80px]"
              />
            </div>
            <div className="grid gap-2">
              <Label>Send via</Label>
              <Select value={kycRequestSentVia} onValueChange={(v) => setKycRequestSentVia(v as "app" | "email" | "both")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="app">App notification</SelectItem>
                  <SelectItem value="email">Email</SelectItem>
                  <SelectItem value="both">App notification and email</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setKycRequestDocDialogOpen(false); setKycRequestDocMessage(""); }}>Cancel</Button>
            <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={() => void handleKycRequestDocument()} disabled={!kycRequestDocMessage.trim()}>Send request</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={contactDialogOpen} onOpenChange={setContactDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Contact user</DialogTitle>
            <DialogDescription>Send a message to {selectedRegistryUser?.name ?? "this user"} via app notification or email.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Subject</Label>
              <Input value={contactTitle} onChange={(e) => setContactTitle(e.target.value)} placeholder="Message from Mineral Bridge" />
            </div>
            <div className="grid gap-2">
              <Label>Message</Label>
              <Textarea value={contactBody} onChange={(e) => setContactBody(e.target.value)} placeholder="Your message to the user…" rows={4} className="resize-none" />
            </div>
            <div className="grid gap-2">
              <Label>Send via</Label>
              <Select value={contactChannel} onValueChange={(v) => setContactChannel(v as "app" | "email")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="app">App notification</SelectItem>
                  <SelectItem value="email">Email</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setContactDialogOpen(false)} disabled={contactSending}>
              Cancel
            </Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700"
              onClick={() => void handleSendContactUser()}
              disabled={contactSending || !contactTitle.trim() || !contactBody.trim()}
            >
              {contactSending ? "Sending…" : "Send"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={docRequestDialogOpen} onOpenChange={(open) => { setDocRequestDialogOpen(open); if (!open) setDocRequestMessage(""); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Send document request</DialogTitle>
            <DialogDescription>Request a document from this artisanal user after they enter the homepage. You send the request to the user via the app (they receive it in the app) or by email. The request is recorded in the dashboard.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Document type</Label>
              <Select value={docRequestType} onValueChange={(v) => setDocRequestType(v as ArtisanalDocumentRequest["documentType"])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Mining License">Mining License</SelectItem>
                  <SelectItem value="ASM Verification Bundle">ASM Verification Bundle</SelectItem>
                  <SelectItem value="Certified PPE Kit Receipt">Certified PPE Kit Receipt</SelectItem>
                  <SelectItem value="Equipment Receipt (Drill/Pump)">Equipment Receipt (Drill/Pump)</SelectItem>
                  <SelectItem value="Incident Report / Evidence">Incident Report / Evidence</SelectItem>
                  <SelectItem value="Safety Compliance Document">Safety Compliance Document</SelectItem>
                  <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="docreq-message">Message to user (optional)</Label>
              <Textarea id="docreq-message" value={docRequestMessage} onChange={(e) => setDocRequestMessage(e.target.value)} placeholder="e.g. Please upload a photo of your mining license." rows={3} className="resize-none" />
            </div>
            <div className="grid gap-2">
              <Label>Send via</Label>
              <Select value={docRequestSentVia} onValueChange={(v) => setDocRequestSentVia(v as "app" | "email")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="app">App notification (user receives in app)</SelectItem>
                  <SelectItem value="email">Email</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDocRequestDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSendDocumentRequest} className="bg-emerald-600 hover:bg-emerald-700">Send request</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedEvent && activeTab !== "notes"} onOpenChange={(open) => !open && setSelectedEvent(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{selectedEvent?.title}</DialogTitle>
            <DialogDescription>{selectedEvent?.description}</DialogDescription>
          </DialogHeader>
          {selectedEvent && (
            <div className="space-y-4 py-2">
              <p className="text-xs text-muted-foreground">Source: {selectedEvent.source} • {selectedEvent.date} {selectedEvent.time}</p>
              {selectedEvent.metadata?.fullDetails && (
                <div className="rounded-lg bg-muted/50 p-3 text-sm">{selectedEvent.metadata.fullDetails}</div>
              )}
              {selectedEvent.notes?.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">Internal notes</p>
                  {selectedEvent.notes.map((n, i) => (
                    <div key={i} className="rounded-lg border p-3 text-sm">
                      <span className="font-medium">{n.admin}</span> • <span className="text-muted-foreground">{n.timestamp}</span>
                      <p className="mt-1">{n.text}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedEvent(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={restrictDialogOpen} onOpenChange={setRestrictDialogOpen}>
        <AlertDialogContent>
          <AlertDialogTitle>
            {selectedRegistryUser &&
            (restrictedUserIds.has(selectedRegistryUser.id) || selectedRegistryUser.status === "Restricted")
              ? "Lift restriction"
              : "Restrict account"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {selectedRegistryUser &&
            (restrictedUserIds.has(selectedRegistryUser.id) || selectedRegistryUser.status === "Restricted")
              ? `${selectedUser.name} will be able to sign in and use the app again. Continue?`
              : `This will block ${selectedUser.name} from signing in and using the app until you lift the restriction. Continue?`}
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleRestrictAccount()}
              className={
                selectedRegistryUser &&
                (restrictedUserIds.has(selectedRegistryUser.id) || selectedRegistryUser.status === "Restricted")
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-amber-600 hover:bg-amber-700"
              }
            >
              {selectedRegistryUser &&
              (restrictedUserIds.has(selectedRegistryUser.id) || selectedRegistryUser.status === "Restricted")
                ? "Unrestrict"
                : "Restrict"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={suspendDialogOpen} onOpenChange={setSuspendDialogOpen}>
        <AlertDialogContent>
          <AlertDialogTitle>Suspend user</AlertDialogTitle>
          <AlertDialogDescription>
            This will suspend {selectedUser.name}. They will not be able to place orders or access full features until reinstated. Continue?
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleSuspendUser} className="bg-red-600 hover:bg-red-700">Suspend</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!facilityToRemove} onOpenChange={(open) => !open && setFacilityToRemove(null)}>
        <AlertDialogContent>
          <AlertDialogTitle>Remove facility</AlertDialogTitle>
          <AlertDialogDescription>
            Remove {facilityToRemove?.name} from the registry? This will sync to the app.
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={async () => {
                if (facilityToRemove) {
                  try {
                    await deleteFacility(facilityToRemove.id);
                    dispatch({ type: "REMOVE_FACILITY", payload: facilityToRemove.id });
                    if (selectedFacility?.id === facilityToRemove.id) setSelectedFacility(null);
                    toast.success("Facility removed", { description: facilityToRemove.name });
                    setFacilityToRemove(null);
                  } catch (err) {
                    toast.error("Failed to remove facility", { description: (err as Error).message });
                  }
                }
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!userToDelete} onOpenChange={(open) => !open && setUserToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogTitle>Delete user</AlertDialogTitle>
          <AlertDialogDescription>
            Permanently delete {userToDelete?.name} ({userToDelete?.id})? All user data (orders, transactions, KYC, addresses, etc.) will be removed from the database. This cannot be undone.
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={async () => {
                if (userToDelete) {
                  try {
                    await apiDeleteUser(userToDelete.id);
                    dispatch({ type: "REMOVE_REGISTRY_USER", payload: userToDelete.id });
                    if (selectedRegistryUser?.id === userToDelete.id) {
                      setSelectedUserId(null);
                      setView("list");
                    }
                    toast.success("User deleted", { description: `All data for ${userToDelete.name} has been removed from the database.` });
                    setUserToDelete(null);
                  } catch (err) {
                    toast.error("Failed to delete user", { description: (err as Error).message });
                  }
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
