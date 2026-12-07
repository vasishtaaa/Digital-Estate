import type { Metadata } from "next";
import "./globals.css";
import { PageMotion } from "@/components/layout/page-motion";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { ToastProvider } from "@/components/providers/toast-provider";

// Each document must use the nonce generated for its own request.
export const dynamic = "force-dynamic";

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
      <body className="antialiased selection:bg-emerald-500/30 selection:text-emerald-200">
        <ThemeProvider>
          <PageMotion />
          <ToastProvider>
            <div id="estate-content">{children}</div>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
