const PUBLIC_INFORMATION_PATHS = new Set(["/", "/about", "/how-it-works", "/security"]);

/**
 * Default-deny tracking outside the public information pages, and strip URL
 * parameters/fragments even on allowed pages.
 */
export function publicPageviewUrl(eventUrl: string, currentOrigin: string, currentPath: string): string | null {
  try {
    const url = new URL(eventUrl);
    if (
      url.origin !== currentOrigin ||
      url.pathname !== currentPath ||
      url.username || url.password ||
      !PUBLIC_INFORMATION_PATHS.has(url.pathname)
    ) {
      return null;
    }
    return url.origin + url.pathname;
  } catch {
    return null;
  }
}
