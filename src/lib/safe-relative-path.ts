function hasUnsafeCharacters(path: string) {
  return path.includes("\\") || [...path].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127);
}

export function safeRelativePath(value: string | null | undefined): string | null {
  if (!value?.startsWith("/") || value.startsWith("//") || hasUnsafeCharacters(value)) return null;
  const base = "https://estate.invalid";
  const url = URL.parse(value, base);
  if (!url || url.origin !== base || url.pathname.startsWith("//")) return null;

  // The router may decode path separators before routing. Keep that interpretation local too.
  try {
    const decoded = decodeURIComponent(url.pathname);
    if (decoded.startsWith("//") || hasUnsafeCharacters(decoded)) return null;
    const decodedUrl = URL.parse(decoded, base);
    if (!decodedUrl || decodedUrl.origin !== base || decodedUrl.pathname.startsWith("//")) return null;
  } catch {
    return null;
  }
  return url.pathname + url.search + url.hash;
}
