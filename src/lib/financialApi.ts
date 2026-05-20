/**
 * Financial & Reporting API layer.
 * When VITE_FINANCIAL_API_URL is set, calls backend /api/financial/*; otherwise uses mock.
 */

import type { DashboardAction, Order } from "../store/dashboardStore";
import { apiCallHistoryToStore } from "../store/dashboardStore";
import { createCallHistory, updateOrder as apiUpdateOrder } from "./dashboardApi";
import {
  deliverUserMessage,
  type DeliverUserMessageResult,
  type UserDeliveryChannel,
} from "./userChannelDelivery";

const API_BASE =
  (typeof import.meta !== "undefined" && (import.meta as { env?: { VITE_FINANCIAL_API_URL?: string } }).env?.VITE_FINANCIAL_API_URL) ||
  "";
const financialApi = (path: string) => `${API_BASE.replace(/\/$/, "")}/api/financial${path.startsWith("/") ? path : `/${path}`}`;

export type FinancialFlowStep =
  | "send-qr"
  | "call-buyer"
  | "reserve-escrow"
  | "testing"
  | "lc-issued"
  | "release";

export const FLOW_STEPS: { id: FinancialFlowStep; label: string }[] = [
  { id: "send-qr", label: "Send QR" },
  { id: "call-buyer", label: "Call Buyer" },
  { id: "reserve-escrow", label: "Reserve Escrow" },
  { id: "testing", label: "Testing" },
  { id: "lc-issued", label: "LC Issued" },
  { id: "release", label: "Release Payment" },
];

export const SELL_FLOW_STEPS: { id: FinancialFlowStep; label: string }[] = [
  { id: "send-qr", label: "Order Submitted" },
  { id: "testing", label: "Testing" },
  { id: "lc-issued", label: "Payment / LC Issued" },
  { id: "reserve-escrow", label: "Collection" },
  { id: "release", label: "Payment Released" },
];

export function getFinancialFlowSteps(orderType?: "Buy" | "Sell"): { id: FinancialFlowStep; label: string }[] {
  return orderType === "Sell" ? SELL_FLOW_STEPS : FLOW_STEPS;
}

export interface SendQrPayload {
  transactionId: string;
  orderId: string;
  userId: string;
  channel: "email" | "whatsapp";
  dispatch: React.Dispatch<DashboardAction>;
}
export interface CallBuyerPayload {
  transactionId: string;
  orderId: string;
  userId: string;
  phone?: string;
  action: "voice" | "sms";
  dispatch: React.Dispatch<DashboardAction>;
}
export interface ReserveEscrowPayload {
  transactionId: string;
  orderId: string;
  amount: number;
  currency: string;
  dispatch: React.Dispatch<DashboardAction>;
}
export interface TestingPayload {
  transactionId: string;
  orderId: string;
  orderType: "Buy" | "Sell";
  lab: string;
  resultSummary?: string;
  dispatch: React.Dispatch<DashboardAction>;
}
export interface LcIssuePayload {
  transactionId: string;
  orderId: string;
  orderType: "Buy" | "Sell";
  lcNumber: string;
  dispatch: React.Dispatch<DashboardAction>;
}
export interface ReleasePayload {
  transactionId: string;
  orderId: string;
  orderType?: "Buy" | "Sell";
  dispatch: React.Dispatch<DashboardAction>;
}

