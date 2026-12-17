import { Conflict, Forbidden, NotFound } from "@/lib/errors";
import crypto from "node:crypto";
import { runInTransaction } from "../local-db";
import { mapAccessRequest, mapVerificationVote } from "../mappers";
import type { AccessRequest, VerificationDecision, VerificationVote } from "@/types/database";
import { type Row, nowIso, queryAll, queryOne, updateWhere } from "./shared";

export const requests = {
  // ---- Access Requests and Votes ----
  async listAccessRequestsByEstate(estateId: string): Promise<AccessRequest[]> {
    return queryAll(
      "SELECT * FROM access_requests WHERE estate_id = ? ORDER BY submitted_at DESC",
      [estateId]
    ).map(mapAccessRequest);
  },
  async listAccessRequestsByRequester(userId: string): Promise<AccessRequest[]> {
    return queryAll(
      "SELECT * FROM access_requests WHERE requester_user_id = ? ORDER BY submitted_at DESC",
      [userId]
    ).map(mapAccessRequest);
  },
  async listAllAccessRequests(): Promise<AccessRequest[]> {
    return queryAll("SELECT * FROM access_requests ORDER BY submitted_at DESC").map(
      mapAccessRequest
    );
  },
  async getAccessRequestById(id: string): Promise<AccessRequest | null> {
    const r = queryOne("SELECT * FROM access_requests WHERE id = ?", [id]);
    return r ? mapAccessRequest(r) : null;
  },
  async createAccessRequestWithAssets(
    input: Omit<
      AccessRequest,
      | "id"
      | "approved_at"
      | "waiting_period_ends_at"
      | "access_granted_at"
      | "cancelled_by_owner_at"
      | "cancellation_reason"
      | "created_at"
      | "updated_at"
    >,
    assetIds: string[]
  ): Promise<AccessRequest> {
    const id = crypto.randomUUID();
    const now = nowIso();
    runInTransaction((db) => {
      const duplicate = db.prepare(`SELECT 1 FROM access_requests r JOIN request_assets ra ON ra.access_request_id=r.id
        WHERE r.estate_id=? AND r.beneficiary_id=? AND ra.asset_id=?
        AND r.status IN ('submitted','awaiting_verification','under_review','additional_evidence_required','approved')`);
      if (assetIds.some((assetId) => duplicate.get(input.estate_id, input.beneficiary_id, assetId))) {
        throw new Conflict("An access request is already open for this asset.");
      }
      db.prepare(
        `INSERT INTO access_requests (
          id, estate_id, beneficiary_id, requester_user_id, reason, explanation, status,
          required_approvals_snapshot, waiting_period_hours_snapshot, submitted_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        input.estate_id,
        input.beneficiary_id,
        input.requester_user_id,
        input.reason,
        input.explanation,
        input.status,
        input.required_approvals_snapshot,
        input.waiting_period_hours_snapshot,
        input.submitted_at,
        now,
        now
      );

      for (const assetId of assetIds) {
        db.prepare(
          `INSERT INTO request_assets (id, access_request_id, asset_id, created_at) VALUES (?, ?, ?, ?)`
        ).run(crypto.randomUUID(), id, assetId, now);
      }
    });
    return (await this.getAccessRequestById(id))!;
  },
  async updateAccessRequestIfStatus(id: string, expectedStatus: AccessRequest["status"], patch: Partial<{
      status: AccessRequest["status"];
      approved_at: string | null;
      waiting_period_ends_at: string | null;
      access_granted_at: string | null;
      cancelled_by_owner_at: string | null;
      cancellation_reason: string | null;
    }>) {
    return this.updateAccessRequest(id, patch, expectedStatus);
  },
  async updateAccessRequest(
    id: string,
    patch: Partial<{
      status: AccessRequest["status"];
      approved_at: string | null;
      waiting_period_ends_at: string | null;
      access_granted_at: string | null;
      cancelled_by_owner_at: string | null;
      cancellation_reason: string | null;
    }>,
    expectedStatus?: AccessRequest["status"]
  ): Promise<AccessRequest | null> {
    const row = updateWhere("access_requests", id, patch, expectedStatus);
    return row ? mapAccessRequest(row) : null;
  },
  async listRequestAssetIds(requestId: string): Promise<string[]> {
    return queryAll("SELECT asset_id FROM request_assets WHERE access_request_id = ?", [
      requestId,
    ]).map((r) => String(r.asset_id));
  },

  async listVerificationVotesByRequest(requestId: string): Promise<VerificationVote[]> {
    return queryAll(
      "SELECT * FROM verification_votes WHERE access_request_id = ? ORDER BY voted_at ASC",
      [requestId]
    ).map(mapVerificationVote);
  },
  async listVerificationVotesByVerifierUser(
    verifierUserId: string
  ): Promise<VerificationVote[]> {
    return queryAll(
      "SELECT * FROM verification_votes WHERE verifier_user_id = ? ORDER BY voted_at DESC",
      [verifierUserId]
    ).map(mapVerificationVote);
  },
  async cancelAccessRequestAtomic(id: string, owner: string, reason: string) {
    return runInTransaction((db) => {
      const now = nowIso();
      const row = queryOne(`UPDATE access_requests SET status='cancelled', cancelled_by_owner_at=?,
        cancellation_reason=?, updated_at=? WHERE id=?
        AND status NOT IN ('cancelled','rejected','access_granted','expired','revoked')
        AND estate_id IN (SELECT id FROM estates WHERE owner_id=?) RETURNING *`,
        [now, reason, now, id, owner]);
      if (!row) throw new Conflict("Cannot cancel request in its current state.");
      db.prepare(`UPDATE access_grants SET status='revoked', revoked_at=?, revoked_by=?, updated_at=?
        WHERE access_request_id=? AND status='active'`).run(now, owner, now, id);
      return mapAccessRequest(row);
    });
  },
  async castVerificationVoteAtomic(input: {
    requestId: string;
    verifierUserId: string;
    decision: VerificationDecision;
    comment: string;
  }): Promise<{
    request: AccessRequest;
    approveCount: number;
    rejectCount: number;
  }> {
    return runInTransaction((db) => {
      const reqRow = db
        .prepare("SELECT * FROM access_requests WHERE id = ?")
        .get(input.requestId) as Row | undefined;
      if (!reqRow) {
        throw new NotFound("Access request not found.");
      }
      const req = mapAccessRequest(reqRow);
      if (
        ["approved", "cancelled", "rejected", "expired", "revoked", "access_granted"].includes(
          req.status
        )
      ) {
        throw new Conflict(`Request is already in '${req.status}' state and cannot accept votes.`);
      }
      if (req.requester_user_id === input.verifierUserId) {
        throw new Forbidden("Self-verification by the requesting beneficiary is forbidden.");
      }
      const verifierRow = db
        .prepare(
          "SELECT * FROM trusted_verifiers WHERE estate_id = ? AND user_id = ? AND status = 'accepted'"
        )
        .get(req.estate_id, input.verifierUserId) as Row | undefined;
      if (!verifierRow) {
        throw new Forbidden("You are not an accepted trusted verifier for this estate.");
      }
      const existingVote = db
        .prepare(
          "SELECT id FROM verification_votes WHERE access_request_id = ? AND verifier_id = ?"
        )
        .get(input.requestId, String(verifierRow.id));
      if (existingVote) {
        throw new Conflict("Duplicate verification vote rejected.");
      }

      const now = nowIso();
      db.prepare(
        `INSERT INTO verification_votes (
          id, access_request_id, estate_id, verifier_id, verifier_user_id, decision, comment, voted_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        input.requestId,
        req.estate_id,
        String(verifierRow.id),
        input.verifierUserId,
        input.decision,
        input.comment,
        now,
        now
      );

      const countsRow = db
        .prepare(
          `SELECT
            COUNT(DISTINCT CASE WHEN decision = 'approve' THEN tv.user_id END) AS approvals,
            COUNT(DISTINCT CASE WHEN decision = 'reject' THEN tv.user_id END) AS rejections
           FROM verification_votes v JOIN trusted_verifiers tv ON tv.id=v.verifier_id
             AND tv.estate_id=v.estate_id AND tv.user_id=v.verifier_user_id AND tv.status='accepted'
           WHERE v.access_request_id = ?`
        )
        .get(input.requestId) as Row;
      const approveCount = Number(countsRow.approvals ?? 0);
      const rejectCount = Number(countsRow.rejections ?? 0);

      let newStatus: AccessRequest["status"] = "under_review";
      let approvedAt: string | null = req.approved_at;
      let waitingEndsAt: string | null = req.waiting_period_ends_at;

      const active = Number(queryOne(`SELECT COUNT(DISTINCT user_id) AS n FROM trusted_verifiers
        WHERE estate_id=? AND status='accepted' AND user_id<>?`, [req.estate_id, req.requester_user_id])?.n);
      if (input.decision === "request_more_evidence") {
        newStatus = "additional_evidence_required";
      } else if (approveCount >= req.required_approvals_snapshot) {
        newStatus = "approved";
        approvedAt = now;
        waitingEndsAt = new Date(
          Date.now() + req.waiting_period_hours_snapshot * 3600 * 1000
        ).toISOString();
      } else if (active - rejectCount < req.required_approvals_snapshot) {
        newStatus = "rejected";
      }

      db.prepare(
        `UPDATE access_requests SET status = ?, approved_at = ?, waiting_period_ends_at = ?, updated_at = ? WHERE id = ?`
      ).run(newStatus, approvedAt, waitingEndsAt, now, input.requestId);

      const updated = mapAccessRequest(
        db
          .prepare("SELECT * FROM access_requests WHERE id = ?")
          .get(input.requestId) as Row
      );
      return { request: updated, approveCount, rejectCount };
    });
  },
  async finalizeWaitingPeriodReleaseAtomic(input: {
    requestId: string;
    grantDurationDays?: number;
  }): Promise<{ request: AccessRequest; grantedCount: number }> {
    const durationDays = input.grantDurationDays ?? 30;
    return runInTransaction((db) => {
      const reqRow = db
        .prepare("SELECT * FROM access_requests WHERE id = ?")
        .get(input.requestId) as Row | undefined;
      if (!reqRow) throw new NotFound("Access request not found.");
      const req = mapAccessRequest(reqRow);

      if (req.status !== "approved") {
        throw new Conflict(`Request must be approved before release (current: ${req.status}).`);
      }
      if (req.cancelled_by_owner_at) {
        throw new Conflict("Request was cancelled by the estate owner.");
      }
      if (
        !req.waiting_period_ends_at || !Number.isFinite(Date.parse(req.waiting_period_ends_at)) ||
        new Date(req.waiting_period_ends_at).getTime() > Date.now()
      ) {
        throw new Conflict("Waiting period has not expired yet.");
      }

      const approvals = queryOne(`SELECT COUNT(DISTINCT tv.user_id) AS n FROM verification_votes v
        JOIN trusted_verifiers tv ON tv.id=v.verifier_id AND tv.user_id=v.verifier_user_id
        WHERE v.access_request_id=? AND tv.estate_id=? AND tv.status='accepted' AND v.decision='approve'
          AND tv.user_id<>?`, [req.id, req.estate_id, req.requester_user_id]);
      if (Number(approvals?.n ?? 0) < req.required_approvals_snapshot) throw new Conflict("Active quorum required.");
      const benRow = db
        .prepare("SELECT * FROM beneficiaries WHERE id = ? AND estate_id=? AND user_id=? AND status = 'accepted'")
        .get(req.beneficiary_id, req.estate_id, req.requester_user_id) as Row | undefined;
      if (!benRow) {
        throw new Forbidden("Beneficiary is no longer accepted or active.");
      }

      const permRows = db
        .prepare(
          `SELECT ra.asset_id, ap.permission_level
           FROM request_assets ra
           JOIN asset_permissions ap
             ON ap.asset_id = ra.asset_id
            AND ap.beneficiary_id = ?
            AND ap.revoked_at IS NULL
           WHERE ra.access_request_id = ?`
        )
        .all(req.beneficiary_id, req.id) as Row[];

      if (permRows.length === 0) {
        throw new Forbidden("No active asset permissions remain for this request.");
      }

      const now = nowIso();
      const expiresAt = new Date(Date.now() + durationDays * 86400 * 1000).toISOString();
      let grantedCount = 0;

      for (const p of permRows) {
        const inserted = db.prepare(
          `INSERT OR IGNORE INTO access_grants (
            id, access_request_id, estate_id, beneficiary_id, asset_id,
            permission_level, status, granted_at, expires_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`
        ).run(
          crypto.randomUUID(),
          req.id,
          req.estate_id,
          req.beneficiary_id,
          String(p.asset_id),
          String(p.permission_level),
          now,
          expiresAt,
          now,
          now
        );
        grantedCount += Number(inserted.changes);
      }
      if (!grantedCount) throw new Conflict("No new grants created.");

      db.prepare(
        `UPDATE access_requests SET status = 'access_granted', access_granted_at = ?, updated_at = ? WHERE id = ?`
      ).run(now, now, req.id);
      db.prepare(`UPDATE estates SET status = 'access_released', updated_at = ? WHERE id = ?`).run(
        now,
        req.estate_id
      );
      db.prepare(
        `UPDATE legacy_messages SET status = 'released', updated_at = ?
         WHERE estate_id = ? AND beneficiary_id = ? AND status = 'sealed'
           AND (release_condition='upon_emergency_grant' OR ? IN ('deceased','incapacitated'))`
      ).run(now, req.estate_id, req.beneficiary_id, req.reason);

      const updated = mapAccessRequest(
        db.prepare("SELECT * FROM access_requests WHERE id = ?").get(req.id) as Row
      );
      return { request: updated, grantedCount };
    });
  },
};
