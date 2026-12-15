
import type { NextConfig } from "next";

const allowedDevOrigins =
  process.env.NEXT_ALLOWED_DEV_ORIGINS?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean) ?? [];
const openerPolicyHeaders =
  process.env.NODE_ENV === "production"
    ? [{ key: "Cross-Origin-Opener-Policy", value: "same-origin" }]
    : [];

function connectionPolicy() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!url || !url.startsWith("https://")) return "connect-src 'self'";
  const { host } = new URL(url);
  return `connect-src 'self' https://${host} wss://${host}`;
}

const nextConfig: NextConfig = {
  distDir: process.env.DIGITALESTATE_NEXT_DIST || ".next",
  allowedDevOrigins,

  turbopack: {
    root: process.cwd(),
  },

  images: {
    unoptimized: true,
  },

  async headers() {
    const baseCsp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://va.vercel-scripts.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
      "base-uri 'self'",
      "form-action 'self'",
    ];

    return [
      {
        source: "/((?!api/vault/files/).*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          ...openerPolicyHeaders,
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value: [...baseCsp, "frame-ancestors 'none'"].join("; "),
          },
        ],
      },

      {
        source: "/api/vault/files/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Content-Security-Policy",
            value: "sandbox; default-src 'none'; frame-ancestors 'self';",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
