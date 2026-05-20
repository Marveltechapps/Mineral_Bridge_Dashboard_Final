import React, { createContext, useContext, useReducer, useEffect, ReactNode } from "react";
import type { Mineral } from "../components/admin/minerals/types";
import { parseAvailabilityFromString, normalizeUnitForForm } from "../components/admin/minerals/types";
import type { MineralSubmission } from "../types/sellSubmissions";
import type { UserDetailSet } from "../types/userDetails";
import type { VideoCallEntry } from "../types/userDetails";
import type { VerificationLogEntry, KycVerificationResult } from "../types/verification";
import { isLoggedIn, fetchUsers, fetchAllOrders, fetchAllTransactions, normalizeLegacyTransactions, fetchPayouts, fetchCallbacks, fetchSupportRequests, fetchMinerals, fetchListings, fetchFacilities, fetchCallHistory, fetchArtisanalProfiles, fetchShipments, fetchAccessRequests, type ApiUser, type ApiOrder, type ApiTransaction, type ApiMineral, type ApiListing, type ApiFacility, type ApiCallHistoryEntry, type ApiCallback, type ApiSupportRequest, type ApiShipment, type ApiAccessRequest } from "../lib/dashboardApi";
import { useConfirmedPriceAuthority } from "../lib/pricingFlags";

// --- Shared types (Mineral Bridge dashboard) ---
/** Details submitted via app before entering (e.g. Request Access form). Shown in dashboard Pre-homepage card. */
export interface PreHomepageDetails {
  company?: string;
  requestedRole?: string;
  reasonOrNotes?: string;
  submittedAt: string;
}

export interface RegistryUserRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  country: string;
  flag: string;
  status: string;
  risk: string;
  ltv: string;
  lastActive: string;
  avatar: string;
  detailsVerifiedAt?: string;
  /** Data submitted in app pre-homepage flow (e.g. Request Access). Visible in user detail Overview. */
  preHomepageDetails?: PreHomepageDetails;
}

export interface AccessRequest {
  id: string;
  email: string;
  name: string;
  company: string;
  requestedRole: string;
  submittedAt: string;
  status: "pending" | "approved" | "rejected";
}

export interface SentToUser {
  type: "transport_link" | "qr_or_bank" | "sample_pickup_link" | "lc_credit" | "testing_certificate" | "lab_report";
  label: string;
  date: string;
  channel: string;
  detail?: string;
  /** e.g. "Wise (international)", "SWIFT", "Domestic bank" */
  paymentChannel?: string;
}

/** 3rd party logistics details per order/shipment ID (dashboard input → shown in app as link/QR). */
export interface LogisticsDetails {
  orderId: string;
  carrierName: string;
  trackingNumber: string;
  trackingUrl: string;
  /** Payload for QR code (e.g. same as trackingUrl or tracking number). */
  qrPayload: string;
  contactPhone: string;
  contactEmail: string;
  includeInsurance?: boolean;
  insuranceProvider?: string;
  insurancePolicyNumber?: string;
  insuredValue?: number;
  notes: string;
  /** Optional: shipping / logistics amount for Financial & Support reconciliation. */
  shippingAmount?: string;
  /** Optional: currency for shippingAmount (e.g. USD, EUR). */
  shippingCurrency?: string;
  /** Sell flow: estimated delivery date recorded in logistics edit. */
  estimatedDelivery?: string;
  /** Sell flow: collection date recorded in logistics edit. */
  collectionDate?: string;
  /** Sell flow: company/person that collected the mineral. */
  collectionCollectedBy?: string;
  /** Sell flow: collection location or address. */
  collectionLocation?: string;
  /** Sell flow: collection-specific notes. */
  collectionNotes?: string;
  /** Sell flow: transport cost from collection point. */
  transportCost?: string;
  /** Sell flow: platform fee recorded by admin. */
  platformFee?: string;
  updatedAt: string;
  /** Channels used to send tracking link to customer (app push, email). */
  sentVia?: ("app" | "email")[];
  /** Backend shipment id when persisted via API. */
  shipmentId?: string;
}

/** Status for 3rd party testing/certification shipment. */
export type PartnerThirdPartyStatus = "Pending" | "In transit" | "Delivered" | "Sample received at lab";

/** 3rd party details for Testing & Certification (submitted by users in the app; displayed in Partners → 3rd Party Details; admin can edit). */
export interface PartnerThirdPartyEntry {
  id: string;
  orderId: string;
  /** 3rd party company name (testing lab / certification body). */
  companyName?: string;
  trackingNumber: string;
  trackingUrl: string;
  /** When the user submitted (e.g. from app). */
  submittedAt?: string;
  contactPhone?: string;
  contactEmail?: string;
  /** Company details (address, registration, etc.). */
  companyDetails?: string;
  /** Document names or URLs uploaded by the user (from user side). */
  uploadedDocuments?: string[];
  status?: PartnerThirdPartyStatus;
  expectedDeliveryDate?: string;
  /** Actual delivered time (when status is Delivered or Sample received at lab). */
  deliveredAt?: string;
  /** Testing partner (e.g. SGS, Other). */
  testingPartner?: string;
  /** Paid amount (e.g. testing/shipping cost). */
  shippingAmount?: string;
  shippingCurrency?: string;
}

/** Testing status for active testing orders. */
export type TestingOrderTestingStatus = "Pending" | "In Progress" | "Completed" | "Failed" | "Re-test Required";
/** Certification status for active testing orders. */
export type TestingOrderCertificationStatus = "Not Issued" | "Issued" | "Rejected";
/** Payment status for testing fee. */
export type TestingOrderPaymentStatus = "Paid" | "Unpaid" | "Partial";

/** Active testing order (Testing & Certification screen). */
export interface ActiveTestingOrder {
  id: string;
  /** Basic */
  orderId: string;
  buyerSellerName: string;
  mineralType: string;
  quantity: string;
  testingPartner: string;
  /** Logistics */
  trackingNumber: string;
  courierCompany: string;
  shipmentStatus: string;
  expectedDeliveryDate: string;
  deliveredDate: string;
  /** Testing */
  sampleReceivedDate: string;
  testingStartDate: string;
  testingStatus: TestingOrderTestingStatus;
  certificationStatus: TestingOrderCertificationStatus;
  /** Financial */
  testingFee: string;
  paymentStatus: TestingOrderPaymentStatus;
  currency: string;
  /** Company details (for detail view) */
  labName: string;
  labRegistrationNumber: string;
  contactPerson: string;
  labPhone: string;
  labEmail: string;
  labAddress: string;
  /** Uploaded documents (for detail view) */
  assayRequest?: string;
  invoice?: string;
  labReportPdf?: string;
  certificatePdf?: string;
  complianceDocuments?: string;
}

/** Step-specific data when admin completes a flow step (e.g. final amount at Price Confirmed) */
export interface OrderFlowStepData {
  priceConfirmed?: { finalAmount: string; currency: string; confirmedAt: string; note?: string };
  paymentInitiated?: { method: string; reference?: string; initiatedAt: string; note?: string };
  orderCompleted?: { completedAt: string; note?: string };
  awaitingTeamContact?: { contactedAt?: string; note?: string };
  sampleTestRequired?: { completedAt?: string; note?: string };
}

/** Contact info captured at checkout (buy flow). */
export interface OrderContactInfo {
  name: string;
  email: string;
  phone: string;
  /** Company name (buy flow – shipping/buyer info). */
  companyName?: string;
  /** Tax ID / EIN (buy flow – shipping/buyer info). */
  taxIdEin?: string;
  /** Institutional buyer category (buy flow – e.g. Institutional Buyer, Large-Scale Buyer). */
  institutionalBuyerCategory?: string;
}

/** Order summary breakdown (buy flow: subtotal, tax, shipping, total). */
export interface OrderSummaryBreakdown {
  subtotal: string;
  /** Optional label for subtotal line (e.g. "Gold Bullion"). */
  subtotalLabel?: string;
  tax?: string;
  shippingCost: string;
  /** Platform fee amount (e.g. "$1,245.00"). */
  platformFee?: string;
  /** Platform fee percentage (e.g. 1). */
  platformFeePercent?: number;
  total: string;
  currency: string;
}

/** Structured delivery location from app (Step 2 – Logistics Details). */
export interface OrderDeliveryLocation {
  facilityName: string;
  streetAddress: string;
  city: string;
  stateRegion: string;
  postalCode: string;
  country: string;
  contactPhone?: string;
  email?: string;
}

export interface Order {
  id: string; /** MongoDB _id – use for API calls (PATCH, etc.) */
  orderId?: string; /** Human-readable ID (e.g. MB-ORDER-12345) – use for display */
  type: "Buy" | "Sell";
  mineral: string;
  description: string;
  qty: string;
  unit: string;
  facility: { name: string; address: string; country: string; contact: string };
  aiEstimatedAmount: string;
  currency: string;
  status: string;
  createdAt: string;
  /** ISO timestamp from API (for date filters). */
  createdAtIso?: string;
  flowSteps: { label: string; active: boolean; completed: boolean }[];
  flowStepData?: OrderFlowStepData;
  testingReqs?: { label: string; status: "Pending" | "Uploaded"; uploadedFileName?: string }[];
  /** Communication log: team contact (email/mobile), updates, etc. */
  commLog: { event: string; admin: string; date: string; note?: string; contactMethod?: "Email" | "Mobile" }[];
  sentToUser?: SentToUser[];
  userId?: string;
  /** Buy flow: full shipping address (ship to). */
  shippingAddress?: string;
  /** Buy flow: structured delivery location from app (Facility name, Street, City, State, Postal, Country, Contact, Email). */
  deliveryLocation?: OrderDeliveryLocation;
  /** Buy flow: delivery type – Direct Delivery or Secure Vault. */
  deliveryType?: "Direct Delivery" | "Secure Vault";
  /** Buy flow: estimated delivery date. */
  estimatedDeliveryDate?: string;
  /** Buy flow: payment method used (e.g. Credit Card, Bank Transfer). */
  paymentMethod?: string;
  /** Buy flow: dashboard-confirmed final amount string. */
  finalAmount?: string;
  /** Buy flow: saved price breakdown from Order progress. */
  priceBreakdown?: {
    subtotal?: number;
    tax?: number;
    transportCost?: number;
    insurance?: number;
    platformFee?: number;
    platformFeePercent?: number;
    totalDue?: number;
    savedAt?: string;
  };
  paymentReceivedAt?: string;
  paidAmount?: string;
  paidCurrency?: string;
  payerReference?: string;
  confirmationNote?: string;
  confirmedByAdmin?: string;
  confirmedAt?: string;
  logisticsConfirmedAt?: string;
  logisticsConfirmedBy?: string;
  trackingSentAt?: string;
  completedBy?: string;
  /** Sell flow: mineral type from app step 1 (e.g. Raw, Polished). */
  mineralType?: string;
  /** Sell flow: target institutional buyer category from app. */
  buyerCategory?: string;
  /** Sell flow: origin location from app step 1. */
  originLocation?: string;
  /** Sell flow: extraction date (ISO or display) from app step 1. */
  extractionDate?: string;
  /** Sell flow: DD/MM/YYYY label when ISO date not stored. */
  extractionYear?: string;
  /** Sell flow: photo URLs uploaded from app step 1. */
  sellPhotos?: string[];
  /** Buy flow: contact info at checkout. */
  contactInfo?: OrderContactInfo;
  /** Buy flow: order summary (subtotal, tax, shipping, platform fee, total). */
  orderSummary?: OrderSummaryBreakdown;
  /** Dashboard-confirmed final total (string, e.g. "$1,234.56"); source of truth when pricing authority mode is on. */
  confirmedPrice?: string;
  /** Buy flow: seller of the listing (e.g. Mining Group Ltd). */
  sellerName?: string;
  /** Buy flow: mineral form/type from app (e.g. Raw, Ore, Bar). */
  mineralForm?: string;
  /** Buy flow: institutional permit number from delivery form. */
  institutionalPermitNumber?: string;
  /** Buy flow: whether order is escrow protected (from app review step). */
  escrowProtected?: boolean;
  /** Buyer country (from registry user); used for international classification. */
  buyerCountry?: string;
  /** Seller/facility country; used for international classification. */
  sellerCountry?: string;
  /** Letter of credit reference (Transactions / Sell flow). */
  lcNumber?: string;
  /** Assigned 3rd party testing lab (e.g. SGS Mumbai). */
  testingLab?: string;
  /** Short testing result summary (e.g. "Purity: 98.2% | Weight: 502kg"). */
  testingResultSummary?: string;
  /** International: Incoterms (FOB, CIF, DAP, EXW, etc.). */
  incoterms?: string;
  /** International: Payment terms (T/T 30/70, D/P, D/A, CAD). */
  paymentTerms?: string;
  /** International: SWIFT/BIC of issuing bank. */
  swift?: string;
  /** Set when team marks contact as verified from Call history. */
  contactVerified?: boolean;
  contactVerifiedAt?: string;
  /** Sell flow: dashboard contact method (Call / Email / Chat). */
  contactMethod?: "Call" | "Email" | "Chat";
  /** Sell flow: notes from team contact step. */
  contactNotes?: string;
  /** Sell flow: logistics marked delivered on order detail. */
  logisticsDeliveredAt?: string;
  /** International: Export license reference (e.g. MB-EXP-GHA-5489). */
  exportLicense?: string;
  /** International: Correspondent/advising bank name or SWIFT. */
  correspondentBank?: string;
  /** International: Escrow status (Reserved, Pending Release, Released). */
  escrowStatus?: "Reserved" | "Pending Release" | "Released";
  /** 6-step flow: 1–3 for Buy (QR, Call, Reserve), 1–3 for Sell (Testing, LC, Release). */
  currentStep?: number;
  /** Sell flow: when our team contacted the seller (from app buy request). */
  teamContactedAt?: string;
  /** Sell flow: negotiation notes. */
  negotiationNotes?: string;
  /** Sell flow: place/location sent to testing team (where they go). */
  testingTeamPlace?: string;
  /** Sell flow: when testing report was received from team. */
  testingReportReceivedAt?: string;
  /** Sell flow: when LC was credited to customer account (after testing success). */
  lcCreditedAt?: string;
  /** Sell flow: when logistics details were sent (minerals to our place). */
  logisticsDetailsSentAt?: string;
  /** Sell flow: transaction shared with (testing_team, logistics, commercial). */
  transactionSharedWith?: string;
  /** Compliance: Sanctions screening result (Clear, Flagged, Pending). */
  sanctions?: string;
  /** Compliance: Dodd-Frank 1502 conflict minerals status (Cleared, DD Required, N/A, —). */
  conflictMinerals?: string;
  /** Order timeline (numeric flow steps + 3rd-party testing events). */
  timeline?: unknown[];
  /** Sell order — 3rd party testing pipeline after internal assign (assigned → verified → sent). */
  testingPipelineStatus?: string;
  /** Sell: mineral collected before logistics completion. */
  mineralCollected?: boolean;
  mineralCollectedAt?: string;
  mineralCollectedBy?: string;
  collectionCollectedBy?: string;
  collectionLocation?: string;
  collectionNotes?: string;
  transportCost?: number;
  insuranceAmount?: number;
  platformFee?: number;
  paymentCurrency?: string;
  transferAccountNumber?: string;
  carrierName?: string;
  logisticsCarrier?: string;
  trackingNumber?: string;
  logisticsTracking?: string;
  logisticsTrackingUrl?: string;
  trackingUrl?: string;
  paymentReleasedAt?: string;
  paymentType?: "LC" | "BankTransfer";
  issuingBank?: string;
  lcAmount?: number;
  lcExpiry?: string;
  lcTerms?: string;
  /** Bank transfer (full payment) — distinct from buy-flow fields. */
  transferRef?: string;
  transferAmount?: number;
  transferDate?: string;
  transferBankName?: string;
  /** Sell bank transfer: beneficiary / bank name (API may use bankName). */
  bankName?: string;
  paymentNotes?: string;
  paymentIssuedAt?: string;
  completedAt?: string;
}

