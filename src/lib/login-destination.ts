export function loginDestination(next: string | null, fallback: string): string {
  if (!next?.startsWith("/") || next.startsWith("//") || next.includes("\\") ||
      [...next].some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)) return fallback;
  const url = URL.parse(next, "https://estate.invalid");
  if (!url || url.origin !== "https://estate.invalid" || url.pathname.startsWith("//")) return fallback;
  return url.pathname + url.search + url.hash;
}
