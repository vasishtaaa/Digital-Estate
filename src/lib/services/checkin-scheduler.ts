import { getDbRepo } from "@/lib/db/repository";
import type { CheckinSettings } from "@/types/database";
import { triggerVerificationWorkflowFromMissedCheckin } from "./checkins";
import { dispatchNotification } from "./notifications";

const DAY = 86400000;

async function sweepOne(row: CheckinSettings, now: Date) {
  const repo = getDbRepo();
  const time = now.getTime();
  const due = Date.parse(row.next_checkin_due_at);
  const overdue = row.status === "overdue";
  const deadline = overdue ? Date.parse(row.grace_expires_at ?? "") : due;
  if (!Number.isFinite(deadline)) throw new Error("Invalid check-in deadline");
  if (time >= deadline) {
    await triggerVerificationWorkflowFromMissedCheckin({
      actor: null, now, snapshot: row, estateId: row.estate_id,
      stage: overdue ? "grace_expired" : "missed",
    });
    return;
  }
  const last = row.last_reminder_at ? Date.parse(row.last_reminder_at) : 0;
  const threshold = overdue ? time - DAY : due - (due - time <= DAY ? DAY : 3 * DAY);
  if (row.reminder_sent_count >= 32 || time < threshold ||
      (overdue ? last > threshold : last >= threshold)) return;
  if (!await repo.claimCheckin(row, {
    ...row, reminder_sent_count: row.reminder_sent_count + 1, last_reminder_at: now.toISOString(),
  })) return;
  await dispatchNotification({
    userId: row.owner_id, userEmail: (await repo.getProfileById(row.owner_id))?.email,
    estateId: row.estate_id, type: overdue ? "missed_checkin" : "upcoming_checkin",
    title: overdue ? "Safety check-in overdue" : "Upcoming safety check-in",
    message: "Please confirm your safety check-in before " + new Date(deadline).toISOString(),
    actionUrl: "/dashboard/checkins",
  });
}

export async function runCheckinSweep(now = new Date()) {
  const rows = await getDbRepo().listCheckinSettingsForSweep();
  let failures = 0;
  for (const row of rows) {
    try {
      await sweepOne(row, now);
    } catch {
      failures++;
    }
  }
  if (failures) throw new Error("Check-in sweep incomplete");
  return { checked: rows.length };
}