export interface Transaction {
  id: string;
  orderId: string;
  /** User who owns the order this transaction settles. */
  userId?: string;
  orderType: "Buy" | "Sell";
  mineral: string;
  aiEstimate: string;
  finalAmount: string;
  serviceFee: string;
  netAmount: string;
  currency: string;
  method: "Bank Transfer" | "Wise" | "Blockchain Settlement";
  status: "Pending" | "Completed" | "Failed" | "Payment Initiated";
  date: string;
  /** ISO date string for filtering (from API createdAt). */
  createdAt?: string;
  time: string;
  paymentDetails: {
    accountName?: string;
    bankName?: string;
    maskedAccount?: string;
    reference?: string;
    network?: string;
    hash?: string;
    swiftBic?: string;
  };
  settlementNote: string;
  adminNotes: { admin: string; text: string; date: string }[];
  /** International transaction: payer country (e.g. where funds originate). */
  payerCountry?: string;
  /** International transaction: beneficiary country (e.g. where funds are sent). */
  beneficiaryCountry?: string;
  /** Source currency when FX is applied (e.g. USD). */
  sourceCurrency?: string;
  /** Target/settlement currency when different from source (e.g. GHS). */
  targetCurrency?: string;
  /** FX rate used for conversion (e.g. "12.45"). */
  fxRate?: string;
  /** Date of FX rate used. */
  fxRateDate?: string;
  /** Payment channel: Domestic, SWIFT, Wise, SEPA, Crypto, etc. */
  paymentChannel?: string;
  /** Explicit flag for international settlement. */
  isInternational?: boolean;
  /** Compliance: when sanctions were checked. */
  sanctionsCheckedAt?: string;
  /** Compliance: Clear | Flagged. */
  sanctionsResult?: "Clear" | "Flagged";
  /** Export control note or document ref. */
  exportControlNote?: string;
  /** Optional link to settlement batch / payout for reconciliation. */
  payoutId?: string;
  /** S3 key for uploaded payment receipt PDF (third-party payment proof). */
  paymentReceiptKey?: string;
  /** Original filename of the payment receipt PDF. */
  paymentReceiptFileName?: string;
}

/** Settlement batch / payout for reconciliation (match bank movements to transaction batches). */
export interface Payout {
  id: string;
  label: string;
  date: string;
  totalAmount: string;
  currency: string;
  transactionCount: number;
  status: "Settled" | "Pending match" | "Reconciled";
}

export interface Facility {
  id: string;
  name: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone: string;
  email: string;
  status: string;
  isPrimary: boolean;
  isSaved: boolean;
  permitNumber: string;
  addedVia: string;
  addedAt: string;
  usageCount: { buy: number; sell: number };
  usageHistory: { id: string; type: "Buy" | "Sell"; mineral: string; qty: string; status: string; date: string }[];
}

/** Payment/bank method added by user in the app; linked to userId for display on transaction bank details. */
export interface LinkedPaymentMethod {
  id: string;
  label: string;
  maskedNumber: string;
  isPrimary: boolean;
  verified: boolean;
  lastUsed: string;
  /** User who added this in the app – links to order.userId so transaction bank details can show "from app". */
  userId?: string;
  /** Bank | Crypto — from app More → Payment Methods */
  type?: string;
  /** Bank details entered in app (when provided). */
  accountName?: string;
  bankName?: string;
  swiftBic?: string;
  accountNumber?: string;
  /** Crypto wallet fields */
  cryptoLabel?: string;
  network?: string;
  cryptoAddress?: string;
}

export interface EnquiryReply {
  admin: string;
  text: string;
  at: string;
}

export interface Enquiry {
  id: string;
  userId?: string;
  orderId?: string;
  /** From app callback request (when available). */
  userPhone?: string;
  /** Linked call_history entry for callback tickets. */
  callHistoryId?: string;
  subject: string;
  preview: string;
  status: string;
  priority: string;
  time: string;
  type: string;
  replies?: EnquiryReply[];
}

/** Activity recorded from the app and dashboard (onboarding, profile, KYC, payments, bulk actions, etc.). */
export interface AppActivity {
  id: string;
  userId: string;
  type: "profile_updated" | "kyc_doc_uploaded" | "onboarding_step" | "listing_created" | "order_submitted" | "app_login" | "settings_updated" | "safety_upload" | "payment_released" | "bulk_export" | "email_sent" | "sms_sent" | "user_status_updated" | "enquiry_replied" | "dashboard_login" | "submission_audit" | "order_communication" | "other";
  description: string;
  at: string;
  metadata?: Record<string, string>;
}

/** Call/contact history entry keyed by phone number for "history for this number" views. */
export interface CallHistoryEntry {
  id: string;
  /** Display phone number (e.g. +233 24 555 0192). */
  phoneNumber: string;
  /** Normalized for matching (digits only). */
  normalizedPhone: string;
  orderId?: string;
  userId?: string;
  userName?: string;
  /** Human-readable context (e.g. order id or user name). */
  contextLabel?: string;
  at: string;
  note?: string;
  admin?: string;
  /** Team members who contacted (for display). */
  teamMembers?: string[];
  /** Conversation scenario / chat-like content entered by team. */
  conversationScenario?: string;
  /** URL of uploaded call recording. */
  callRecordingUrl?: string;
  contactMethod: "Mobile" | "Email";
  type: "call" | "email";
  /** Pending until team marks contact as verified. */
  status?: "pending" | "verified";
  /** Old conversation versions when admin updates (saved separately). */
  conversationHistory?: { at: string; note: string; conversationScenario: string }[];
}

/** 3rd party seller testing (Partner → Testing Details tab); mirrored from active-tests API for Sell order views. */
export interface TestingDetailRecord {
  orderId: string;
  activeTestId: string;
  testResultStatus?: string;
  testResultRef?: string;
  testResultGrade?: string;
  testResultWeight?: string;
  testResultNotes?: string;
  resultSentVia?: string[];
  internal: {
    company: string;
    agent: string;
    teamMember: string;
    testType: string;
    visitDate: string;
    testingCost?: string;
    testCost: string;
    invoiceNumber?: string;
    invoice: string;
    testingPayStatus?: string;
    payStatus: string;
    amtPaid: string;
    payDate: string;
    notes: string;
    fileName: string;
    testResultStatus?: string;
    testResultRef?: string;
    testResultGrade?: string;
    testResultWeight?: string;
    testResultNotes?: string;
  };
  customer: {
    company: string;
    agent: string;
    visitDate: string;
    testType: string;
    location: string;
    message: string;
  };
  isVerified: boolean;
  verifiedAt?: string;
  verifiedBy?: string;
  sentVia: ("app" | "email")[];
  savedAt: string;
  /** Flow tab: admin confirmed testing + optional report. */
  isConfirmed?: boolean;
  confirmedAt?: string;
}

export function testingApiDocToRecord(
  t: Record<string, unknown>
): TestingDetailRecord {
  return {
    orderId: String(t.orderId ?? ""),
    activeTestId: String(t.id ?? t._id ?? ""),
    testResultStatus: t.testResultStatus
      ? String(t.testResultStatus)
      : undefined,
    testResultRef: t.testResultRef
      ? String(t.testResultRef)
      : undefined,
    testResultGrade: t.testResultGrade
      ? String(t.testResultGrade)
      : undefined,
    testResultWeight: t.testResultWeight
      ? String(t.testResultWeight)
      : undefined,
    testResultNotes: t.testResultNotes
      ? String(t.testResultNotes)
      : undefined,
    resultSentVia: Array.isArray(
      t.resultSentVia
    )
      ? (t.resultSentVia as string[])
      : [],
    internal: {
      company: String(
        t.company ?? t.labName ?? ""
      ),
      agent: String(t.agent ?? ""),
      teamMember: String(t.teamMember ?? ""),
      testType: String(t.testType ?? ""),
      visitDate: String(t.visitDate ?? ""),
      testingCost: t.testingCost != null
        ? String(t.testingCost)
        : undefined,
      testCost: t.testCost != null
        ? String(t.testCost)
        : t.testingCost != null
          ? String(t.testingCost)
          : "",
      invoiceNumber: t.invoiceNumber
        ? String(t.invoiceNumber)
        : undefined,
      invoice: String(
        t.invoice ?? t.invoiceNumber ?? ""
      ),
      testingPayStatus: t.testingPayStatus
        ? String(t.testingPayStatus)
        : undefined,
      payStatus: String(
        t.payStatus ??
        t.testingPayStatus ??
        "Pending"
      ),
      amtPaid: t.amtPaid != null
        ? String(t.amtPaid)
        : "",
      payDate: String(t.payDate ?? ""),
      notes: String(t.internalNotes ?? ""),
      fileName: String(
        t.reportFileName ?? ""
      ),
      testResultStatus: t.testResultStatus
        ? String(t.testResultStatus)
        : undefined,
      testResultRef: t.testResultRef
        ? String(t.testResultRef)
        : undefined,
      testResultGrade: t.testResultGrade
        ? String(t.testResultGrade)
        : undefined,
      testResultWeight: t.testResultWeight
        ? String(t.testResultWeight)
        : undefined,
      testResultNotes: t.testResultNotes
        ? String(t.testResultNotes)
        : undefined,
    },
    customer: {
      company: String(
        t.customerCompany ??
        t.company ?? ""
      ),
      agent: String(
        t.customerAgent ?? t.agent ?? ""
      ),
      visitDate: String(
        t.customerVisitDate ??
        t.visitDate ?? ""
      ),
      testType: String(
        t.customerTestType ??
        t.testType ?? ""
      ),
      location: String(
        t.customerLocation ?? ""
      ),
      message: String(
        t.customerMessage ?? ""
      ),
    },
    isVerified: Boolean(t.isVerified),
    verifiedAt: t.verifiedAt
      ? String(t.verifiedAt)
      : undefined,
    verifiedBy: t.verifiedBy
      ? String(t.verifiedBy)
      : undefined,
    sentVia: Array.isArray(t.sentVia)
      ? (t.sentVia as ("app" | "email")[])
      : [],
    savedAt: String(
      t.internalSavedAt ??
      t.createdAt ??
      new Date().toISOString()
    ),
    isConfirmed: Boolean(t.isConfirmed),
    confirmedAt: t.confirmedAt
      ? String(t.confirmedAt)
      : undefined,
  };
}

