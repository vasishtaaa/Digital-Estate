import { MAX_UPLOAD_SIZE_BYTES } from "../security/file-validation";

export async function readBodyLimited(req: Request, maxBytes: number): Promise<Buffer | null> {
  if (Number(req.headers.get("content-length")) > maxBytes) return null;
  const reader = req.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (!reader) return Buffer.alloc(0);
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) { void reader.cancel().catch(() => {}); return null; }
      chunks.push(value);
    }
    return Buffer.concat(chunks, size);
  } finally { reader.releaseLock(); }
}

export async function readUploadForm(req: Request) {
  try {
    const bytes = await readBodyLimited(req, MAX_UPLOAD_SIZE_BYTES + 1024 * 1024);
    if (!bytes) return Response.json({ error: "Upload is too large." }, { status: 413 });
    return await new Response(new Uint8Array(bytes), { headers: { "content-type": req.headers.get("content-type") ?? "" } }).formData();
  } catch { return Response.json({ error: "Invalid upload." }, { status: 400 }); }
}

export function downloadDisposition(name: string, inline = false) {
  const encoded = encodeURIComponent(name.toWellFormed()).replace(/['()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  return `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encoded}`;
}
