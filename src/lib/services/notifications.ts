import nodemailer from "nodemailer";
import { getAppUrl } from "@/lib/config";
import { isEmailDeliveryConfigured } from "@/lib/email-config";
import { getDbRepo } from "@/lib/db/repository";
import { safeRelativePath } from "@/lib/safe-relative-path";
import type { NotificationItem, NotificationType } from "@/types/database";

type Delivery = { channel: NotificationItem["delivery_channel"]; ok: boolean; error?: string };

async function sendViaConfiguredProvider(to: string, subject: string, text: string, type: NotificationType): Promise<Delivery> {
  const smtp = process.env.EMAIL_PROVIDER?.trim().toLowerCase() === "smtp";
  const from = process.env.EMAIL_FROM?.trim() || (smtp && process.env.SMTP_USER?.trim()) || "DigitalEstate <noreply@digitalestate.local>";
  try {
    if (!isEmailDeliveryConfigured()) {
      if (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") {
        return { channel: "dev_simulator", ok: true };
      }
      throw new Error("Provider unavailable");
    }
    if (smtp) {
      const port = Number(process.env.SMTP_PORT || 587);
      const transport = nodemailer.createTransport({
        host: process.env.SMTP_HOST!, port, secure: port === 465, requireTLS: port !== 465,
        auth: { user: process.env.SMTP_USER!, pass: process.env.SMTP_PASS! },
        connectionTimeout: 10000, socketTimeout: 15000,
      });
      await transport.sendMail({ from, to, subject, text });
    } else {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST", signal: AbortSignal.timeout(10000),
        headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY?.trim(), "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [to], subject, text }),
      });
      if (!response.ok) throw new Error("Delivery failed");
    }
    return { channel: "email_provider", ok: true };
  } catch (error) {
    if (smtp && error instanceof Error) {
      const { code, responseCode } = error as Error & { code?: string; responseCode?: number };
      console.warn("SMTP email delivery failed", { code, responseCode });
    } else console.error("Email delivery failed", type);
    return { channel: "email_failed", ok: false, error: "Delivery failed" };
  }
}

interface NotificationInput {
  userId: string;
  userEmail?: string;
  emailProfile?: boolean;
  estateId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl?: string | null;
  emailSubject?: string;
  emailBody?: string;
  sensitive?: boolean;
}

export async function dispatchNotification(params: NotificationInput): Promise<NotificationItem> {
  const actionUrl = safeRelativePath(params.actionUrl);
  if (params.actionUrl != null && !actionUrl) throw new Error("Notification links must be relative paths.");
  const subject = params.emailSubject ?? "[DigitalEstate] " + params.title;
  const url = actionUrl ? new URL(actionUrl, getAppUrl()).href : null;
  const body = params.emailBody ?? params.message + (url ? "\n\n" + url : "");
  const result: Delivery = params.userEmail
    ? await sendViaConfiguredProvider(params.userEmail, subject, body, params.type)
    : { channel: "in_app", ok: true };
  const redact = params.sensitive && !(process.env.NODE_ENV === "development" && result.channel === "dev_simulator");
  return getDbRepo().createNotification({
    user_id: params.userId, estate_id: params.estateId ?? null, type: params.type,
    title: params.title, message: params.message, action_url: redact ? null : actionUrl,
    delivery_channel: result.channel, delivery_error: result.error ?? null,
    email_subject: params.userEmail ? subject : null,
    email_preview: redact ? "[link redacted]" : params.userEmail ? body : null,
  });
}

export async function safeDispatch(params: NotificationInput) {
  try {
    if (params.emailProfile) {
      const profile = await getDbRepo().getProfileById(params.userId).catch(() => null);
      return await dispatchNotification({ ...params, userEmail: profile?.email });
    }
    return await dispatchNotification(params);
  } catch {
    console.error("Notification persistence failed", params.type);
    return null;
  }
}

export async function sendInvitationEmail(email: string, name: string, role: "beneficiary" | "verifier", url: string) {
  const relativeUrl = safeRelativePath(url);
  if (!relativeUrl) throw new Error("Notification links must be relative paths.");
  return sendViaConfiguredProvider(email, "DigitalEstate invitation",
    "Hello " + name + ", you have been invited as a " + role + ". " + new URL(relativeUrl, getAppUrl()).href,
    role === "beneficiary" ? "beneficiary_invitation" : "verifier_invitation");
}

export async function retryCriticalNotifications(now = new Date()) {
  if (!isEmailDeliveryConfigured()) return;
  const repo = getDbRepo();
  const batch = await repo.claimFailedNotifications(new Date(now.getTime() - 1800000).toISOString(), now.toISOString());
  for (const item of batch) {
    try {
      if (item.action_url !== null && !safeRelativePath(item.action_url)) continue;
      const recipient = await repo.getProfileById(item.user_id);
      if (!recipient || recipient.account_status !== "active") continue;
      const result = await sendViaConfiguredProvider(recipient.email, item.email_subject ?? item.title,
        item.email_preview ?? item.message, item.type);
      if (result.ok) await repo.markEmailDelivered(item.id);
    } catch {
      console.error("Notification retry failed", item.type);
    }
  }
}
