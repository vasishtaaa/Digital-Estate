import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createTransport: vi.fn(),
  sendMail: vi.fn(),
  createNotification: vi.fn(),
}));

vi.mock("nodemailer", () => ({
  default: { createTransport: mocks.createTransport },
}));

vi.mock("@/lib/db/repository", () => ({
  getDbRepo: () => ({ createNotification: mocks.createNotification }),
}));

import {
  dispatchNotification,
} from "@/lib/services/notifications";
import { isEmailDeliveryConfigured } from "@/lib/email-config";

const notification = {
  userId: "user-1",
  userEmail: "person@example.com",
  type: "suspicious_activity" as const,
  title: "Test email",
  message: "Test notification",
  emailSubject: "Test subject",
  emailBody: "Test body",
};

describe("SMTP notification delivery", () => {
  beforeEach(() => {
    vi.stubEnv("EMAIL_PROVIDER", "smtp");
    vi.stubEnv("EMAIL_FROM", "");
    vi.stubEnv("SMTP_HOST", "smtp.example.com");
    vi.stubEnv("SMTP_PORT", "587");
    vi.stubEnv("SMTP_USER", "mailer@example.com");
    vi.stubEnv("SMTP_PASS", "test-password");
    vi.clearAllMocks();
    mocks.createTransport.mockReturnValue({ sendMail: mocks.sendMail });
    mocks.sendMail.mockResolvedValue({});
    mocks.createNotification.mockResolvedValue({});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("sends through SMTP with STARTTLS and the authenticated address as the default sender", async () => {
    expect(isEmailDeliveryConfigured()).toBe(true);

    await dispatchNotification(notification);

    expect(mocks.createTransport).toHaveBeenCalledWith({
      host: "smtp.example.com",
      port: 587,
      secure: false,
      requireTLS: true,
      connectionTimeout: 10000, socketTimeout: 15000,
      auth: { user: "mailer@example.com", pass: "test-password" },
    });
    expect(mocks.sendMail).toHaveBeenCalledWith({
      from: "mailer@example.com",
      to: "person@example.com",
      subject: "Test subject",
      text: "Test body",
    });
    expect(mocks.createNotification).toHaveBeenCalledWith(
      expect.objectContaining({ delivery_channel: "email_provider" })
    );
  });

  it("uses implicit TLS for SMTP port 465", async () => {
    vi.stubEnv("SMTP_PORT", "465");

    await dispatchNotification(notification);

    expect(mocks.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ port: 465, secure: true, requireTLS: false })
    );
  });

  it("records a failed notification and logs a safe error code when SMTP fails", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    mocks.sendMail.mockRejectedValue(
      Object.assign(new Error("SMTP authentication failed"), {
        code: "EAUTH",
        responseCode: 535,
      })
    );

    await dispatchNotification(notification);

    expect(warning).toHaveBeenCalledWith("SMTP email delivery failed", {
      code: "EAUTH",
      responseCode: 535,
    });
    expect(mocks.createNotification).toHaveBeenCalledWith(
      expect.objectContaining({ delivery_channel: "email_failed" })
    );
  });

  it("rejects invalid SMTP port configuration", () => {
    vi.stubEnv("SMTP_PORT", "not-a-port");

    expect(isEmailDeliveryConfigured()).toBe(false);
  });
});
