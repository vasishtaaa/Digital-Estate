import nodemailer from "nodemailer";
import { getDbRepo } from "@/lib/db/repository";
import type { NotificationItem, NotificationType } from "@/types/database";

type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
};

function getSmtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const portValue = process.env.SMTP_PORT?.trim();
  const port = portValue ? Number(portValue) : 587;

  if (
    !host ||
    !user ||
    !pass ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65_535
  ) {
    return null;
  }

  return { host, port, secure: port === 465, user, pass };
}

function getMailErrorDetails(error: unknown): {
  code?: string;
  responseCode?: number;
} {
  if (typeof error !== "object" || error === null) return {};
  const details: { code?: string; responseCode?: number } = {};
  if ("code" in error && typeof error.code === "string") {
    details.code = error.code;
  }
  if ("responseCode" in error && typeof error.responseCode === "number") {
    details.responseCode = error.responseCode;
  }
  return details;
}

export function isEmailDeliveryConfigured(): boolean {
  const provider = process.env.EMAIL_PROVIDER?.trim().toLowerCase();
  if (provider === "resend" && process.env.RESEND_API_KEY?.trim()) return true;
  return provider === "smtp" && getSmtpConfig() !== null;
}

async function sendViaConfiguredProvider(
  toEmail: string,
  subject: string,
  textBody: string
): Promise<"email_provider" | "dev_simulator"> {
  const provider = process.env.EMAIL_PROVIDER?.trim().toLowerCase();
  const from = process.env.EMAIL_FROM?.trim() || "DigitalEstate <noreply@digitalestate.local>";

  if (provider === "resend" && process.env.RESEND_API_KEY?.trim()) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [toEmail],
          subject,
          text: textBody,
        }),
      });
      if (res.ok) return "email_provider";
      console.warn("Resend email delivery failed", { status: res.status });
    } catch (error) {
      console.warn("Resend email delivery failed", getMailErrorDetails(error));
    }
  }

  if (provider === "smtp") {
    const smtp = getSmtpConfig();
    if (smtp) {
      try {
        const transporter = nodemailer.createTransport({
          host: smtp.host,
          port: smtp.port,
          secure: smtp.secure,
          requireTLS: !smtp.secure,
          auth: { user: smtp.user, pass: smtp.pass },
        });
        await transporter.sendMail({
          from: process.env.EMAIL_FROM?.trim() || smtp.user,
          to: toEmail,
          subject,
          text: textBody,
        });
        return "email_provider";
      } catch (error) {
        console.warn("SMTP email delivery failed", getMailErrorDetails(error));
      }
    }
  }

  return "dev_simulator";
}

export async function dispatchNotification(params: {
  userId: string;
  userEmail?: string;
  estateId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl?: string | null;
  emailSubject?: string;
  emailBody?: string;
}): Promise<NotificationItem> {
  const emailSubject = params.emailSubject ?? `[DigitalEstate] ${params.title}`;
  const emailBody = params.emailBody ?? params.message;

  let deliveryChannel: "in_app" | "email_provider" | "dev_simulator" = "in_app";
  if (params.userEmail) {
    const provider = process.env.EMAIL_PROVIDER?.trim().toLowerCase();
    if (
      (provider === "smtp" || provider === "resend") &&
      !isEmailDeliveryConfigured()
    ) {
      console.warn("Email delivery provider is selected but its configuration is incomplete", {
        provider,
      });
    }
    deliveryChannel = isEmailDeliveryConfigured()
      ? await sendViaConfiguredProvider(params.userEmail, emailSubject, emailBody)
      : "dev_simulator";
  }

  return getDbRepo().createNotification({
    user_id: params.userId,
    estate_id: params.estateId ?? null,
    type: params.type,
    title: params.title,
    message: params.message,
    action_url: params.actionUrl ?? null,
    delivery_channel: deliveryChannel,
    email_subject: params.userEmail ? emailSubject : null,
    email_preview:
      params.userEmail && deliveryChannel === "dev_simulator"
        ? `[SIMULATED EMAIL to ${params.userEmail}] ${emailBody}`
        : params.userEmail
          ? emailBody
          : null,
  });
}