export interface DashboardState {
  registryUsers: RegistryUserRow[];
  accessRequests: AccessRequest[];
  minerals: Mineral[];
  mineralSubmissions: MineralSubmission[];
  buyOrders: Order[];
  sellOrders: Order[];
  transactions: Transaction[];
  /** Settlement batches / payouts for reconciliation. */
  payouts: Payout[];
  facilities: Facility[];
  paymentMethods: LinkedPaymentMethod[];
  suspendedUserIds: Set<string>;
  restrictedUserIds: Set<string>;
  enquiries: Enquiry[];
  appActivities: AppActivity[];
  userDetails: Record<string, UserDetailSet>;
  /** Audit trail: manual vs AI/API verification events */
  verificationLog: VerificationLogEntry[];
  /** Per-user KYC verification result (source, score, last verified) */
  kycVerificationResults: Record<string, KycVerificationResult>;
  /** 3rd party logistics details keyed by order/shipment ID. Dashboard enters; app shows link + QR. */
  logisticsDetails: Record<string, LogisticsDetails>;
  /** 3rd party details for Testing & Certification (input from users in the app; shown in Recent 3rd party details; admin can edit). */
  partnerThirdPartyDetails: PartnerThirdPartyEntry[];
  /** Active testing orders (Testing & Certification screen grid + detail view). */
  activeTestingOrders: ActiveTestingOrder[];
  /** Keyed by Sell order id — 3rd party testing workflow for dashboard + order detail. */
  testingDetails: Record<string, TestingDetailRecord>;
  /** Custom mineral categories created in catalog (e.g. in addition to Precious metals, Base metals, Energy minerals, Other). */
  customCategories: string[];
  /** Mineral category tags hidden by user in Buy Management (remove from chip list only; minerals unchanged). */
  hiddenMineralCategories: string[];
  /** Custom sell submission categories (e.g. in addition to Raw, Semi-Processed, Processed). */
  customSellCategories: string[];
  /** Call/contact history by phone number (all contacts to a number across orders). */
  callHistory: CallHistoryEntry[];
  /** When set, Financial Transaction History shows only this user's transactions (e.g. when app user logs into dashboard). */
  currentRegistryUserId: string | null;
}

export type DashboardAction =
  | { type: "SET_REGISTRY_USERS"; payload: RegistryUserRow[] }
  | { type: "ADD_REGISTRY_USER"; payload: RegistryUserRow }
  | { type: "UPDATE_REGISTRY_USER"; payload: { userId: string; updates: Partial<RegistryUserRow> } }
  | { type: "UPDATE_USER_STATUS"; payload: { userId: string; suspended?: boolean; restricted?: boolean } }
  | { type: "VERIFY_USER_DETAILS"; payload: { userId: string; verifiedAt: string } }
  | { type: "ADD_ACCESS_REQUEST"; payload: AccessRequest }
  | { type: "UPDATE_ACCESS_REQUEST"; payload: { id: string; status: "approved" | "rejected" } }
  | { type: "SET_BUY_ORDERS"; payload: Order[] }
  | { type: "SET_SELL_ORDERS"; payload: Order[] }
  | { type: "ADD_ORDER"; payload: Order }
  | { type: "UPDATE_ORDER"; payload: Order }
  | { type: "SET_ORDER_LC"; payload: { orderId: string; type: "Buy" | "Sell"; lcNumber: string } }
  | { type: "SET_ORDER_TESTING"; payload: { orderId: string; type: "Buy" | "Sell"; testingLab?: string; testingResultSummary?: string } }
  | { type: "SET_ORDER_CURRENT_STEP"; payload: { orderId: string; type: "Buy" | "Sell"; step: number } }
  | { type: "SET_TRANSACTIONS"; payload: Transaction[] }
  | { type: "ADD_TRANSACTION"; payload: Transaction }
  | { type: "UPDATE_TRANSACTION"; payload: Transaction }
  | { type: "SET_FACILITIES"; payload: Facility[] }
  | { type: "ADD_FACILITY"; payload: Facility }
  | { type: "REMOVE_FACILITY"; payload: string }
  | { type: "SET_PAYMENT_METHODS"; payload: LinkedPaymentMethod[] }
  | { type: "REMOVE_PAYMENT_METHOD"; payload: string }
  | { type: "SET_ENQUIRIES"; payload: Enquiry[] }
  | { type: "ADD_ENQUIRY"; payload: Enquiry }
  | { type: "UPDATE_ENQUIRY"; payload: Enquiry }
  | { type: "ADD_APP_ACTIVITY"; payload: AppActivity }
  | { type: "ADD_MINERAL"; payload: Mineral }
  | { type: "UPDATE_MINERAL"; payload: Mineral; previousCatalogId?: string }
  | { type: "REMOVE_MINERAL"; payload: string }
  | { type: "ADD_MINERAL_SUBMISSION"; payload: MineralSubmission }
  | { type: "UPDATE_MINERAL_SUBMISSION"; payload: MineralSubmission }
  | { type: "REMOVE_MINERAL_SUBMISSION"; payload: string }
  | { type: "REMOVE_REGISTRY_USER"; payload: string }
  | { type: "RECORD_VERIFICATION"; payload: VerificationLogEntry }
  | { type: "SET_KYC_VERIFICATION"; payload: { userId: string; result: KycVerificationResult } }
  | { type: "SET_LOGISTICS_DETAILS"; payload: LogisticsDetails }
  | { type: "ADD_PARTNER_THIRD_PARTY"; payload: PartnerThirdPartyEntry }
  | { type: "UPDATE_PARTNER_THIRD_PARTY"; payload: PartnerThirdPartyEntry }
  | { type: "ADD_VIDEO_CALL"; payload: { userId: string; entry: VideoCallEntry } }
  | { type: "UPDATE_ARTISANAL_PROFILE_STATUS"; payload: { userId: string; status: "approved" | "rejected" } }
  | { type: "ADD_ARTISANAL_DOCUMENT_REQUEST"; payload: { userId: string; entry: import("../types/userDetails").ArtisanalDocumentRequest } }
  | { type: "UPDATE_ARTISANAL_ASSET_REQUEST"; payload: { userId: string; requestId: string; status: "approved" | "fulfilled" | "rejected"; adminNote?: string } }
  | { type: "ADD_CUSTOM_CATEGORY"; payload: string }
  | { type: "REMOVE_CUSTOM_CATEGORY"; payload: string }
  | { type: "HIDE_MINERAL_CATEGORY"; payload: string }
  | { type: "ADD_CUSTOM_SELL_CATEGORY"; payload: string }
  | { type: "ADD_CALL_HISTORY"; payload: CallHistoryEntry }
  | { type: "UPDATE_CALL_HISTORY"; payload: { id: string; updates: Partial<CallHistoryEntry> } }
  | { type: "SET_MINERALS"; payload: Mineral[] }
  | { type: "SET_MINERAL_SUBMISSIONS"; payload: MineralSubmission[] }
  | { type: "SET_CALL_HISTORY"; payload: CallHistoryEntry[] }
  | { type: "REMOVE_CALL_HISTORY"; payload: string }
  | { type: "SET_CURRENT_REGISTRY_USER"; payload: string | null }
  | { type: "REMOVE_ORDER"; payload: { id: string; type: "Buy" | "Sell" } }
  | {
      type: "HYDRATE_API";
      payload: Partial<
        Pick<
          DashboardState,
          | "registryUsers"
          | "buyOrders"
          | "sellOrders"
          | "transactions"
          | "payouts"
          | "facilities"
          | "paymentMethods"
          | "enquiries"
          | "appActivities"
          | "minerals"
          | "mineralSubmissions"
          | "callHistory"
          | "accessRequests"
          | "restrictedUserIds"
          | "suspendedUserIds"
        >
      >;
    }
  | { type: "SET_TESTING_DETAILS"; payload: { orderId: string; record: TestingDetailRecord } }
  | { type: "UPDATE_TESTING_VERIFIED"; payload: { orderId: string; verifiedAt: string; verifiedBy?: string } }
  | { type: "UPDATE_TESTING_SENT"; payload: { orderId: string; sentVia: ("app" | "email")[]; channel?: "app" | "email" } }
  | {
      type: "UPDATE_ORDER_TIMELINE";
      payload: {
        orderId: string;
        entry: { step: string; status: string; note: string; timestamp: string; updatedBy: string };
        testingPipelineStatus?: string;
      };
    }
  | {
      type: "UPDATE_ORDER_STATUS";
      payload: {
        orderId: string;
        status?: string;
        testingPipelineStatus?: string;
        currentStep?: number;
        contactVerified?: boolean;
        contactVerifiedAt?: string;
        timeline?: unknown[];
        completedAt?: string;
        paymentIssuedAt?: string;
      };
    }
  | {
      type: "UPDATE_ORDER_PAYMENT";
      payload:
        | {
            orderId: string;
            payment: Partial<
              Pick<
                Order,
                | "paymentType"
                | "lcNumber"
                | "issuingBank"
                | "lcAmount"
                | "lcExpiry"
                | "lcTerms"
                | "transferBankName"
                | "bankName"
                | "transferRef"
                | "transferAmount"
                | "transferDate"
                | "paymentNotes"
                | "paymentIssuedAt"
                | "status"
                | "currentStep"
                | "timeline"
                | "flowSteps"
              >
            >;
          }
        | {
            orderId: string;
            paymentType: "LC" | "BankTransfer";
            paymentData: {
              lcNumber?: string;
              issuingBank?: string;
              lcAmount?: number;
              lcExpiry?: string;
              lcTerms?: string;
              transferBankName?: string;
              transferRef?: string;
              transferAmount?: number;
              transferDate?: string;
              paymentNotes?: string;
              paymentIssuedAt: string;
              flowSteps?: Order["flowSteps"];
              timeline?: unknown[];
              status?: string;
              currentStep?: number;
            };
          };
    }
  | { type: "UPDATE_ORDER_MINERAL_COLLECTED"; payload: { orderId: string; mineralCollected: boolean; mineralCollectedAt: string } }
  | { type: "UPDATE_TESTING_CONFIRMED"; payload: { orderId: string; confirmedAt: string; reportFileName?: string } };

