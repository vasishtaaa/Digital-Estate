export function isEmailDeliveryConfigured() {
  const provider = process.env.EMAIL_PROVIDER?.trim().toLowerCase();
  if (provider === "resend") return Boolean(process.env.RESEND_API_KEY?.trim());
  const port = Number(process.env.SMTP_PORT || 587);
  return provider === "smtp" && Number.isInteger(port) && port > 0 && port <= 65535 &&
    Boolean(process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
}