/** Generate QR, persist on order, and deliver via official email (Resend) or WhatsApp (Twilio) only on the selected channel. */
export async function sendQr(
  payload: SendQrPayload,
): Promise<{
  success: boolean;
  qrData?: string;
  deliveryChannel: UserDeliveryChannel;
  delivery: DeliverUserMessageResult;
}> {
  const { orderId, userId, channel } = payload;
  const qrData = `https://app.mineralbridge.com/order/${orderId}`;
  if (API_BASE) {
    const res = await fetch(financialApi("/send-qr"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transactionId: payload.transactionId, orderId, channel, userId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Send QR failed");
    return {
      success: true,
      qrData: data.qrData ?? qrData,
      deliveryChannel: channel,
      delivery: { success: true, sent: true },
    };
  }
  await apiUpdateOrder(orderId, {
    qrSentAt: new Date().toISOString(),
    qrChannel: channel,
    paymentQrUrl: qrData,
  });
  const deliveryChannel: UserDeliveryChannel = channel === "email" ? "email" : "whatsapp";
  const delivery = await deliverUserMessage({
    userId,
    title: "Your Mineral Bridge payment QR",
    body: "Scan or open the link below to continue your buy order payment.",
    channel: deliveryChannel,
    link: qrData,
    data: { type: "payment_qr", orderId },
  });
  return { success: true, qrData, deliveryChannel, delivery };
}

/** Voice logs call history; SMS sends via Twilio to the buyer phone only (dashboard API). */
export async function callBuyer(payload: CallBuyerPayload): Promise<{ success: boolean }> {
  const { transactionId, orderId, userId, phone, action, dispatch } = payload;
  if (API_BASE) {
    const res = await fetch(financialApi("/call-buyer"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transactionId, orderId, action, userId, phone }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Call buyer failed");
    return { success: true };
  }
  const phoneForLog = phone?.trim() || "—";
  if (action === "sms") {
    await deliverUserMessage({
      userId,
      title: "Mineral Bridge — order update",
      body: "Please check your buy order in the Mineral Bridge app or reply if you need assistance.",
      channel: "sms",
      data: { type: "call_buyer_sms", orderId },
    });
    const entry = await createCallHistory({
      phoneNumber: phoneForLog,
      orderId,
      note: "SMS sent to buyer from financial flow",
      contactMethod: "Mobile",
      type: "call",
      status: "verified",
    });
    dispatch({ type: "ADD_CALL_HISTORY", payload: apiCallHistoryToStore(entry) });
  } else {
    const note = "Outbound call to buyer (voice)";
    const entry = await createCallHistory({
      phoneNumber: phoneForLog,
      orderId,
      note,
      contactMethod: "Mobile",
      type: "call",
      status: "verified",
    });
    dispatch({ type: "ADD_CALL_HISTORY", payload: apiCallHistoryToStore(entry) });
    if (phone?.trim()) {
      window.open(`tel:${phone.replace(/\s/g, "")}`, "_self");
    }
  }
  await apiUpdateOrder(orderId, { lastBuyerContactAt: new Date().toISOString() });
  return { success: true };
}

/** Stripe escrow. Persists escrow fields on dashboard order when no separate financial API. */
export async function reserveEscrow(payload: ReserveEscrowPayload): Promise<{ success: boolean }> {
  const { transactionId, orderId, amount, currency, dispatch } = payload;
  if (API_BASE) {
    const res = await fetch(financialApi("/reserve-escrow"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transactionId, orderId, amount, currency }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Reserve escrow failed");
    return { success: true };
  }
  await apiUpdateOrder(orderId, {
    escrowStatus: "Reserved",
    escrowAmount: amount,
    escrowCurrency: currency,
    currentStep: 4,
  });
  dispatch({
    type: "UPDATE_ORDER",
    payload: { id: orderId, escrowStatus: "Reserved", currentStep: 4 } as Order,
  });
  return { success: true };
}

/** SGS/lab assignment. Sell orders persist via dashboard PATCH; buy uses financial API or mock. */
export async function submitTesting(payload: TestingPayload): Promise<{ success: boolean }> {
  const { orderId, orderType, lab, resultSummary, dispatch } = payload;
  const summary = resultSummary ?? `Lab: ${lab}`;
  if (orderType === "Sell" || !API_BASE) {
    await apiUpdateOrder(orderId, {
      testingLab: lab,
      testingResultSummary: summary,
      status: "Testing Scheduled",
    });
  } else if (API_BASE) {
    const res = await fetch(financialApi("/testing"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, lab, resultSummary: summary }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Testing assign failed");
  } else {
    await new Promise((r) => setTimeout(r, 400));
  }
  dispatch({
    type: "SET_ORDER_TESTING",
    payload: { orderId, type: orderType, testingLab: lab, testingResultSummary: summary },
  });
  return { success: true };
}

/** LC issue. Sell orders persist via dashboard PATCH. */
export async function issueLc(payload: LcIssuePayload): Promise<{ success: boolean }> {
  const { orderId, orderType, lcNumber, dispatch } = payload;
  if (orderType === "Sell" || !API_BASE) {
    await apiUpdateOrder(orderId, {
      lcNumber,
      status: "Payment Initiated",
      paymentType: "LC",
    });
  } else if (API_BASE) {
    const res = await fetch(financialApi("/lc-issued"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, lcNumber }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "LC issue failed");
  } else {
    await new Promise((r) => setTimeout(r, 400));
  }
  dispatch({
    type: "SET_ORDER_LC",
    payload: { orderId, type: orderType, lcNumber },
  });
  return { success: true };
}

/** Release payment. Sell orders mark order completed fields on dashboard API. */
export async function releasePayment(payload: ReleasePayload): Promise<{ success: boolean }> {
  const { orderId, orderType } = payload;
  if (orderType === "Sell" || !API_BASE) {
    await apiUpdateOrder(orderId, {
      status: "Order Completed",
      escrowStatus: "Released",
      paymentReleasedAt: new Date().toISOString(),
      currentStep: 6,
    });
  } else if (API_BASE) {
    const res = await fetch(financialApi("/release"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Release failed");
  } else {
    await new Promise((r) => setTimeout(r, 500));
  }
  return { success: true };
}