function dashboardReducer(state: DashboardState, action: DashboardAction): DashboardState {
  switch (action.type) {
    case "SET_REGISTRY_USERS":
      return { ...state, registryUsers: action.payload };
    case "ADD_REGISTRY_USER":
      return { ...state, registryUsers: [...state.registryUsers, action.payload] };
    case "UPDATE_REGISTRY_USER": {
      const { userId, updates } = action.payload;
      return {
        ...state,
        registryUsers: state.registryUsers.map((u) =>
          u.id === userId ? { ...u, ...updates } : u
        ),
      };
    }
    case "REMOVE_REGISTRY_USER":
      return {
        ...state,
        registryUsers: state.registryUsers.filter((u) => u.id !== action.payload),
        buyOrders: state.buyOrders.filter((o) => o.userId !== action.payload),
        sellOrders: state.sellOrders.filter((o) => o.userId !== action.payload),
        transactions: state.transactions.filter((t) => t.userId !== action.payload),
      };
    case "UPDATE_USER_STATUS": {
      const { userId, suspended, restricted } = action.payload;
      let nextSuspended = state.suspendedUserIds;
      if (suspended !== undefined) {
        nextSuspended = new Set(state.suspendedUserIds);
        if (suspended) nextSuspended.add(userId);
        else nextSuspended.delete(userId);
      }
      let nextRestricted = state.restrictedUserIds;
      if (restricted !== undefined) {
        nextRestricted = new Set(state.restrictedUserIds);
        if (restricted) nextRestricted.add(userId);
        else nextRestricted.delete(userId);
      }
      return { ...state, suspendedUserIds: nextSuspended, restrictedUserIds: nextRestricted };
    }
    case "VERIFY_USER_DETAILS": {
      const { userId, verifiedAt } = action.payload;
      return {
        ...state,
        registryUsers: state.registryUsers.map((u) =>
          u.id === userId ? { ...u, detailsVerifiedAt: verifiedAt } : u
        ),
      };
    }
    case "ADD_ACCESS_REQUEST":
      return { ...state, accessRequests: [...state.accessRequests, action.payload] };
    case "UPDATE_ACCESS_REQUEST": {
      const { id, status } = action.payload;
      return {
        ...state,
        accessRequests: state.accessRequests.map((r) => (r.id === id ? { ...r, status } : r)),
      };
    }
    case "SET_BUY_ORDERS":
      return { ...state, buyOrders: action.payload };
    case "SET_SELL_ORDERS":
      return { ...state, sellOrders: action.payload };
    case "REMOVE_ORDER": {
      const { id, type } = action.payload;
      if (type === "Buy") return { ...state, buyOrders: state.buyOrders.filter((o) => o.id !== id) };
      return { ...state, sellOrders: state.sellOrders.filter((o) => o.id !== id) };
    }
    case "ADD_ORDER":
      if (action.payload.type === "Buy") return { ...state, buyOrders: [...state.buyOrders, action.payload] };
      return { ...state, sellOrders: [...state.sellOrders, action.payload] };
    case "UPDATE_ORDER": {
      const o = action.payload;
      const mergeOrder = (existing: Order) => (existing.id === o.id ? { ...existing, ...o } : existing);
      if (o.type === "Buy") {
        return { ...state, buyOrders: state.buyOrders.map(mergeOrder) };
      }
      if (o.type === "Sell") {
        return { ...state, sellOrders: state.sellOrders.map(mergeOrder) };
      }
      return {
        ...state,
        buyOrders: state.buyOrders.map(mergeOrder),
        sellOrders: state.sellOrders.map(mergeOrder),
      };
    }
    case "SET_ORDER_LC": {
      const { orderId, type, lcNumber } = action.payload;
      const upd = (order: Order) => (order.id === orderId ? { ...order, lcNumber } : order);
      if (type === "Buy") return { ...state, buyOrders: state.buyOrders.map(upd) };
      return { ...state, sellOrders: state.sellOrders.map(upd) };
    }
    case "SET_ORDER_TESTING": {
      const { orderId, type, testingLab, testingResultSummary } = action.payload;
      const upd = (order: Order) =>
        order.id === orderId ? { ...order, ...(testingLab !== undefined && { testingLab }), ...(testingResultSummary !== undefined && { testingResultSummary }) } : order;
      if (type === "Buy") return { ...state, buyOrders: state.buyOrders.map(upd) };
      return { ...state, sellOrders: state.sellOrders.map(upd) };
    }
    case "SET_ORDER_CURRENT_STEP": {
      const { orderId, type, step } = action.payload;
      const upd = (order: Order) => (order.id === orderId ? { ...order, currentStep: step } : order);
      if (type === "Buy") return { ...state, buyOrders: state.buyOrders.map(upd) };
      return { ...state, sellOrders: state.sellOrders.map(upd) };
    }
    case "SET_TRANSACTIONS":
      return { ...state, transactions: action.payload };
    case "ADD_TRANSACTION":
      return { ...state, transactions: [...state.transactions, action.payload] };
    case "UPDATE_TRANSACTION": {
      const t = action.payload;
      return { ...state, transactions: state.transactions.map((x) => (x.id === t.id ? t : x)) };
    }
    case "SET_FACILITIES":
      return { ...state, facilities: action.payload };
    case "ADD_FACILITY":
      return { ...state, facilities: [...state.facilities, action.payload] };
    case "REMOVE_FACILITY":
      return { ...state, facilities: state.facilities.filter((f) => f.id !== action.payload) };
    case "SET_PAYMENT_METHODS":
      return { ...state, paymentMethods: action.payload };
    case "REMOVE_PAYMENT_METHOD":
      return { ...state, paymentMethods: state.paymentMethods.filter((p) => p.id !== action.payload) };
    case "SET_ENQUIRIES":
      return { ...state, enquiries: action.payload };
    case "ADD_ENQUIRY":
      return { ...state, enquiries: [...state.enquiries, action.payload] };
    case "UPDATE_ENQUIRY": {
      const e = action.payload;
      return { ...state, enquiries: state.enquiries.map((x) => (x.id === e.id ? e : x)) };
    }
    case "ADD_APP_ACTIVITY":
      return { ...state, appActivities: [action.payload, ...state.appActivities].slice(0, 200) };
    case "ADD_MINERAL":
      return { ...state, minerals: [...state.minerals, action.payload] };
    case "UPDATE_MINERAL": {
      const m = action.payload;
      const prev = action.previousCatalogId;
      /** Replacing catalog id: remove old row, upsert new (avoids "Mineral not found" after save + refresh). */
      if (prev && prev !== m.id) {
        const withoutOld = state.minerals.filter((x) => x.id !== prev);
        const withoutDupNew = withoutOld.filter((x) => x.id !== m.id);
        return { ...state, minerals: [...withoutDupNew, m] };
      }
      return { ...state, minerals: state.minerals.map((x) => (x.id === m.id ? m : x)) };
    }
    case "REMOVE_MINERAL":
      return { ...state, minerals: state.minerals.filter((x) => x.id !== action.payload) };
    case "ADD_CUSTOM_CATEGORY": {
      const name = (action.payload || "").trim();
      if (!name || state.customCategories.includes(name)) return state;
      return { ...state, customCategories: [...state.customCategories, name] };
    }
    case "REMOVE_CUSTOM_CATEGORY": {
      const name = (action.payload || "").trim();
      if (!name) return state;
      return {
        ...state,
        customCategories: state.customCategories.filter((c) => c !== name),
      };
    }
    case "HIDE_MINERAL_CATEGORY": {
      const name = (action.payload || "").trim();
      if (!name) return state;
      const alreadyHidden = state.hiddenMineralCategories.includes(name);
      return {
        ...state,
        customCategories: state.customCategories.filter((c) => c !== name),
        hiddenMineralCategories: alreadyHidden ? state.hiddenMineralCategories : [...state.hiddenMineralCategories, name],
      };
    }
    case "ADD_CUSTOM_SELL_CATEGORY": {
      const name = (action.payload || "").trim();
      if (!name || state.customSellCategories.includes(name)) return state;
      return { ...state, customSellCategories: [...state.customSellCategories, name] };
    }
    case "ADD_CALL_HISTORY":
      return { ...state, callHistory: [action.payload, ...state.callHistory] };
    case "UPDATE_CALL_HISTORY": {
      const { id, updates } = action.payload;
      return {
        ...state,
        callHistory: state.callHistory.map((e) => e.id === id ? { ...e, ...updates } : e),
      };
    }
    case "REMOVE_CALL_HISTORY":
      return { ...state, callHistory: state.callHistory.filter((e) => e.id !== action.payload) };
    case "ADD_MINERAL_SUBMISSION":
      return { ...state, mineralSubmissions: [...state.mineralSubmissions, action.payload] };
    case "UPDATE_MINERAL_SUBMISSION": {
      const s = action.payload;
      return { ...state, mineralSubmissions: state.mineralSubmissions.map((x) => (x.id === s.id ? s : x)) };
    }
    case "REMOVE_MINERAL_SUBMISSION":
      return { ...state, mineralSubmissions: state.mineralSubmissions.filter((x) => x.id !== action.payload) };
    case "RECORD_VERIFICATION":
      return { ...state, verificationLog: [action.payload, ...state.verificationLog].slice(0, 500) };
    case "SET_KYC_VERIFICATION": {
      const { userId, result } = action.payload;
      return {
        ...state,
        kycVerificationResults: { ...state.kycVerificationResults, [userId]: result },
      };
    }
    case "SET_LOGISTICS_DETAILS": {
      const d = action.payload;
      return {
        ...state,
        logisticsDetails: { ...state.logisticsDetails, [d.orderId]: d },
      };
    }
    case "ADD_PARTNER_THIRD_PARTY": {
      const added = action.payload;
      const logisticsForOrder: LogisticsDetails = {
        orderId: added.orderId,
        carrierName: added.companyName ?? "",
        trackingNumber: added.trackingNumber,
        trackingUrl: added.trackingUrl,
        qrPayload: added.trackingUrl || "",
        contactPhone: added.contactPhone ?? "",
        contactEmail: added.contactEmail ?? "",
        notes: "",
        shippingAmount: added.shippingAmount,
        shippingCurrency: added.shippingCurrency,
        updatedAt: added.submittedAt ?? new Date().toISOString().slice(0, 10),
      };
      return {
        ...state,
        partnerThirdPartyDetails: [...state.partnerThirdPartyDetails, added],
        logisticsDetails: { ...state.logisticsDetails, [added.orderId]: logisticsForOrder },
      };
    }
    case "UPDATE_PARTNER_THIRD_PARTY": {
      const p = action.payload;
      const existingEntry = state.partnerThirdPartyDetails.find((e) => e.id === p.id);
      const existingLog = state.logisticsDetails[p.orderId];
      const logisticsForOrder: LogisticsDetails = {
        orderId: p.orderId,
        carrierName: p.companyName ?? existingLog?.carrierName ?? "",
        trackingNumber: p.trackingNumber,
        trackingUrl: p.trackingUrl,
        qrPayload: (p.trackingUrl || existingLog?.qrPayload) ?? "",
        contactPhone: p.contactPhone ?? existingLog?.contactPhone ?? "",
        contactEmail: p.contactEmail ?? existingLog?.contactEmail ?? "",
        notes: "",
        shippingAmount: p.shippingAmount ?? existingLog?.shippingAmount,
        shippingCurrency: p.shippingCurrency ?? existingLog?.shippingCurrency,
        updatedAt: new Date().toISOString().slice(0, 10),
      };
      const nextLogistics = { ...state.logisticsDetails, [p.orderId]: logisticsForOrder };
      if (existingEntry && existingEntry.orderId !== p.orderId) {
        delete nextLogistics[existingEntry.orderId];
      }
      return {
        ...state,
        partnerThirdPartyDetails: state.partnerThirdPartyDetails.map((e) => (e.id === p.id ? p : e)),
        logisticsDetails: nextLogistics,
      };
    }
    case "ADD_VIDEO_CALL": {
      const { userId, entry } = action.payload;
      const existing = state.userDetails[userId] ?? { loginActivity: [], devices: [], securityNotes: [], activityLog: [], videoCalls: [] };
      const videoCalls = [...(existing.videoCalls ?? []), entry];
      return {
        ...state,
        userDetails: { ...state.userDetails, [userId]: { ...existing, videoCalls } },
      };
    }
    case "UPDATE_ARTISANAL_PROFILE_STATUS": {
      const { userId, status } = action.payload;
      const existing = state.userDetails[userId] ?? { loginActivity: [], devices: [], securityNotes: [], activityLog: [], videoCalls: [] };
      return {
        ...state,
        userDetails: { ...state.userDetails, [userId]: { ...existing, artisanalProfileStatus: status } },
        registryUsers: state.registryUsers.map((u) =>
          u.id === userId ? { ...u, status: status === "approved" ? "Verified" : u.status === "Under Review" ? "Limited" : u.status } : u
        ),
      };
    }
    case "ADD_ARTISANAL_DOCUMENT_REQUEST": {
      const { userId, entry } = action.payload;
      const existing = state.userDetails[userId] ?? { loginActivity: [], devices: [], securityNotes: [], activityLog: [], videoCalls: [] };
      const artisanalDocumentRequests = [...(existing.artisanalDocumentRequests ?? []), entry];
      return {
        ...state,
        userDetails: { ...state.userDetails, [userId]: { ...existing, artisanalDocumentRequests } },
      };
    }
    case "UPDATE_ARTISANAL_ASSET_REQUEST": {
      const { userId, requestId, status, adminNote } = action.payload;
      const existing = state.userDetails[userId] ?? { loginActivity: [], devices: [], securityNotes: [], activityLog: [], videoCalls: [] };
      const artisanalAssetRequests = (existing.artisanalAssetRequests ?? []).map((r) =>
        r.id === requestId ? { ...r, status, ...(adminNote !== undefined ? { adminNote } : {}) } : r
      );
      return {
        ...state,
        userDetails: { ...state.userDetails, [userId]: { ...existing, artisanalAssetRequests } },
      };
    }
    case "SET_MINERALS":
      return { ...state, minerals: action.payload };
    case "SET_MINERAL_SUBMISSIONS":
      return { ...state, mineralSubmissions: action.payload };
    case "SET_CALL_HISTORY":
      return { ...state, callHistory: action.payload };
    case "SET_CURRENT_REGISTRY_USER":
      return { ...state, currentRegistryUserId: action.payload };
    case "SET_TESTING_DETAILS": {
      const newTestingDetails: Record<string, TestingDetailRecord> = {
        ...state.testingDetails,
        [action.payload.orderId]: action.payload.record,
      };
      if (
        action.payload.record?.orderId &&
        action.payload.record.orderId !== action.payload.orderId
      ) {
        newTestingDetails[action.payload.record.orderId] = action.payload.record;
      }
      return {
        ...state,
        testingDetails: newTestingDetails,
      };
    }
    case "UPDATE_TESTING_VERIFIED": {
      const prev = state.testingDetails[action.payload.orderId];
      if (!prev) return state;
      return {
        ...state,
        testingDetails: {
          ...state.testingDetails,
          [action.payload.orderId]: {
            ...prev,
            isVerified: true,
            verifiedAt: action.payload.verifiedAt,
            verifiedBy: action.payload.verifiedBy,
          },
        },
      };
    }
    case "UPDATE_TESTING_SENT": {
      const prev = state.testingDetails[action.payload.orderId];
      if (!prev) return state;
      const merged = Array.from(
        new Set([...(prev.sentVia ?? []), ...(action.payload.sentVia ?? [])]),
      ) as ("app" | "email")[];
      return {
        ...state,
        testingDetails: {
          ...state.testingDetails,
          [action.payload.orderId]: { ...prev, sentVia: merged },
        },
      };
    }
    case "UPDATE_ORDER_TIMELINE": {
      const { orderId, entry, testingPipelineStatus } = action.payload;
      const append = (o: Order) =>
        o.id === orderId && o.type === "Sell"
          ? {
              ...o,
              timeline: [...(Array.isArray(o.timeline) ? o.timeline : []), entry],
              ...(testingPipelineStatus !== undefined ? { testingPipelineStatus } : {}),
            }
          : o;
      return { ...state, sellOrders: state.sellOrders.map(append) };
    }
    case "UPDATE_ORDER_STATUS": {
      const p = action.payload;
      return {
        ...state,
        sellOrders: state.sellOrders.map((o) =>
          o.id === p.orderId && o.type === "Sell"
            ? {
                ...o,
                ...(p.status !== undefined ? { status: p.status } : {}),
                ...(p.testingPipelineStatus !== undefined ? { testingPipelineStatus: p.testingPipelineStatus } : {}),
                ...(p.currentStep !== undefined ? { currentStep: p.currentStep } : {}),
                ...(p.contactVerified !== undefined ? { contactVerified: p.contactVerified } : {}),
                ...(p.contactVerifiedAt !== undefined ? { contactVerifiedAt: p.contactVerifiedAt } : {}),
                ...(p.timeline !== undefined ? { timeline: p.timeline } : {}),
                ...(p.completedAt !== undefined ? { completedAt: p.completedAt } : {}),
                ...(p.paymentIssuedAt !== undefined ? { paymentIssuedAt: p.paymentIssuedAt } : {}),
              }
            : o,
        ),
      };
    }
    case "UPDATE_ORDER_PAYMENT": {
      const p = action.payload;
      const payment =
        "paymentData" in p
          ? ({ ...p.paymentData, paymentType: p.paymentType } as Partial<Order>)
          : p.payment;
      const { orderId } = p;
      return {
        ...state,
        sellOrders: state.sellOrders.map((o) => (o.id === orderId && o.type === "Sell" ? { ...o, ...payment } : o)),
      };
    }
    case "UPDATE_ORDER_MINERAL_COLLECTED": {
      const { orderId, mineralCollected, mineralCollectedAt } = action.payload;
      return {
        ...state,
        sellOrders: state.sellOrders.map((o) =>
          o.id === orderId && o.type === "Sell" ? { ...o, mineralCollected, mineralCollectedAt } : o,
        ),
      };
    }
    case "UPDATE_TESTING_CONFIRMED": {
      const { orderId, confirmedAt, reportFileName } = action.payload;
      const prev = state.testingDetails[orderId];
      if (!prev) return state;
      const internal: TestingDetailRecord["internal"] = {
        ...prev.internal,
        ...(reportFileName !== undefined && reportFileName !== null && String(reportFileName).length > 0
          ? { fileName: String(reportFileName) }
          : {}),
      };
      const nextRecord: TestingDetailRecord = {
        ...prev,
        isConfirmed: true,
        confirmedAt,
        internal,
      };
      return {
        ...state,
        testingDetails: {
          ...state.testingDetails,
          [orderId]: nextRecord,
        },
      };
    }
    case "HYDRATE_API": {
      const h = action.payload;
      let mineralSubmissions = h.mineralSubmissions;
      if (mineralSubmissions && state.mineralSubmissions.length > 0) {
        const apiIds = new Set(mineralSubmissions.map((s: MineralSubmission) => s.id));
        const localOnly = state.mineralSubmissions.filter((s) => !apiIds.has(s.id));
        mineralSubmissions = [...mineralSubmissions, ...localOnly];
      }
      return {
        ...state,
        ...(h.registryUsers && { registryUsers: h.registryUsers }),
        ...(h.buyOrders && { buyOrders: h.buyOrders }),
        ...(h.sellOrders && { sellOrders: h.sellOrders }),
        ...(h.transactions && { transactions: h.transactions }),
        ...(h.payouts && { payouts: h.payouts }),
        ...(h.facilities && { facilities: h.facilities }),
        ...(h.paymentMethods && { paymentMethods: h.paymentMethods }),
        ...(h.enquiries && { enquiries: h.enquiries }),
        ...(h.appActivities && { appActivities: h.appActivities }),
        ...(h.minerals && { minerals: h.minerals }),
        ...(h.mineralSubmissions && { mineralSubmissions }),
        ...(h.callHistory && { callHistory: h.callHistory }),
        ...(h.restrictedUserIds && { restrictedUserIds: h.restrictedUserIds }),
        ...(h.suspendedUserIds && { suspendedUserIds: h.suspendedUserIds }),
        ...(h.partnerThirdPartyDetails && { partnerThirdPartyDetails: h.partnerThirdPartyDetails }),
        ...(h.logisticsDetails && {
          logisticsDetails: { ...state.logisticsDetails, ...h.logisticsDetails },
        }),
        ...(h.accessRequests && { accessRequests: h.accessRequests }),
      };
    }
    default:
      return state;
  }
}

