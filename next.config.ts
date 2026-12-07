import { PHASE_PRODUCTION_SERVER } from "next/constants";
import { assertSecurityConfig } from "./src/lib/security/env-validation";
import type { NextConfig } from "next";

function connectionPolicy() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!url || !url.startsWith("https://")) return "connect-src 'self'";
  const { host } = new URL(url);
  return `connect-src 'self' https://${host} wss://${host}`;
}

const nextConfig: NextConfig = {
  distDir: process.env.DIGITALESTATE_NEXT_DIST || ".next",
  turbopack: {
    root: process.cwd(),
  },
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob:",
              "font-src 'self' data:",
              connectionPolicy(),
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

export default function configure(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_SERVER) assertSecurityConfig();
  return nextConfig;
}
