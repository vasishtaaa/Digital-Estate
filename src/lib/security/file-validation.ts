import { inflateRawSync } from "node:zlib";
import path from "node:path";

export const MAX_UPLOAD_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

const ALLOWED_EXTENSIONS = new Set([
  ".pdf",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".txt",
  ".csv",
  ".md",
  ".json",
  ".docx",
]);

const PREVIEW_SAFE_EXTENSIONS = new Set([".pdf", ".png", ".jpg", ".jpeg", ".webp", ".txt"]);

const ALLOWED_MIME_BY_EXT: Record<string, string[]> = {
  ".pdf": ["application/pdf"],
  ".png": ["image/png"],
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".webp": ["image/webp"],
  ".txt": ["text/plain"],
  ".csv": ["text/csv", "text/plain", "application/vnd.ms-excel"],
  ".md": ["text/markdown", "text/plain"],
  ".json": ["application/json", "text/plain"],
  ".docx": [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/zip",
  ],
};

export interface ValidatedUpload {
  sanitizedFilename: string;
  extension: string;
  mimeType: string;
  previewSafe: boolean;
}

export function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName || "document");
  const cleaned = base
    .replace(/[^\w.\- ]+/g, "_")
    .replace(/\s+/g, "_")
    .replace(/\.{2,}/g, ".")
    .slice(0, 120);
  return cleaned || "document.bin";
}

function validWordArchive(buf: Buffer): boolean {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0 || end + 22 > buf.length || end + 22 + buf.readUInt16LE(end + 20) !== buf.length) return false;
  const entries = buf.readUInt16LE(end + 10);
  let pos = buf.readUInt32LE(end + 16);
  if (buf.readUInt32LE(end + 4) !== 0 || buf.readUInt16LE(end + 8) !== entries ||
      entries > 4096 || pos + buf.readUInt32LE(end + 12) !== end) return false;
  const directoryStart = pos;
  let totalSize = 0;
  const names = new Set<string>();
  for (let i = 0; i < entries; i++) {
    if (pos + 46 > end || buf.readUInt32LE(pos) !== 0x02014b50) return false;
    const length = buf.readUInt16LE(pos + 28);
    const next = pos + 46 + length + buf.readUInt16LE(pos + 30) + buf.readUInt16LE(pos + 32);
    if (next > end) return false;
    const name = buf.toString("utf8", pos + 46, pos + 46 + length);
    const offset = buf.readUInt32LE(pos + 42);
    const compressed = buf.readUInt32LE(pos + 20);
    const size = buf.readUInt32LE(pos + 24);
    const method = buf.readUInt16LE(pos + 10);
    totalSize += size;
    if (names.has(name) || /vbaProject\.bin$/i.test(name) || totalSize > 64 * 1024 * 1024 ||
        (buf.readUInt16LE(pos + 8) & 1) || (method !== 0 && method !== 8) ||
        offset + 30 > directoryStart || buf.readUInt32LE(offset) !== 0x04034b50) return false;
    const nameEnd = offset + 30 + buf.readUInt16LE(offset + 26);
    const start = nameEnd + buf.readUInt16LE(offset + 28);
    if (start + compressed > directoryStart || buf.toString("utf8", offset + 30, nameEnd) !== name ||
        buf.readUInt16LE(offset + 8) !== method) return false;
    try {
      const actual = method === 0 ? compressed :
        inflateRawSync(buf.subarray(start, start + compressed), { maxOutputLength: Math.max(1, size) }).length;
      if (actual !== size) return false;
    } catch { return false; }
    names.add(name);
    pos = next;
  }
  return pos === end && names.has("[Content_Types].xml") && names.has("word/document.xml");
}

function matchesMagicBytes(buf: Buffer, ext: string): boolean {
  if (buf.length === 0) return false;
  switch (ext) {
    case ".pdf":
      return buf.subarray(0, 5).toString("ascii") === "%PDF-" &&
        !/\/(JavaScript|JS|Launch|OpenAction|EmbeddedFile)\b/i.test(buf.toString("latin1").replace(/#([0-9a-f]{2})/gi, (_, n) => String.fromCharCode(parseInt(n, 16))));
    case ".png":
      return (
        buf.length >= 8 &&
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47 &&
        buf[4] === 0x0d &&
        buf[5] === 0x0a &&
        buf[6] === 0x1a &&
        buf[7] === 0x0a
      );
    case ".jpg":
    case ".jpeg":
      return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    case ".webp":
      return (
        buf.length >= 12 &&
        buf.subarray(0, 4).toString("ascii") === "RIFF" &&
        buf.subarray(8, 12).toString("ascii") === "WEBP"
      );
    case ".docx":
      return validWordArchive(buf);
    case ".txt":
    case ".csv":
    case ".md":
    case ".json": {
      // Reject binary NUL bytes in text uploads
      if (buf.includes(0x00)) return false;
      if (ext === ".json") {
        try {
          JSON.parse(buf.toString("utf8"));
          return true;
        } catch {
          return false;
        }
      }
      return true;
    }
    default:
      return false;
  }
}

export function validateUploadedFile(
  originalFilename: string,
  declaredMimeType: string,
  buffer: Buffer
): { ok: true; data: ValidatedUpload } | { ok: false; error: string } {
  if (!originalFilename) {
    return { ok: false, error: "Filename is required." };
  }
  if (buffer.length === 0) {
    return { ok: false, error: "Empty files cannot be uploaded." };
  }
  if (buffer.length > MAX_UPLOAD_SIZE_BYTES) {
    return { ok: false, error: "File exceeds the 20 MB maximum size limit." };
  }

  const sanitizedFilename = sanitizeFilename(originalFilename);
  const ext = path.extname(sanitizedFilename).toLowerCase();

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: `File extension '${ext || "unknown"}' is blocked. Allowed: PDF, PNG, JPG, WEBP, TXT, CSV, MD, JSON, DOCX.`,
    };
  }

  const normalizedMime = (declaredMimeType || "application/octet-stream")
    .split(";")[0]
    .trim()
    .toLowerCase();
  const allowedMimes = ALLOWED_MIME_BY_EXT[ext] ?? [];

  if (
    normalizedMime !== "application/octet-stream" &&
    !allowedMimes.includes(normalizedMime)
  ) {
    return {
      ok: false,
      error: `MIME type '${normalizedMime}' does not match extension '${ext}'.`,
    };
  }

  if (!matchesMagicBytes(buffer, ext)) {
    return {
      ok: false,
      error: `File signature does not match declared type '${ext}'. Upload rejected.`,
    };
  }

  return {
    ok: true,
    data: {
      sanitizedFilename,
      extension: ext,
      mimeType: allowedMimes[0] ?? normalizedMime,
      previewSafe: PREVIEW_SAFE_EXTENSIONS.has(ext),
    },
  };
}
