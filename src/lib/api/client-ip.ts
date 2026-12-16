import { isIP } from "node:net";

// The ingress must append the real peer address and strip untrusted IP headers.
export function getClientIp(headers: Headers): string {
  const hops = Number(process.env.TRUSTED_PROXY_HOPS ?? 1);
  if (!Number.isSafeInteger(hops) || hops < 1) return "unknown";
  const chain = (headers.get("x-forwarded-for") ?? "").split(",").map((ip) => ip.trim()).filter(Boolean);
  const ip = chain.at(-hops) ?? headers.get("x-real-ip")?.trim() ?? "";
  return isIP(ip) ? ip : "unknown";
}
