import type { AccessRequest, TrustedVerifier, VerificationEvidence, VerificationVote } from "@/types/database";
import { summarizeEvidence } from "@/lib/api/request-summary";

export function requestFields(request: AccessRequest) {
  return {
    id: request.id,
    estate_id: request.estate_id,
    reason: request.reason,
    explanation: request.explanation,
    status: request.status,
    required_approvals_snapshot: request.required_approvals_snapshot,
    waiting_period_hours_snapshot: request.waiting_period_hours_snapshot,
    submitted_at: request.submitted_at,
    approved_at: request.approved_at,
    waiting_period_ends_at: request.waiting_period_ends_at,
    access_granted_at: request.access_granted_at,
    cancelled_by_owner_at: request.cancelled_by_owner_at,
    cancellation_reason: request.cancellation_reason,
    created_at: request.created_at,
    updated_at: request.updated_at,
  };
}

export function requestReview(
  perspective: "owner" | "beneficiary" | "verifier",
  votes: VerificationVote[],
  evidence: VerificationEvidence[],
  verifiers: TrustedVerifier[],
  viewerId: string
) {
  if (perspective === "beneficiary") {
    return {
      approvalCount: votes.filter(vote => vote.decision === "approve").length,
      evidence: evidence.map(item => ({
        id: item.id, label: item.document_type, size: item.file_size_bytes, uploaded_at: item.created_at,
      })),
    };
  }
  return {
    viewerHasVoted: votes.some(vote => vote.verifier_user_id === viewerId),
    votes: votes.map(vote => perspective === "owner" ? {
      id: vote.id, decision: vote.decision, comment: vote.comment, votedAt: vote.voted_at,
      name: verifiers.find(person => person.id === vote.verifier_id)?.full_name ?? "Verifier",
    } : { id: vote.id, decision: vote.decision }),
    evidence: evidence.map(summarizeEvidence),
  };
}
