import { getDbRepo } from "@/lib/db/repository";
import type { NotificationItem, NotificationType } from "@/types/database";

export function isEmailDeliveryConfigured(): boolean {
  const provider = process.env.EMAIL_PROVIDER?.trim().toLowerCase();
  if (provider === "resend" && process.env.RESEND_API_KEY?.trim()) return true;
  if (
    provider === "smtp" &&
    process.env.SMTP_HOST?.trim() &&
    process.env.SMTP_USER?.trim() &&
    process.env.SMTP_PASS?.trim()
  ) {
    return true;
  }
  return false;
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
    } catch {
      // Fall through to simulator record if provider call fails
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
  privateEmail?: boolean;
}): Promise<NotificationItem> {
  const emailSubject = params.emailSubject ?? `[DigitalEstate] ${params.title}`;
  const emailBody = params.emailBody ?? params.message;

  let deliveryChannel: "in_app" | "email_provider" | "dev_simulator" = "in_app";
  if (params.userEmail) {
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
    email_preview: params.privateEmail ? null :
      params.userEmail && deliveryChannel === "dev_simulator"
        ? `[SIMULATED EMAIL to ${params.userEmail}] ${emailBody}`
        : params.userEmail
          ? emailBody
          : null,
  });
}
