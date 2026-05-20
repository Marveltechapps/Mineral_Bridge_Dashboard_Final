/**
 * Deliver messages to app users on exactly one channel (or both for app+email).
 * Email uses backend Resend (RESEND_FROM — official Mineral Bridge sender).
 */

import { sendNotificationToUser } from "./dashboardApi";

export type UserDeliveryChannel = "app" | "email" | "both" | "sms" | "whatsapp";

export interface DeliverUserMessageInput {
  userId: string;
  title: string;
  body: string;
  channel: UserDeliveryChannel;
  link?: string;
  data?: Record<string, unknown>;
}

export interface DeliverUserMessageResult {
  success: boolean;
  sent?: boolean;
  emailSent?: boolean;
  pushSent?: boolean;
  smsSent?: boolean;
  whatsappSent?: boolean;
  channel?: string;
}

export async function deliverUserMessage(
  input: DeliverUserMessageInput,
): Promise<DeliverUserMessageResult> {
  const { userId, title, body, channel, link, data } = input;
  if (!userId?.trim()) {
    throw new Error("User id is required to send a notification.");
  }
  return sendNotificationToUser(userId.trim(), {
    title: title.trim(),
    body: body.trim(),
    channel,
    link: link?.trim() || undefined,
    data,
  });
}

/** User-facing toast text after a channel send attempt. */
export function describeDeliveryResult(
  channel: UserDeliveryChannel,
  result: DeliverUserMessageResult,
): { title: string; description: string; variant?: "success" | "error" } {
  if (channel === "email") {
    if (result.emailSent) {
      return {
        title: "Email sent",
        description: "Delivered from Mineral Bridge (official dashboard mail).",
        variant: "success",
      };
    }
    return {
      title: "Email not sent",
      description: "Check that the user has an email and Resend is configured on the server.",
      variant: "error",
    };
  }
  if (channel === "app") {
    return {
      title: "App notification sent",
      description: result.pushSent
        ? "Saved to the user inbox and push sent when a device token exists."
        : "Saved to the user inbox.",
      variant: "success",
    };
  }
  if (channel === "both") {
    const parts: string[] = [];
    if (result.pushSent) parts.push("app");
    if (result.emailSent) parts.push("official email");
    return {
      title: parts.length ? "Sent" : "Partially sent",
      description: parts.length
        ? `Delivered via ${parts.join(" and ")}.`
        : "App or email delivery failed — check user contact details and server config.",
      variant: parts.length ? "success" : "error",
    };
  }
  if (channel === "sms") {
    return result.smsSent
      ? { title: "SMS sent", description: "Message sent to the user's phone via Twilio.", variant: "success" }
      : { title: "SMS failed", description: "Check user phone and Twilio SMS settings on the server.", variant: "error" };
  }
  if (channel === "whatsapp") {
    return result.whatsappSent
      ? {
          title: "WhatsApp sent",
          description: "Message sent to the user's WhatsApp via Twilio.",
          variant: "success",
        }
      : {
          title: "WhatsApp failed",
          description: "Check user phone and Twilio WhatsApp settings on the server.",
          variant: "error",
        };
  }
  return { title: "Sent", description: "", variant: "success" };
}