const initialState: DashboardState = {
  registryUsers: [],
  accessRequests: [],
  minerals: [],
  mineralSubmissions: [],
  buyOrders: [],
  sellOrders: [],
  transactions: [],
  payouts: [],
  facilities: [],
  paymentMethods: [],
  suspendedUserIds: new Set(),
  restrictedUserIds: new Set(),
  enquiries: [],
  userDetails: {},
  verificationLog: [],
  kycVerificationResults: {},
  logisticsDetails: {},
  partnerThirdPartyDetails: [],
  activeTestingOrders: [],
  testingDetails: {},
  appActivities: [],
  customCategories: [],
  hiddenMineralCategories: [],
  customSellCategories: [],
  callHistory: [],
  currentRegistryUserId: null,
};

// ── API → Store transformers ──

const COUNTRY_MAP: Record<string, { name: string; flag: string }> = {
  "+233": { name: "Ghana", flag: "🇬🇭" }, "+234": { name: "Nigeria", flag: "🇳🇬" },
  "+27": { name: "South Africa", flag: "🇿🇦" }, "+254": { name: "Kenya", flag: "🇰🇪" },
  "+255": { name: "Tanzania", flag: "🇹🇿" }, "+260": { name: "Zambia", flag: "🇿🇲" },
  "+263": { name: "Zimbabwe", flag: "🇿🇼" }, "+256": { name: "Uganda", flag: "🇺🇬" },
  "+223": { name: "Mali", flag: "🇲🇱" }, "+226": { name: "Burkina Faso", flag: "🇧🇫" },
  "+221": { name: "Senegal", flag: "🇸🇳" },
  "+41": { name: "Switzerland", flag: "🇨🇭" }, "+1": { name: "United States", flag: "🇺🇸" },
  "+44": { name: "United Kingdom", flag: "🇬🇧" }, "+91": { name: "India", flag: "🇮🇳" },
  "+237": { name: "Cameroon", flag: "🇨🇲" }, "+251": { name: "Ethiopia", flag: "🇪🇹" },
  "+243": { name: "DRC", flag: "🇨🇩" }, "+49": { name: "Germany", flag: "🇩🇪" },
  "+33": { name: "France", flag: "🇫🇷" }, "+81": { name: "Japan", flag: "🇯🇵" }, "+86": { name: "China", flag: "🇨🇳" },
};

function phoneToCountry(phone?: string): { name: string; flag: string } {
  if (!phone) return { name: "—", flag: "🌍" };
  const normalized = String(phone).trim().startsWith("+") ? String(phone).trim() : `+${String(phone).trim()}`;
  for (const [prefix, info] of Object.entries(COUNTRY_MAP)) {
    if (normalized.startsWith(prefix)) return info;
  }
  return { name: "—", flag: "🌍" };
}

function kycStatusToUserStatus(kyc?: string): string {
  if (!kyc) return "Under Review";
  switch (kyc.toLowerCase()) {
    case "approved": case "verified": return "Verified";
    case "rejected": return "Suspended";
    case "pending": return "Under Review";
    default: return "Under Review";
  }
}

export function apiUserToRegistryStatus(u: Pick<ApiUser, "accountStatus" | "kycStatus">): string {
  const account = String(u.accountStatus || "active").toLowerCase();
  if (account === "restricted") return "Restricted";
  if (account === "suspended") return "Suspended";
  return kycStatusToUserStatus(u.kycStatus);
}

