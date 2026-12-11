import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Newsreader } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import { PageMotion } from "@/components/layout/page-motion";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { ToastProvider } from "@/components/providers/toast-provider";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";

const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter", display: "swap" });
const newsreader = Newsreader({
  subsets: ["latin", "latin-ext"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  display: "swap",
});
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains-mono", display: "swap" });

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

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F5F0" },
    { media: "(prefers-color-scheme: dark)", color: "#0B100E" },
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
      data-theme={theme === "system" ? undefined : theme}
      className={`${inter.variable} ${newsreader.variable} ${mono.variable}`}
    >
      <body className="antialiased selection:bg-accent-soft selection:text-ink">
        <ThemeProvider initialTheme={theme}>
          <PageMotion />
          <ToastProvider>
            <div id="estate-content">{children}</div>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
