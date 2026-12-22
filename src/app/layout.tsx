import { PublicAnalytics } from "@/components/providers/public-analytics";
import { AccessibilityProvider } from "@/components/providers/accessibility-provider";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import "./globals.css";
import { SessionVaultProvider } from "@/components/layout/session-vault";
import { PageMotion } from "@/components/layout/page-motion";
import { Preloader } from "@/components/layout/preloader";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { ToastProvider } from "@/components/providers/toast-provider";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";

const inter = localFont({
  src: "./fonts/inter/files/inter-latin-wght-normal.woff2", variable: "--font-inter", weight: "100 900",
});
const editorial = localFont({
  src: "./fonts/newsreader/files/newsreader-latin-wght-normal.woff2", variable: "--font-newsreader",
  weight: "200 800", adjustFontFallback: "Times New Roman",
});
const mono = localFont({
  src: "./fonts/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2", variable: "--font-jetbrains-mono",
  weight: "100 800", preload: false,
});

// Each document must use the nonce generated for its own request.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "DigitalEstate — Protect what matters. Pass it on.",
    template: "%s | DigitalEstate",
  },
  description:
    "Encrypted digital legacy vault, periodic safety check-ins, and multi-person emergency verification.",
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF7EF" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      data-theme={theme === "system" ? undefined : theme}
      className={`${inter.variable} ${editorial.variable} ${mono.variable}`}
    >
      <body className="antialiased selection:bg-accent-soft selection:text-ink">
        <Preloader />
        <svg aria-hidden="true" width="0" height="0" className="pointer-events-none absolute">
          <defs>
            <filter id="estate-glass-refraction" x="-10%" y="-25%" width="120%" height="150%" colorInterpolationFilters="sRGB">
              <feTurbulence type="fractalNoise" baseFrequency="0.012 0.035" numOctaves="1" seed="5" result="surface" />
              <feDisplacementMap in="SourceGraphic" in2="surface" scale="11" xChannelSelector="R" yChannelSelector="G" />
            </filter>
          </defs>
        </svg>
        <ThemeProvider initialTheme={theme}>
          <AccessibilityProvider>
            <PageMotion />
            <ToastProvider>
              <SessionVaultProvider>
                <div id="estate-content">{children}</div>
              </SessionVaultProvider>
            </ToastProvider>
            <PublicAnalytics />
          </AccessibilityProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
