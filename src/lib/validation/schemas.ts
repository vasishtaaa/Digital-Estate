import { z } from "zod";

export const assetCategoryEnum = z.enum([
  "bank_account",
  "insurance_policy",
  "investment",
  "property_document",
  "loan_liability",
  "business_document",
  "digital_recovery",
  "personal_document",
  "legal_document",
  "personal_message",
  "other",
]);

export const permissionLevelEnum = z.enum([
  "view",
  "download",
  "view_and_download",
]);

export const sensitivityLevelEnum = z.enum(["standard", "high", "critical"]);

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(100),
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters")
    .max(128)
    .regex(/[A-Z]/, "Include at least one uppercase letter")
    .regex(/[a-z]/, "Include at least one lowercase letter")
    .regex(/[0-9]/, "Include at least one number"),
  estateName: z.string().trim().min(2).max(120).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  password: z.string().min(1, "Password is required"),
  totpCode: z.string().trim().optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16, "Reset token is required"),
  newPassword: z
    .string()
    .min(10, "Password must be at least 10 characters")
    .max(128)
    .regex(/[A-Z]/, "Include at least one uppercase letter")
    .regex(/[a-z]/, "Include at least one lowercase letter")
    .regex(/[0-9]/, "Include at least one number"),
});

const UNSAFE_SECRET_PATTERNS = [
  /\b(?:private[\s_-]+key|recovery[\s_-]+phrase|pass[\s_-]*code|pin)\b/i,
  /\b(?:seed phrase|mnemonic|12[- ]word|24[- ]word)\b/i,
  /\b(?:atm pin|upi pin|card cvv|cvv code|otp code)\b/i,
  /\b(?:banking password|netbanking password|login password)\b/i,
];

export function hasDisallowedCredentialWarning(text: string): string | null {
  const normalized = text.normalize("NFKC").replace(/[\u200B-\u200D\uFEFF]/g, "");
  for (const pattern of UNSAFE_SECRET_PATTERNS) {
    if (pattern.test(normalized)) {
      return "Do not store unrestricted banking passwords, payment PINs, OTPs, or cryptocurrency seed phrases. Store institutional references and recovery instructions instead.";
    }
  }
  return null;
}

const assetShape = {
  name: z.string().trim().min(2, "Asset name is required").max(140),
  category: assetCategoryEnum,
  description: z.string().trim().max(4000),
  institutionName: z.string().trim().max(160),
  maskedReference: z.string().trim().max(80),
  estimatedValue: z.number().nonnegative().max(1_000_000_000).nullable(),
  currency: z.string().trim().regex(/^[A-Z]{3}$/),
  accessConditions: z.string().trim().min(4).max(1000),
  sensitivityLevel: sensitivityLevelEnum,
  isEssential: z.boolean(),
};

export const updateAssetSchema = z.object(assetShape).partial().strict();
export const createAssetSchema = z.object({
  estateId: z.uuid(),
  ...assetShape,
  description: assetShape.description.default(""),
  institutionName: assetShape.institutionName.default(""),
  maskedReference: assetShape.maskedReference.default(""),
  estimatedValue: assetShape.estimatedValue.optional(),
  currency: assetShape.currency.default("USD"),
  accessConditions: assetShape.accessConditions.default("Release only after multi-person verification and waiting period completion"),
  sensitivityLevel: assetShape.sensitivityLevel.default("high"),
  isEssential: assetShape.isEssential.default(true),
});

export const invitePersonSchema = z.object({
  estateId: z.uuid(),
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  relationship: z.string().trim().min(2).max(80),
});

export const assignPermissionSchema = z.object({
  estateId: z.uuid(),
  assetId: z.uuid(),
  beneficiaryId: z.uuid(),
  permissionLevel: permissionLevelEnum,
});

export const updateCheckinSchema = z.object({
  estateId: z.uuid(),
  intervalPreset: z.enum(["7", "15", "30", "60", "90", "custom"]),
  customIntervalDays: z.number().int().min(1).max(365).optional(),
  gracePeriodDays: z.number().int().min(1).max(60).default(7),
  requiredVerifierApprovals: z.number().int().min(1).max(10).default(2),
  waitingPeriodHours: z.number().int().min(0).max(720).default(48),
  status: z.enum(["active", "paused"]).optional(),
});

export const createAccessRequestSchema = z.object({
  estateId: z.uuid(),
  reason: z.enum(["deceased", "incapacitated", "medical_emergency", "other"]),
  explanation: z.string().trim().min(15, "Provide a clear supporting explanation").max(3000),
  assetIds: z.array(z.uuid()).min(1, "Select at least one assigned asset").max(50).transform(ids => [...new Set(ids)]),
});

export const castVoteSchema = z.object({
  decision: z.enum(["approve", "reject", "request_more_evidence"]),
  comment: z.string().trim().min(5, "Verification comment is required").max(2000),
});

export const cancelRequestSchema = z.object({
  reason: z.string().trim().min(5, "Cancellation reason is required").max(1000),
});

export const createLegacyMessageSchema = z.object({
  estateId: z.uuid(),
  beneficiaryId: z.uuid(),
  title: z.string().trim().min(2).max(160),
  body: z.string().trim().min(5).max(20000),
  releaseCondition: z
    .enum(["upon_emergency_grant", "upon_incapacity_or_death"])
    .default("upon_emergency_grant"),
  status: z.enum(["draft", "sealed"]).default("sealed"),
});

export const phoneSchema = z.string().trim().regex(/^[+\d][\d ()-]{5,29}$/, "Enter a valid phone number.");

export const updateEmergencyCardSchema = z.object({
  estateId: z.uuid(),
  preferredName: z.string().trim().min(2).max(100),
  emergencyContacts: z.array(z.object({ name: z.string().trim().min(2).max(100), phone: phoneSchema })).min(1).max(4),
  bloodGroup: z.string().trim().max(12).default(""),
  allergies: z.string().trim().max(500).default(""),
  generalInstructions: z.string().trim().max(1000).default(""),
  showBloodGroup: z.boolean().default(false),
  showAllergies: z.boolean().default(false),
  showEmergencyContacts: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export const misuseReportSchema = z.object({
  estateId: z.uuid().optional(),
  category: z.enum([
    "fraudulent_request",
    "unauthorized_access",
    "harassment",
    "policy_violation",
    "other",
  ]),
  details: z.string().trim().min(10).max(2000),
});
