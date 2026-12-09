import { downloadDisposition, readBodyLimited } from "@/lib/api/upload";
import { expect, it, vi } from "vitest";
import { validateUploadedFile } from "@/lib/security/file-validation";

it("rejects a plain ZIP header and active PDF documents", () => {
  expect(validateUploadedFile("notes.docx", "application/zip", Buffer.from("504b0304","hex")).ok).toBe(false);
  expect(validateUploadedFile("notes.pdf", "application/pdf", Buffer.from("%PDF-1.4 /OpenAction")).ok).toBe(false);
});

it("checks the declared size before reading, and caps streams without a length", async () => {
  const req = new Request("https://example.test", { method: "POST", body: "x", headers: { "content-length": "20" } });
  const reader = vi.spyOn(req.body!, "getReader");
  expect(await readBodyLimited(req, 10)).toBeNull();
  expect(reader).not.toHaveBeenCalled();
  expect(await readBodyLimited(new Request("https://example.test", { method: "POST", body: "12345" }), 4)).toBeNull();
  expect(downloadDisposition("r\u00e9sum\u00e9.pdf")).toBe("attachment; filename*=UTF-8''r%C3%A9sum%C3%A9.pdf");
});
