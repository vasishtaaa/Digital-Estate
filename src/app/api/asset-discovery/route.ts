import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { NextRequest } from "next/server";
import { jsonError, jsonOk, requireApiAuth } from "@/lib/api/http";
import { extractAssetDiscoveryCandidate } from "@/lib/services/feature-templates";
import { recordAuditEvent } from "@/lib/services/audit";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_PAGES = 20;
const MAX_TEXT_CHARS = 250_000;

export async function POST(req: NextRequest) {
  const auth = await requireApiAuth();
  if (auth instanceof Response) return auth;

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return jsonError("Upload a PDF statement to extract its text.", 400);
  }
  const file = formData.get("file");
  if (!(file instanceof File) || !file.size) {
    return jsonError("Select a non-empty PDF statement.", 400);
  }
  if (file.size > MAX_FILE_BYTES) {
    return jsonError("PDF statements must be 20 MB or smaller.", 413);
  }
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    return jsonError("Only PDF statements are supported by upload.", 415);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") {
    return jsonError("The uploaded file is not a valid PDF.", 400);
  }

  let destroyDocument: (() => Promise<void>) | null = null;
  try {
    const loadingTask = getDocument({
      data: bytes,
      isEvalSupported: false,
      useSystemFonts: true,
    });
    destroyDocument = () => loadingTask.destroy();
    const document = await loadingTask.promise;
    const pageCount = Math.min(document.numPages, MAX_PAGES);
    let text = "";
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      text += content.items.map((item) => ("str" in item ? item.str : "")).join(" ");
      if (text.length > MAX_TEXT_CHARS) {
        text = text.slice(0, MAX_TEXT_CHARS);
        break;
      }
    }

    await recordAuditEvent({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorRole: auth.user.platform_role,
      action: "asset_discovery.pdf_extracted",
      resourceType: "asset_discovery",
      resourceId: "ephemeral",
      status: "success",
      metadata: { fileSizeBytes: file.size, pagesProcessed: pageCount },
    });
    return jsonOk({
      candidate: extractAssetDiscoveryCandidate(text),
      pagesProcessed: pageCount,
      truncated: document.numPages > pageCount || text.length >= MAX_TEXT_CHARS,
      rawTextPersisted: false,
    });
  } catch (error) {
    return jsonError(
      error instanceof Error ? `Could not read this PDF: ${error.message}` : "Could not read this PDF.",
      400
    );
  } finally {
    await destroyDocument?.();
  }
}
