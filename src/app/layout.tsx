import type { Metadata } from "next";
import "./globals.css";
import { PageMotion } from "@/components/layout/page-motion";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { AccessibilityProvider } from "@/components/providers/accessibility-provider";
import { ToastProvider } from "@/components/providers/toast-provider";
import { Analytics } from "@vercel/analytics/next";

export const metadata: Metadata = {
  title: {
    default: "DigitalEstate — Protect what matters. Preserve what remains.",
    template: "%s | DigitalEstate",
  },
  description:
    "Encrypted digital legacy vault, periodic safety check-ins, and multi-person emergency verification.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="antialiased selection:bg-[var(--accent)] selection:text-[#0B0B0C]">
        <ThemeProvider>
          <AccessibilityProvider>
            <PageMotion />
            <ToastProvider>
              <div id="estate-content">{children}</div>
            </ToastProvider>
          </AccessibilityProvider>
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}
