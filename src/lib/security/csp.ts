export function contentSecurityPolicy(nonce: string) {
  const dev = process.env.NODE_ENV === "development";
  const connect = ["'self'"];
  const url = URL.parse(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  if (url?.protocol === "https:") connect.push(url.origin, "wss://" + url.host);
  if (dev) connect.push("ws:", "wss:");
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src " + connect.join(" "),
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}
