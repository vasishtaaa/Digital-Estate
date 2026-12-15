import { z } from "zod";

export const estateFeatureRecordTypes = [
  "nominee",
  "subscription",
  "claim_progress",
  "delegation",
  "annual_review",
] as const;

export const estateFeatureRecordTypeSchema = z.enum(estateFeatureRecordTypes);

export const nomineeRecordSchema = z.object({
  nomineeName: z.string().trim().max(200),
});

export const subscriptionRecordSchema = z.object({
  name: z.string().trim().min(2).max(120),
  provider: z.string().trim().max(120).default(""),
  amount: z.number().nonnegative().max(100_000_000),
  currency: z.string().trim().min(3).max(6).default("INR"),
  frequency: z.enum(["weekly", "monthly", "quarterly", "yearly"]),
  nextChargeDate: z.string().max(40).default(""),
  cancelInstructions: z.string().trim().max(1000).default(""),
  cancellationPriority: z.enum(["cancel_first", "review", "keep"]),
});

export const claimProgressRecordSchema = z.object({
  checklistType: z.enum(["insurance", "bank", "epf"]),
  completedIds: z.array(z.string().trim().min(1).max(60)).max(30),
});

export const delegationRecordSchema = z.object({
  delegateName: z.string().trim().min(2).max(120),
  delegateEmail: z.string().trim().email().toLowerCase(),
  taskCategories: z.array(
    z.enum(["bill_payments", "hospital_payments", "care_coordination"])
  ).min(1).max(3),
  taskInstructions: z.string().trim().max(1500).default(""),
  durationDays: z.number().int().min(1).max(30),
});
