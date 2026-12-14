
import type { NextConfig } from "next";

function connectionPolicy() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();

  if (!url) {
    return "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://va.vercel-scripts.com";
  }

  try {
    const { protocol, host } = new URL(url);

    if (protocol !== "https:") {
      return "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://va.vercel-scripts.com";
    }

    return `connect-src 'self' https://${host} wss://${host} https://va.vercel-scripts.com`;
  } catch {
    return "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://va.vercel-scripts.com";
  }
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
    const baseCsp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://va.vercel-scripts.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      connectionPolicy(),
      "base-uri 'self'",
      "form-action 'self'",
    ];

    return [
      {
        source: "/((?!api/vault/files/).*)",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "X-DNS-Prefetch-Control",
            value: "off",
          },
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value: [
              ...baseCsp,
              "frame-ancestors 'none'",
            ].join("; "),
          },
        ],
      },

      {
        source: "/api/vault/files/:path*",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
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
