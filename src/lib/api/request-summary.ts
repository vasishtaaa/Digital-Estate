import { sanitizeFilename } from "@/lib/security/file-validation";
import type { VerificationEvidence, VerificationVote } from "@/types/database";

export type RequestVoteSummary = Pick<VerificationVote, "id" | "decision">;
export type RequestEvidenceSummary = Pick<VerificationEvidence, "id" | "original_filename" | "document_type" | "file_size_bytes">;

export function summarizeEvidence(evidence: VerificationEvidence): RequestEvidenceSummary {
  return {
    id: evidence.id,
    original_filename: sanitizeFilename(evidence.original_filename),
    document_type: evidence.document_type,
    file_size_bytes: evidence.file_size_bytes,
  };
}
