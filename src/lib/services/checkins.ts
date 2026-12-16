import { evaluateMissedCheckinTransition } from "./access-engine";
import { NotFound, Validation } from "@/lib/errors";
import { getDbRepo } from "@/lib/db/repository";
import { recordAuditEvent } from "./audit";
import { safeDispatch } from "./notifications";
import { requireEstateOwner } from "./access-control";
import type { CheckinSettings, Profile } from "@/types/database";

const PRESET_DAYS: Record<string, number> = {
  "7": 7,
  "15": 15,
  "30": 30,
  "60": 60,
  "90": 90,
};

export async function updateCheckinConfiguration(
  owner: Profile,
  input: {
    estateId: string;
    intervalPreset: CheckinSettings["interval_preset"];
    customIntervalDays?: number;
    gracePeriodDays: number;
    requiredVerifierApprovals: number;
    waitingPeriodHours: number;
    status?: "active" | "paused";
  }
): Promise<CheckinSettings> {
  const estate = await requireEstateOwner(input.estateId, owner);
  const repo = getDbRepo();

  const eligible = (await repo.listVerifiersByEstate(estate.id))
    .filter((v) => v.status === "invited" || v.status === "accepted");
  if (input.requiredVerifierApprovals > eligible.length) {
    throw new Validation("Invite enough trusted verifiers before choosing this approval count.");
  }

  const intervalDays =
    input.intervalPreset === "custom"
      ? (input.customIntervalDays ?? 30)
      : (PRESET_DAYS[input.intervalPreset] ?? 30);

  const updated = await repo.saveCheckinConfiguration({
    estate_id: estate.id,
    owner_id: owner.id,
    interval_days: intervalDays,
    interval_preset: input.intervalPreset,
    grace_period_days: input.gracePeriodDays,
    required_verifier_approvals: input.requiredVerifierApprovals,
    waiting_period_hours: input.waitingPeriodHours,
    status: input.status,
  });

  await repo.createCheckinHistory({
    estate_id: estate.id,
    owner_id: owner.id,
    action: "configured",
    notes: `Check-in interval set to ${intervalDays} days; grace ${input.gracePeriodDays} days; quorum ${input.requiredVerifierApprovals} verifiers; waiting period ${input.waitingPeriodHours}h.`,
    performed_by: owner.id,
  });

  await recordAuditEvent({
    estateId: estate.id,
    actorId: owner.id,
    actorEmail: owner.email,
    actorRole: "owner",
    action: "checkin.configure",
    resourceType: "checkin_settings",
    resourceId: updated.id,
    status: "success",
    metadata: {
      intervalDays,
      gracePeriodDays: input.gracePeriodDays,
      requiredApprovals: input.requiredVerifierApprovals,
      waitingPeriodHours: input.waitingPeriodHours,
    },
  });

  return updated;
}

export async function confirmOwnerCheckin(
  owner: Profile,
  estateId: string
): Promise<CheckinSettings> {
  const estate = await requireEstateOwner(estateId, owner);
  const repo = getDbRepo();
  const current = await repo.getCheckinSettingsByEstate(estate.id);
  const intervalDays = current?.interval_days ?? 30;
  const now = new Date();
  const nextDue = new Date(now.getTime() + intervalDays * 86400 * 1000).toISOString();

  const updated = await repo.upsertCheckinSettings({
    estate_id: estate.id,
    owner_id: owner.id,
    interval_days: intervalDays,
    interval_preset: current?.interval_preset ?? "30",
    grace_period_days: current?.grace_period_days ?? 7,
    required_verifier_approvals: current?.required_verifier_approvals ?? 2,
    waiting_period_hours: current?.waiting_period_hours ?? 48,
    next_checkin_due_at: nextDue,
    last_checkin_at: now.toISOString(),
    grace_expires_at: null,
    reminder_sent_count: 0,
    last_reminder_at: null,
    status: "active",
  });

  if (estate.status === "checkin_overdue" || estate.status === "verification_required") {
    await repo.updateEstate(estate.id, { status: "active" });
  }

  await repo.createCheckinHistory({
    estate_id: estate.id,
    owner_id: owner.id,
    action: "confirmed",
    notes: `Owner confirmed safety check-in. Next check-in due ${nextDue}.`,
    performed_by: owner.id,
  });

  await recordAuditEvent({
    estateId: estate.id,
    actorId: owner.id,
    actorEmail: owner.email,
    actorRole: "owner",
    action: "checkin.confirm",
    resourceType: "checkin_settings",
    resourceId: updated.id,
    status: "success",
  });

  return updated;
}

