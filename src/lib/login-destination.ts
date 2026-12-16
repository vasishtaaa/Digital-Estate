import { safeRelativePath } from "./safe-relative-path";

export function loginDestination(next: string | null, fallback: string): string {
  return safeRelativePath(next) ?? fallback;
}
