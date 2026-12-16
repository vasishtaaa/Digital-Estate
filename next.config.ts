import { PHASE_PRODUCTION_SERVER } from "next/constants";
import { assertSecurityConfig } from "./src/lib/security/env-validation";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.DIGITALESTATE_NEXT_DIST || ".next",
  devIndicators: false,
  serverExternalPackages: ["pdfjs-dist"],
  allowedDevOrigins: process.env.NEXT_ALLOWED_DEV_ORIGINS?.split(",").map(value => value.trim()).filter(Boolean),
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
          ...(process.env.NODE_ENV === "production" ? [
            { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
            { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
            { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          ] : []),
        ],
      },
    ];
  },
};

export default function configure(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_SERVER) assertSecurityConfig();
  return nextConfig;
}