/**
 * Transitions an estate through missed check-in / grace expiration.
 * IMPORTANT SECURITY RULE: Never automatically releases private documents!
 * Only transitions status to 'verification_required' and alerts trusted verifiers.
 */
export async function triggerVerificationWorkflowFromMissedCheckin(params: {
  estateId: string;
  actor: Profile | null;
  now?: Date;
  snapshot?: CheckinSettings;
  stage: "missed" | "grace_expired";
  isDemoSimulation?: boolean;
}): Promise<CheckinSettings> {
  const repo = getDbRepo();
  const estate = await repo.getEstateById(params.estateId);
  if (!estate) throw new NotFound("Estate not found.");
  const current = params.snapshot ?? await repo.getCheckinSettingsByEstate(estate.id);
  if (!current || current.estate_id !== estate.id || current.owner_id !== estate.owner_id) {
    throw new Validation("Invalid check-in settings.");
  }
  const now = params.now ?? new Date();
  const missed = params.stage === "missed";
  if (current.status !== (missed ? "active" : "overdue")) return current;
  const transition = evaluateMissedCheckinTransition({
    estate, settings: current, stage: params.stage, nowMs: now.getTime(),
  });
  if (!transition.allowed) throw new Validation(transition.reason);
  const { graceExpiresAt, nextCheckinStatus, nextReminderCount } = transition.data;
  const updated: CheckinSettings = {
    ...current,
    grace_expires_at: missed ? graceExpiresAt : current.grace_expires_at,
    status: nextCheckinStatus,
    reminder_sent_count: nextReminderCount,
    last_reminder_at: missed ? now.toISOString() : current.last_reminder_at,
  };
  if (!await repo.claimCheckin(current, updated)) {
    return await repo.getCheckinSettingsByEstate(estate.id) ?? current;
  }
  if (missed) {
    await repo.createCheckinHistory({
      estate_id: estate.id,
      owner_id: estate.owner_id,
      action: params.isDemoSimulation ? "demo_simulated" : "missed",
      notes: `${params.isDemoSimulation ? "[SIMULATED] " : ""}Check-in deadline missed. Grace period expires ${graceExpiresAt}. No documents released.`,
      performed_by: params.actor?.id ?? null,
    });

    await safeDispatch({
      userId: estate.owner_id,
      estateId: estate.id,
      emailProfile: true,
      type: "missed_checkin",
      title: "Safety check-in missed — Grace period active",
      message: `Please confirm your safety check-in for "${estate.name}" before grace period expires.`,
      actionUrl: "/dashboard/checkins",
    });

    await recordAuditEvent({
      estateId: estate.id,
      actorId: params.actor?.id ?? null,
      actorEmail: params.actor?.email ?? "system",
      actorRole: params.actor?.platform_role ?? "system",
      action: params.isDemoSimulation ? "demo.simulate_missed_checkin" : "checkin.missed",
      resourceType: "estate",
      resourceId: estate.id,
      status: "success",
    });

    return updated;
  }

  await safeDispatch({
    userId: estate.owner_id,
    emailProfile: true,
    estateId: estate.id,
    type: "missed_checkin",
    title: "Your check-in grace period has ended",
    message: "Your vault is still locked. Confirm your safety and review pending requests.",
    actionUrl: "/dashboard/checkins",
  });

  await repo.createCheckinHistory({
    estate_id: estate.id,
    owner_id: estate.owner_id,
    action: "verification_triggered",
    notes: `${params.isDemoSimulation ? "[SIMULATED] " : ""}Grace period expired. Estate moved to Verification Required; trusted verifiers notified. Vault remains encrypted.`,
    performed_by: params.actor?.id ?? null,
  });

  const verifiers = (await repo.listVerifiersByEstate(estate.id)).filter(
    (v) => v.status === "accepted" && v.user_id
  );
  for (const v of verifiers) {
    await safeDispatch({
      userId: v.user_id!,
      userEmail: v.email,
      estateId: estate.id,
      type: "emergency_access_request",
      title: `Verification required for "${estate.name}"`,
      message: `Grace period for owner safety check-in expired. Vault remains locked pending multi-person verification.`,
      actionUrl: "/verifier",
    });
  }

  await recordAuditEvent({
    estateId: estate.id,
    actorId: params.actor?.id ?? null,
    actorEmail: params.actor?.email ?? "system",
    actorRole: params.actor?.platform_role ?? "system",
    action: params.isDemoSimulation
      ? "demo.simulate_grace_expired"
      : "checkin.verification_triggered",
    resourceType: "estate",
    resourceId: estate.id,
    status: "success",
    metadata: { autoReleasedDocuments: false },
  });

  return updated;
}