function apiUserToRegistry(u: ApiUser): RegistryUserRow {
  const dial = u.countryCode ? (String(u.countryCode).trim().startsWith("+") ? u.countryCode : `+${u.countryCode}`) : undefined;
  const fromPhone = phoneToCountry(u.phone || dial);
  const countryName = u.country && String(u.country).trim() ? u.country : fromPhone.name;
  const countryFlag = fromPhone.flag;
  return {
    id: u.id,
    name: u.name || "—",
    email: u.email || "—",
    phone: u.phone || "—",
    role: "User",
    country: countryName,
    flag: countryFlag,
    status: apiUserToRegistryStatus(u),
    risk: (u.riskLevel && String(u.riskLevel).trim()) || "Low",
    ltv: "$0",
    lastActive: u.createdAt ? new Date(u.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—",
    avatar: u.avatarUrl || "",
    detailsVerifiedAt: u.detailsVerifiedAt || undefined,
  };
}

function capitalizeType(t?: unknown): "Buy" | "Sell" {
  const s = String(t || "buy").toLowerCase();
  return s === "sell" ? "Sell" : "Buy";
}

function buildFlowSteps(timeline?: unknown[]): Order["flowSteps"] {
  if (!Array.isArray(timeline) || timeline.length === 0) return [];
  const numeric = timeline.filter((t: Record<string, unknown>) => typeof t.step === "number");
  if (numeric.length === 0) return [];
  return numeric.map((t: Record<string, unknown>, i: number) => ({
    label: (t.label as string) || `Step ${(t.step as number) || i + 1}`,
    active: i === numeric.length - 1,
    completed: i < numeric.length - 1,
  }));
}

export function apiOrderToStore(o: ApiOrder): Order {
  const rawType = capitalizeType(o.type);
  const totalDue = o.totalDue ?? o.amount ?? o.subtotal;
  const amountStr = totalDue ? (typeof totalDue === "number" ? `$${Number(totalDue).toLocaleString()}` : String(totalDue)) : "—";
  /** Use MongoDB _id for id (API calls); orderId for display */
  const mongoId = (o.id as string) || (o as { _id?: { toString: () => string } })._id?.toString?.();

  return {
    id: mongoId || String(o.orderId || ""),
    orderId: (o.orderId as string) || undefined,
    type: rawType,
    mineral: (o.mineralName as string) || (o.mineral as string) || "—",
    description: (o.description as string) || (o.mineralType ? `${o.mineralType} — ${o.buyerCategory || ""}`.trim() : ""),
    qty: String(o.quantity ?? o.qty ?? "0"),
    unit: (o.unit as string) || "kg",
    facility: (o.facility as Order["facility"]) || { name: "—", address: "—", country: "—", contact: "—" },
    aiEstimatedAmount: amountStr,
    currency: (o.currency as string) || "USD",
    status: (o.status as string) || "Pending",
    createdAt: o.createdAt ? new Date(o.createdAt as string).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—",
    ...(o.createdAt && { createdAtIso: String(o.createdAt) }),
    flowSteps: (o.flowSteps as Order["flowSteps"]) || buildFlowSteps(o.timeline as unknown[]),
    commLog: (o.commLog as Order["commLog"]) || [],
    userId: (o.userId as string) || undefined,
    ...(o.deliveryMethod && { deliveryType: (o.deliveryMethod as string) === "direct" ? "Direct Delivery" as const : "Secure Vault" as const }),
    ...(o.escrowStatus && { escrowStatus: (o.escrowStatus as string) === "pending" ? "Reserved" as const : o.escrowStatus as Order["escrowStatus"] }),
    ...(o.buyerCountry && { buyerCountry: o.buyerCountry as string }),
    ...(o.sellerCountry && { sellerCountry: o.sellerCountry as string }),
    ...(o.currentStep !== undefined && { currentStep: o.currentStep as number }),
    ...(o.lcNumber && { lcNumber: o.lcNumber as string }),
    ...(o.testingLab && { testingLab: o.testingLab as string }),
    ...(o.shippingAddress && { shippingAddress: o.shippingAddress as string }),
    ...(o.deliveryLocation && { deliveryLocation: o.deliveryLocation as OrderDeliveryLocation }),
    ...(o.contactInfo && { contactInfo: o.contactInfo as OrderContactInfo }),
    ...(() => {
      const v = (o as { mineralType?: string }).mineralType;
      return v != null && String(v).trim() ? { mineralType: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { buyerCategory?: string }).buyerCategory;
      return v != null && String(v).trim() ? { buyerCategory: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { originLocation?: string; origin?: string }).originLocation ?? (o as { origin?: string }).origin;
      return v != null && String(v).trim() ? { originLocation: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { extractionDate?: string | Date }).extractionDate;
      return v != null && String(v).trim() ? { extractionDate: String(v) } : {};
    })(),
    ...(() => {
      const v = (o as { extractionYear?: string }).extractionYear;
      return v != null && String(v).trim() ? { extractionYear: String(v).trim() } : {};
    })(),
    ...(() => {
      const photos = (o as { sellPhotos?: unknown }).sellPhotos;
      return Array.isArray(photos) && photos.length > 0
        ? { sellPhotos: photos.map((p) => String(p)).filter(Boolean) }
        : {};
    })(),
    ...(o.orderSummary && { orderSummary: o.orderSummary as OrderSummaryBreakdown }),
    ...(() => {
      const cp = (o as { confirmedPrice?: string | null }).confirmedPrice;
      const s = cp != null ? String(cp).trim() : "";
      return s ? { confirmedPrice: s } : {};
    })(),
    ...(o.sentToUser && { sentToUser: o.sentToUser as SentToUser[] }),
    ...(o.testingReqs && { testingReqs: o.testingReqs as Order["testingReqs"] }),
    ...(o.flowStepData && { flowStepData: o.flowStepData as OrderFlowStepData }),
    // When transportFee and totalDue are set on the order (e.g. from app Payment step using dashboard Default transport),
    // compute a basic orderSummary only if one is not already present (skipped when confirmed-pricing authority is on).
    ...(!useConfirmedPriceAuthority() &&
    !o.orderSummary &&
    typeof (o as { transportFee?: number }).transportFee === "number" &&
    typeof (o as { totalDue?: number }).totalDue === "number"
      ? {
          orderSummary: {
            subtotal: `$${Math.max(0, ((o as { totalDue: number }).totalDue - (o as { transportFee: number }).transportFee).toLocaleString())}`,
            shippingCost: `$${(o as { transportFee: number }).transportFee.toLocaleString()}`,
            total: `$${(o as { totalDue: number }).totalDue.toLocaleString()}`,
            currency: (o.currency as string) || "USD",
          } as OrderSummaryBreakdown,
        }
      : {}),
    ...(o.sanctions != null && { sanctions: o.sanctions as string }),
    ...(o.conflictMinerals != null && { conflictMinerals: o.conflictMinerals as string }),
    ...((o as { contactVerified?: boolean }).contactVerified !== undefined && { contactVerified: (o as { contactVerified: boolean }).contactVerified }),
    ...((o as { contactVerifiedAt?: string }).contactVerifiedAt && { contactVerifiedAt: (o as { contactVerifiedAt: string }).contactVerifiedAt }),
    ...(() => {
      const v = (o as { contactMethod?: string }).contactMethod;
      return v != null && String(v).trim() ? { contactMethod: String(v).trim() as Order["contactMethod"] } : {};
    })(),
    ...(() => {
      const v = (o as { contactNotes?: string }).contactNotes;
      return v != null && String(v).trim() ? { contactNotes: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { teamContactedAt?: string }).teamContactedAt;
      return v != null && String(v).trim() ? { teamContactedAt: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { negotiationNotes?: string }).negotiationNotes;
      return v != null && String(v).trim() ? { negotiationNotes: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { testingTeamPlace?: string }).testingTeamPlace;
      return v != null && String(v).trim() ? { testingTeamPlace: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { testingReportReceivedAt?: string }).testingReportReceivedAt;
      return v != null && String(v).trim() ? { testingReportReceivedAt: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { testingResultSummary?: string }).testingResultSummary;
      return v != null && String(v).trim() ? { testingResultSummary: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { lcCreditedAt?: string }).lcCreditedAt;
      return v != null && String(v).trim() ? { lcCreditedAt: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { logisticsDetailsSentAt?: string }).logisticsDetailsSentAt;
      return v != null && String(v).trim() ? { logisticsDetailsSentAt: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { logisticsDeliveredAt?: string }).logisticsDeliveredAt;
      return v != null && String(v).trim() ? { logisticsDeliveredAt: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { transactionSharedWith?: string }).transactionSharedWith;
      return v != null && String(v).trim() ? { transactionSharedWith: String(v).trim() } : {};
    })(),
    ...(Array.isArray((o as { timeline?: unknown[] }).timeline) && { timeline: [...((o as { timeline: unknown[] }).timeline)] }),
    ...(() => {
      const ts = (o as { testingStatus?: string }).testingStatus;
      if (ts && ["assigned", "verified", "sent"].includes(String(ts))) return { testingPipelineStatus: String(ts) };
      return {};
    })(),
    ...((o as { mineralCollected?: boolean }).mineralCollected !== undefined && { mineralCollected: !!(o as { mineralCollected: boolean }).mineralCollected }),
    ...((o as { mineralCollectedAt?: string }).mineralCollectedAt && { mineralCollectedAt: String((o as { mineralCollectedAt: string }).mineralCollectedAt) }),
    ...((o as { paymentType?: string | null | undefined }).paymentType
      ? { paymentType: (o as { paymentType: "LC" | "BankTransfer" }).paymentType }
      : {}),
    ...(() => {
      const v = (o as { issuingBank?: string | null }).issuingBank;
      return v != null && String(v).length > 0 ? { issuingBank: String(v) } : {};
    })(),
    ...(() => {
      const v = (o as { lcAmount?: number | null }).lcAmount;
      return v != null ? { lcAmount: Number(v) } : {};
    })(),
    ...(() => {
      const v = (o as { lcExpiry?: string | null }).lcExpiry;
      return v != null && String(v).length > 0 ? { lcExpiry: String(v) } : {};
    })(),
    ...(() => {
      const v = (o as { lcTerms?: string | null }).lcTerms;
      return v != null && String(v).length > 0 ? { lcTerms: String(v) } : {};
    })(),
    ...(() => {
      const v = (o as { transferRef?: string | null }).transferRef;
      return v != null && String(v).length > 0 ? { transferRef: String(v) } : {};
    })(),
    ...(() => {
      const v = (o as { transferAmount?: number | null }).transferAmount;
      return v != null ? { transferAmount: Number(v) } : {};
    })(),
    ...(() => {
      const v = (o as { transferDate?: string | null }).transferDate;
      return v != null && String(v).length > 0 ? { transferDate: String(v) } : {};
    })(),
    ...(() => {
      const v = (o as { transferBankName?: string | null }).transferBankName;
      return v != null && String(v).length > 0 ? { transferBankName: String(v) } : {};
    })(),
    ...(() => {
      const v = (o as { bankName?: string | null }).bankName;
      return v != null && String(v).length > 0 ? { bankName: String(v) } : {};
    })(),
    ...(() => {
      const v = (o as { paymentNotes?: string | null }).paymentNotes;
      return v != null && String(v).length > 0 ? { paymentNotes: String(v) } : {};
    })(),
    ...(() => {
      const v = (o as { paymentIssuedAt?: string | null }).paymentIssuedAt;
      return v != null && String(v).length > 0 ? { paymentIssuedAt: String(v) } : {};
    })(),
    ...(() => {
      const v = (o as { completedAt?: string | null }).completedAt;
      return v != null && String(v).length > 0 ? { completedAt: String(v) } : {};
    })(),
    ...(() => {
      const v = (o as { mineralCollectedBy?: string | null }).mineralCollectedBy;
      return v != null && String(v).trim() ? { mineralCollectedBy: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { collectionCollectedBy?: string | null }).collectionCollectedBy;
      return v != null && String(v).trim() ? { collectionCollectedBy: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { collectionLocation?: string | null }).collectionLocation;
      return v != null && String(v).trim() ? { collectionLocation: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { collectionNotes?: string | null }).collectionNotes;
      return v != null && String(v).trim() ? { collectionNotes: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { transportCost?: number | null }).transportCost;
      return v != null && !Number.isNaN(Number(v)) ? { transportCost: Number(v) } : {};
    })(),
    ...(() => {
      const v = (o as { insuranceAmount?: number | null }).insuranceAmount;
      return v != null && !Number.isNaN(Number(v)) ? { insuranceAmount: Number(v) } : {};
    })(),
    ...(() => {
      const v = (o as { platformFee?: number | null }).platformFee;
      return v != null && !Number.isNaN(Number(v)) ? { platformFee: Number(v) } : {};
    })(),
    ...(() => {
      const v = (o as { paymentCurrency?: string | null }).paymentCurrency;
      return v != null && String(v).trim() ? { paymentCurrency: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { transferAccountNumber?: string | null }).transferAccountNumber;
      return v != null && String(v).trim() ? { transferAccountNumber: String(v).trim() } : {};
    })(),
    ...(() => {
      const v =
        (o as { swift?: string | null }).swift ??
        (o as { swiftBic?: string | null }).swiftBic;
      return v != null && String(v).trim() ? { swift: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { carrierName?: string | null }).carrierName ?? (o as { logisticsCarrier?: string | null }).logisticsCarrier;
      return v != null && String(v).trim() ? { carrierName: String(v).trim(), logisticsCarrier: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { trackingNumber?: string | null }).trackingNumber ?? (o as { logisticsTracking?: string | null }).logisticsTracking;
      return v != null && String(v).trim() ? { trackingNumber: String(v).trim(), logisticsTracking: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { trackingUrl?: string | null }).trackingUrl ?? (o as { logisticsTrackingUrl?: string | null }).logisticsTrackingUrl;
      return v != null && String(v).trim() ? { trackingUrl: String(v).trim(), logisticsTrackingUrl: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { paymentReleasedAt?: string | null }).paymentReleasedAt;
      return v != null && String(v).trim() ? { paymentReleasedAt: String(v) } : {};
    })(),
    ...(() => {
      const v = (o as { finalAmount?: string | number | null }).finalAmount;
      return v != null && String(v).trim() ? { finalAmount: typeof v === "number" ? String(v) : String(v).trim() } : {};
    })(),
    ...((o as { priceBreakdown?: Order["priceBreakdown"] }).priceBreakdown
      ? { priceBreakdown: (o as { priceBreakdown: Order["priceBreakdown"] }).priceBreakdown }
      : {}),
    ...(() => {
      const v = (o as { paymentMethod?: string | null }).paymentMethod;
      return v != null && String(v).trim() ? { paymentMethod: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { paymentReceivedAt?: string | null }).paymentReceivedAt;
      return v != null && String(v).trim() ? { paymentReceivedAt: String(v) } : {};
    })(),
    ...(() => {
      const v = (o as { paidAmount?: string | number | null }).paidAmount;
      return v != null && String(v).trim() ? { paidAmount: String(v) } : {};
    })(),
    ...(() => {
      const v = (o as { paidCurrency?: string | null }).paidCurrency;
      return v != null && String(v).trim() ? { paidCurrency: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { payerReference?: string | null }).payerReference;
      return v != null && String(v).trim() ? { payerReference: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { confirmationNote?: string | null }).confirmationNote;
      return v != null && String(v).trim() ? { confirmationNote: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { confirmedByAdmin?: string | null }).confirmedByAdmin;
      return v != null && String(v).trim() ? { confirmedByAdmin: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { confirmedAt?: string | null }).confirmedAt;
      return v != null && String(v).trim() ? { confirmedAt: String(v) } : {};
    })(),
    ...(() => {
      const v = (o as { logisticsConfirmedAt?: string | null }).logisticsConfirmedAt;
      return v != null && String(v).trim() ? { logisticsConfirmedAt: String(v) } : {};
    })(),
    ...(() => {
      const v = (o as { logisticsConfirmedBy?: string | null }).logisticsConfirmedBy;
      return v != null && String(v).trim() ? { logisticsConfirmedBy: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (o as { trackingSentAt?: string | null }).trackingSentAt;
      return v != null && String(v).trim() ? { trackingSentAt: String(v) } : {};
    })(),
    ...(() => {
      const v = (o as { completedBy?: string | null }).completedBy;
      return v != null && String(v).trim() ? { completedBy: String(v).trim() } : {};
    })(),
  };
}

export function shipmentToLogisticsDetails(s: ApiShipment): LogisticsDetails {
  const orderId = String(s.orderId ?? "").trim();
  return {
    orderId,
    carrierName: String(s.carrierName ?? s.carrier ?? "").trim(),
    trackingNumber: String(s.trackingNumber ?? "").trim(),
    trackingUrl: String(s.trackingUrl ?? "").trim(),
    qrPayload: String(s.trackingUrl ?? s.trackingNumber ?? "").trim(),
    contactPhone: String(s.contactPhone ?? "").trim(),
    contactEmail: String(s.contactEmail ?? "").trim(),
    notes: String(s.notes ?? "").trim(),
    shippingAmount: s.shippingAmount != null ? String(s.shippingAmount) : "",
    shippingCurrency: String(s.shippingCurrency ?? "USD").trim() || "USD",
    shipmentId: s.id,
    updatedAt: s.updatedAt
      ? new Date(String(s.updatedAt)).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
      : new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
  };
}

export function apiTransactionToStore(t: ApiTransaction): Transaction {
  const mineral = (t.mineral as string) || (t as { itemName?: string }).itemName || "—";
  const finalAmount = (t.finalAmount as string) || ((t as { total?: number }).total != null ? `$${Number((t as { total: number }).total).toLocaleString()}` : "$0");
  return {
    id: t.id,
    orderId: (t.orderId as string) || "",
    userId: (t as { userId?: string }).userId ?? undefined,
    orderType: (t.orderType as "Buy" | "Sell") || (t.type === "Sell" ? "Sell" : "Buy"),
    mineral,
    aiEstimate: (t.aiEstimate as string) || "$0",
    finalAmount,
    serviceFee: (t.serviceFee as string) || "$0",
    netAmount: (t.netAmount as string) || "$0",
    currency: (t.currency as string) || "USD",
    method: (t.method as Transaction["method"]) || "Bank Transfer",
    status: (t.status as Transaction["status"]) || ("Pending" as const),
    date: t.date ? String(t.date) : t.createdAt ? new Date(t.createdAt as string).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—",
    ...(t.createdAt && { createdAt: String(t.createdAt) }),
    time: (t.time as string) || "",
    paymentDetails: (t.paymentDetails as Transaction["paymentDetails"]) || {},
    settlementNote: (t.settlementNote as string) || "",
    adminNotes: (t.adminNotes as Transaction["adminNotes"]) || [],
    ...(t.payerCountry && { payerCountry: t.payerCountry as string }),
    ...(t.beneficiaryCountry && { beneficiaryCountry: t.beneficiaryCountry as string }),
    ...(t.isInternational !== undefined && { isInternational: t.isInternational as boolean }),
    ...(t.payoutId && { payoutId: t.payoutId as string }),
    ...((t as { paymentReceiptKey?: string }).paymentReceiptKey && { paymentReceiptKey: (t as { paymentReceiptKey: string }).paymentReceiptKey }),
    ...((t as { paymentReceiptFileName?: string }).paymentReceiptFileName && { paymentReceiptFileName: (t as { paymentReceiptFileName: string }).paymentReceiptFileName }),
    ...(() => {
      const v = (t as { paymentReceivedAt?: string | null }).paymentReceivedAt;
      return v != null && String(v).trim() ? { paymentReceivedAt: String(v) } : {};
    })(),
    ...(() => {
      const v = (t as { paidAmount?: string | number | null }).paidAmount;
      return v != null && String(v).trim() ? { paidAmount: String(v) } : {};
    })(),
    ...(() => {
      const v = (t as { paidCurrency?: string | null }).paidCurrency;
      return v != null && String(v).trim() ? { paidCurrency: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (t as { payerReference?: string | null }).payerReference;
      return v != null && String(v).trim() ? { payerReference: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (t as { confirmationNote?: string | null }).confirmationNote;
      return v != null && String(v).trim() ? { confirmationNote: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (t as { confirmedByAdmin?: string | null }).confirmedByAdmin;
      return v != null && String(v).trim() ? { confirmedByAdmin: String(v).trim() } : {};
    })(),
    ...(() => {
      const v = (t as { confirmedAt?: string | null }).confirmedAt;
      return v != null && String(v).trim() ? { confirmedAt: String(v) } : {};
    })(),
  };
}

function apiMineralToStore(m: ApiMineral): Mineral {
  const priceSource = m.price ?? (m as { priceDisplay?: string }).priceDisplay;
  const priceNum = priceSource ? parseFloat(String(priceSource).replace(/[^0-9.]/g, "")) || 0 : 0;
  const apiMineralTypes =
    Array.isArray(m.mineralTypes) && m.mineralTypes.length > 0 ? m.mineralTypes : [m.name];
  const apiInstitutionalBuyerCategories = Array.isArray(m.institutionalBuyerCategories)
    ? m.institutionalBuyerCategories
    : [];
  return {
    id: m.id,
    name: m.name,
    description: m.description || "",
    subProductDescription: (m as { subProductDescription?: string }).subProductDescription || "",
    heroImage: m.image || (m as { imageUrl?: string }).imageUrl || null,
    additionalImages: [],
    tags: [],
    mineralTypes: apiMineralTypes,
    badges: m.category ? [m.category] : [],
    category: m.category || "",
    subCategory: (m as { subCategory?: string }).subCategory || "",
    country: m.origin || "",
    region: "",
    sourceType: "Industrial",
    purity: m.purity ? parseFloat(String(m.purity).replace(/[^0-9.]/g, "")) || 0 : 0,
    blockchainRecordEnabled: false,
    verificationStatus: (m.verificationStatus === "Verified" || m.verificationStatus === "Pending" || m.verificationStatus === "Rejected"
      ? m.verificationStatus
      : "Verified") as "Verified" | "Pending" | "Rejected",
    marketInsightsEnabled: true,
    demandIndicator: "Medium",
    availableQuantity: typeof (m as { availableQuantity?: number }).availableQuantity === "number" ? (m as { availableQuantity: number }).availableQuantity : 0,
    availableQuantityUnit: normalizeUnitForForm((m as { availableQuantityUnit?: string }).availableQuantityUnit),
    minAllocation: typeof (m as { minAllocation?: number }).minAllocation === "number" ? (m as { minAllocation: number }).minAllocation : 10,
    minAllocationUnit: normalizeUnitForForm((m as { minAllocationUnit?: string }).minAllocationUnit),
    allocationLockDuration: 24,
    instantAllocation: false,
    basePrice: priceNum,
    currency: "USD",
    unit: normalizeUnitForForm(m.unit),
    ...(Array.isArray((m as { allowedUnits?: string[] }).allowedUnits) && (m as { allowedUnits: string[] }).allowedUnits.length > 0 && { allowedUnits: (m as { allowedUnits: string[] }).allowedUnits }),
    priceVisibility: true,
    platformFeePercent: 1,
    defaultTransportAmount: 0,
    kycRequired: true,
    regionRestrictions: [],
    visibleTo: ["Buyers", "Institutions"],
    institutionalBuyerCategories: apiInstitutionalBuyerCategories,
    ctaEnabled: true,
    ctaLabel: "Proceed to Allocation",
    createdAt: new Date(),
    availableForBuy: m.availableForBuy !== false,
    availableForSell: m.availableForSell !== false,
    availability:
      m.availability == null
        ? undefined
        : typeof m.availability === "string"
          ? parseAvailabilityFromString(m.availability)
          : (m.availability as Mineral["availability"]),
  };
}

function apiListingToMineralSubmission(
  l: ApiListing,
  getSellerName: (userId: string) => string,
  getMineralName: (mineralId: string) => string
): MineralSubmission {
  const mineralName = getMineralName(l.mineralId) || l.mineralId;
  const sellerName = getSellerName(l.userId) || l.userId;
  return {
    id: l.id,
    sellerId: l.userId,
    sellerName,
    sellerCompany: sellerName,
    mineralName,
    mineralCategory: l.category,
    mineralDescription: "",
    mineralType: mineralName,
    form: l.type || "Ore",
    quantity: l.quantity || 0,
    unit: l.unit || "kg",
    extractionYear: l.originYear || new Date().getFullYear(),
    location: { city: "", region: "", country: "" },
    photos: (l.photos || []).map((p, i) => ({
      id: `photo-${l.id}-${i}`,
      url: typeof p === "string" ? p : (p as { url?: string }).url || "",
      timestamp: new Date(),
      qualityScore: 0,
      flags: [] as ("Blur" | "Duplicate" | "Tampering Risk")[],
    })),
    status: (l.status === "approved" ? "Approved" : l.status === "rejected" ? "Rejected" : l.status === "draft" ? "Submitted" : l.status ? (l.status.charAt(0).toUpperCase() + l.status.slice(1)) as MineralSubmission["status"] : "Submitted") as MineralSubmission["status"],
    aiConfidenceScore: 0,
    reviewerNotes: "",
    blockchainProofEnabled: false,
    sgsStatus: "Not Sent",
    grossOfferValue: 0,
    platformFeePercent: 0,
    logisticsCost: 0,
    currency: "USD",
    settlementType: "Standard",
    escrowStatus: "Pending",
    paymentMode: "Bank Settlement",
    auditLog: [],
    createdAt: l.createdAt ? new Date(l.createdAt) : new Date(),
  };
}

function apiFacilityToStore(f: ApiFacility): Facility {
  return {
    id: f.id,
    name: f.name,
    street: f.street || "",
    city: f.city || "",
    state: f.state || "",
    postalCode: f.postalCode || "",
    country: f.country || "",
    phone: f.phone || "",
    email: f.email || "",
    status: f.status || "Active",
    isPrimary: f.isPrimary ?? false,
    isSaved: f.isSaved ?? true,
    permitNumber: f.permitNumber || "",
    addedVia: f.addedVia || "Dashboard",
    addedAt: f.addedAt || "",
    usageCount: f.usageCount || { buy: 0, sell: 0 },
    usageHistory: (f.usageHistory || []) as Facility["usageHistory"],
  };
}

export function apiCallHistoryToStore(c: ApiCallHistoryEntry): CallHistoryEntry {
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

const DashboardStoreContext = createContext<{ state: DashboardState; dispatch: React.Dispatch<DashboardAction>; refresh: () => Promise<void> } | null>(null);

async function hydrateFromApi(dispatch: React.Dispatch<DashboardAction>): Promise<void> {
  if (!isLoggedIn()) return;
  try {
    if (typeof sessionStorage !== "undefined" && !sessionStorage.getItem("mb-tx-normalized")) {
      normalizeLegacyTransactions({ all: true })
        .then(() => sessionStorage.setItem("mb-tx-normalized", "1"))
        .catch(() => {});
    }
    const [usersRes, ordersRes, txRes, payoutsRes, callbacksRes, supportRes, mineralsRes, listingsRes, facilitiesRes, callHistoryRes, artisanalRes, shipmentsRes, accessRequestsRes] = await Promise.allSettled([
          fetchUsers(200, 0),
          fetchAllOrders(),
          fetchAllTransactions(),
          fetchPayouts(),
          fetchCallbacks({ limit: 500 }),
          fetchSupportRequests(500),
          fetchMinerals(),
          fetchListings(),
          fetchFacilities(),
          fetchCallHistory(),
          fetchArtisanalProfiles(),
          fetchShipments(),
          fetchAccessRequests(),
        ]);

    const hydrate: Record<string, unknown> = {};

        const artisanalProfiles = (artisanalRes.status === "fulfilled" && Array.isArray(artisanalRes.value) ? artisanalRes.value : []) as { userId?: string }[];
        const artisanalUserIds = new Set<string>();
        artisanalProfiles.forEach((p) => { if (p.userId) artisanalUserIds.add(String(p.userId)); });
        const apiUsers = usersRes.status === "fulfilled" ? usersRes.value.users : null;
        const registryUsers = apiUsers
          ? apiUsers.map((u: ApiUser) => {
              const row = apiUserToRegistry(u);
              if (artisanalUserIds.has(u.id)) row.role = "Artisanal Collector";
              return row;
            })
          : null;
        if (registryUsers) hydrate.registryUsers = registryUsers;
        if (apiUsers) {
          const restricted = new Set<string>();
          const suspended = new Set<string>();
          apiUsers.forEach((u: ApiUser) => {
            const account = String(u.accountStatus || "active").toLowerCase();
            if (account === "restricted") restricted.add(u.id);
            if (account === "suspended") suspended.add(u.id);
          });
          hydrate.restrictedUserIds = restricted;
          hydrate.suspendedUserIds = suspended;
        }

        const minerals = mineralsRes.status === "fulfilled" ? (Array.isArray(mineralsRes.value) ? mineralsRes.value : []).map((m: ApiMineral) => apiMineralToStore(m)) : null;
        if (minerals) hydrate.minerals = minerals;

        const getSellerName = (userId: string) => (registryUsers?.find((r) => r.id === userId)?.name ?? userId);
        const getMineralName = (mineralId: string) => (minerals?.find((m) => m.id === mineralId)?.name ?? mineralId);
        if (listingsRes.status === "fulfilled") {
          const listings = Array.isArray(listingsRes.value) ? listingsRes.value : [];
          hydrate.mineralSubmissions = listings.map((l: ApiListing) => apiListingToMineralSubmission(l, getSellerName, getMineralName));
        }

        if (facilitiesRes.status === "fulfilled") {
          const facilities = Array.isArray(facilitiesRes.value) ? facilitiesRes.value : [];
          hydrate.facilities = facilities.map((f: ApiFacility) => apiFacilityToStore(f));
        }

        if (callHistoryRes.status === "fulfilled") {
          const callHistory = Array.isArray(callHistoryRes.value) ? callHistoryRes.value : [];
          hydrate.callHistory = callHistory.map((c: ApiCallHistoryEntry) => apiCallHistoryToStore(c));
        }

        if (accessRequestsRes.status === "fulfilled") {
          const list = Array.isArray(accessRequestsRes.value) ? accessRequestsRes.value : [];
          hydrate.accessRequests = list.map((r: ApiAccessRequest) => ({
            id: r.id,
            email: r.email,
            name: r.name,
            company: r.company,
            requestedRole: r.requestedRole,
            submittedAt: r.submittedAt,
            status: r.status,
          }));
        }

        if (ordersRes.status === "fulfilled") {
          const allOrders = ordersRes.value.map(apiOrderToStore);
          hydrate.buyOrders = allOrders.filter((o) => o.type === "Buy");
          hydrate.sellOrders = allOrders.filter((o) => o.type === "Sell");
        }
        if (shipmentsRes.status === "fulfilled") {
          const shipments = Array.isArray(shipmentsRes.value) ? shipmentsRes.value : [];
          const logisticsFromShipments: Record<string, LogisticsDetails> = {};
          for (const s of shipments) {
            const details = shipmentToLogisticsDetails(s);
            if (!details.orderId) continue;
            if (!logisticsFromShipments[details.orderId]) {
              logisticsFromShipments[details.orderId] = details;
            }
          }
          if (Object.keys(logisticsFromShipments).length > 0) {
            hydrate.logisticsDetails = logisticsFromShipments;
          }
        }
        if (txRes.status === "fulfilled") {
          hydrate.transactions = txRes.value.map(apiTransactionToStore);
        }
        if (payoutsRes.status === "fulfilled" && Array.isArray(payoutsRes.value)) {
          hydrate.payouts = payoutsRes.value.map((p) => ({
            id: p.id,
            label: p.label,
            date: p.date,
            totalAmount: p.totalAmount,
            currency: p.currency || "USD",
            transactionCount: p.transactionCount ?? 0,
            status: (p.status === "Reconciled" ? "Reconciled" : p.status === "Pending match" ? "Pending match" : "Settled") as "Settled" | "Pending match" | "Reconciled",
          }));
        }
        const mapApiToEnquiry = (t: ApiCallback | ApiSupportRequest): Enquiry => ({
          id: t.id,
          userId: t.userId,
          userPhone: (t as ApiCallback).userPhone,
          callHistoryId: (t as ApiCallback).callHistoryId,
          orderId: t.orderId || "",
          subject: t.subject || "Support ticket",
          preview: t.preview || "—",
          status: t.status === "Resolved" ? "Resolved" : t.status === "In Progress" ? "In Progress" : "Open",
          priority: t.type === "Callback" ? "High" : "Medium",
          time: (t as { time?: string }).time || (t.createdAt ? new Date(String(t.createdAt)).toLocaleDateString() : "—"),
          type: t.type || "Support",
          replies: Array.isArray(t.replies) ? t.replies : [],
        });
        const rawTickets: (ApiCallback | ApiSupportRequest)[] = [];
        if (callbacksRes.status === "fulfilled") rawTickets.push(...(callbacksRes.value || []));
        if (supportRes.status === "fulfilled") rawTickets.push(...(supportRes.value || []));
        if (rawTickets.length > 0) {
          rawTickets.sort((a, b) => {
            const ta = a.createdAt ? new Date(String(a.createdAt)).getTime() : 0;
            const tb = b.createdAt ? new Date(String(b.createdAt)).getTime() : 0;
            return tb - ta;
          });
          hydrate.enquiries = rawTickets.map(mapApiToEnquiry);
        }
    if (Object.keys(hydrate).length > 0) {
      dispatch({ type: "HYDRATE_API", payload: hydrate as Partial<DashboardState> });
    }
  } catch (err) {
    console.warn("[DashboardStore] API sync failed:", err);
  }
}

export function DashboardStoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(dashboardReducer, initialState);

  const refresh = React.useCallback(() => hydrateFromApi(dispatch), [dispatch]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!isLoggedIn()) return;
    const interval = setInterval(refresh, 60_000);
    return () => clearInterval(interval);
  }, [refresh]);

  return (
    <DashboardStoreContext.Provider value={{ state, dispatch, refresh }}>
      {children}
    </DashboardStoreContext.Provider>
  );
}

export function useDashboardStore() {
  const ctx = useContext(DashboardStoreContext);
  if (!ctx) throw new Error("useDashboardStore must be used within DashboardStoreProvider");
  return ctx;
}

export function useAllOrders(): Order[] {
  const { state } = useDashboardStore();
  return [...state.buyOrders, ...state.sellOrders];
}

export function getRegistryUserName(registryUsers: RegistryUserRow[], userId?: string): string {
  if (!userId) return "—";
  if (userId === "system") return "System";
  if (userId === "1") return "Admin";
  const u = registryUsers.find((r) => r.id === userId);
  return u ? u.name : "—";
}

/** Country string for analytics (buy: delivery vs facility; sell: facility). */
export function getOrderCountry(o: Order): string {
  if (o.type === "Buy") {
    return (o.deliveryLocation?.country ?? o.facility?.country ?? "").toLowerCase().trim();
  }
  return (o.facility?.country ?? "").toLowerCase().trim();
}

/** Derive whether an order is international (cross-border): buyer country ≠ facility/seller country. */
export function getOrderIsInternational(order: Order, registryUsers: RegistryUserRow[]): boolean {
  const buyerCountry = order.buyerCountry ?? (order.userId ? registryUsers.find((r) => r.id === order.userId)?.country : undefined);
  const sellerCountry = order.sellerCountry ?? order.facility?.country ?? order.deliveryLocation?.country;
  if (!buyerCountry || !sellerCountry) return false;
  return buyerCountry.trim() !== sellerCountry.trim();
}

/** Derive whether a transaction is international (from explicit flag or linked order). */
export function getTransactionIsInternational(
  tx: Transaction,
  allOrders: Order[],
  registryUsers: RegistryUserRow[]
): boolean {
  if (tx.isInternational === true) return true;
  const order = allOrders.find((o) => o.id === tx.orderId);
  if (order) return getOrderIsInternational(order, registryUsers);
  return !!(tx.payerCountry && tx.beneficiaryCountry && tx.payerCountry !== tx.beneficiaryCountry);
}

const EMPTY_USER_DETAILS: UserDetailSet = { loginActivity: [], devices: [], securityNotes: [], activityLog: [], videoCalls: [] };

export function getUserDetails(state: DashboardState, userId?: string): UserDetailSet {
  if (!userId) return EMPTY_USER_DETAILS;
  return state.userDetails[userId] ?? EMPTY_USER_DETAILS;
}

export function getVerificationLogForEntity(state: DashboardState, entityId: string, limit = 20): VerificationLogEntry[] {
  return state.verificationLog.filter((e) => e.entityId === entityId).slice(0, limit);
}

export function getKycVerificationResult(state: DashboardState, userId: string): KycVerificationResult | undefined {
  return state.kycVerificationResults[userId];
}

export function getLogisticsDetailsForOrder(state: DashboardState, orderId: string): LogisticsDetails | undefined {
  const byOrderKey = state.logisticsDetails[orderId];
  if (byOrderKey) return byOrderKey;
  return Object.values(state.logisticsDetails ?? {}).find((l) => l?.orderId === orderId);
}

/** 3rd party (testing & certification) details for an order. Edits in Partners → 3rd Party Details are synced to logisticsDetails so they appear in Order, Financial, and Transaction views. */
export function getPartnerThirdPartyForOrder(state: DashboardState, orderId: string): PartnerThirdPartyEntry | undefined {
  return state.partnerThirdPartyDetails.find((e) => e.orderId === orderId);
}

/** Normalize phone for matching (digits only). */
export function normalizePhone(phone: string): string {
  return (phone || "").replace(/\D/g, "");
}

/** Get call history for a specific phone number (all contacts to that number). */
export function getCallHistoryForPhone(state: DashboardState, phone: string): CallHistoryEntry[] {
  const norm = normalizePhone(phone);
  if (!norm) return [];
  return state.callHistory.filter((e) => e.normalizedPhone === norm);
}

export function useDashboardStats() {
  const { state } = useDashboardStore();
  const allOrders = [...state.buyOrders, ...state.sellOrders];
  const pendingOrdersList = allOrders.filter((o) => o.status !== "Completed" && o.status !== "Cancelled");
  const pendingOrders = pendingOrdersList.length;
  const completedTx = state.transactions.filter((t) => t.status === "Completed");
  const revenueSum = completedTx.reduce((sum, t) => {
    const n = parseFloat(t.finalAmount.replace(/[^0-9.-]/g, ""));
    return sum + (Number.isNaN(n) ? 0 : n);
  }, 0);
  const pendingSettlement = state.transactions.filter((t) => t.status === "Pending").reduce((sum, t) => {
    const n = parseFloat(t.finalAmount.replace(/[^0-9.-]/g, ""));
    return sum + (Number.isNaN(n) ? 0 : n);
  }, 0);
  const usersUnderReview = state.registryUsers.filter((u) => u.status === "Under Review").length;
  const totalUsers = state.registryUsers.length;
  const recentOrders = allOrders.slice(0, 5);
  const recentTransactions = state.transactions.slice(0, 5);
  const hasFailedTx = state.transactions.some((t) => t.status === "Failed");
  const openEnquiriesCount = state.enquiries.filter((e) => e.status !== "Resolved").length;
  /** Callback requests from the app (user requested a call back) — shown in Enquiry & Support and on Dashboard. */
  const callbackRequestsCount = state.enquiries.filter((e) => e.type === "Callback" && e.status !== "Resolved").length;
  return {
    totalUsers,
    pendingOrders,
    openEnquiriesCount,
    callbackRequestsCount,
    revenueSum,
    pendingSettlement,
    usersUnderReview,
    recentOrders,
    recentTransactions,
    hasFailedTx,
  };
}
