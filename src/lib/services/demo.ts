import crypto from "node:crypto";
import { getStorageBuckets, isDemoModeEnabled, isSupabaseConfigured } from "@/lib/config";
import { getDbRepo } from "@/lib/db/repository";
import { localRepo } from "@/lib/db/repository-local";
import { encryptBuffer, encryptText, hashPassword } from "@/lib/security/crypto";
import { deleteEncryptedBlob, putEncryptedBlob } from "@/lib/storage/private-storage";
import { recordAuditEvent } from "./audit";
import type { Profile } from "@/types/database";

export interface DemoAccountDescriptor {
  key: "owner" | "beneficiary1" | "beneficiary2" | "verifier1" | "verifier2" | "admin";
  email: string;
  fullName: string;
  roleLabel: string;
  defaultRedirect: string;
}

export const DEMO_ACCOUNTS: DemoAccountDescriptor[] = [
  {
    key: "owner",
    email: "eleanor.vance@demo.digitalestate.local",
    fullName: "Eleanor Vance",
    roleLabel: "Estate Owner",
    defaultRedirect: "/dashboard",
  },
  {
    key: "beneficiary1",
    email: "marcus.vance@demo.digitalestate.local",
    fullName: "Marcus Vance (Spouse)",
    roleLabel: "Beneficiary 1 — Spouse",
    defaultRedirect: "/beneficiary",
  },
  {
    key: "beneficiary2",
    email: "claire.bennett@demo.digitalestate.local",
    fullName: "Claire Bennett (Sibling)",
    roleLabel: "Beneficiary 2 — Sibling",
    defaultRedirect: "/beneficiary",
  },
  {
    key: "verifier1",
    email: "arthur.pendleton@demo.digitalestate.local",
    fullName: "Arthur Pendleton, Esq.",
    roleLabel: "Trusted Verifier 1 — Family Counsel",
    defaultRedirect: "/verifier",
  },
  {
    key: "verifier2",
    email: "dr.priya.nair@demo.digitalestate.local",
    fullName: "Dr. Priya Nair",
    roleLabel: "Trusted Verifier 2 — Primary Physician",
    defaultRedirect: "/verifier",
  },
  {
    key: "admin",
    email: "secops.admin@demo.digitalestate.local",
    fullName: "System Administrator",
    roleLabel: "Platform Administrator",
    defaultRedirect: "/admin",
  },
];

function createMinimalValidPdf(title: string, lines: string[]): Buffer {
  const escaped = [title, ...lines]
    .map((l) => l.replace(/[()\\]/g, " "))
    .slice(0, 12);
  const textOps = escaped
    .map((line, i) => `BT /F1 ${i === 0 ? 14 : 10} Tf 50 ${740 - i * 22} Td (${line}) Tj ET`)
    .join("\n");
  const stream = textOps;
  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj",
    `4 0 obj << /Length ${Buffer.byteLength(stream, "utf8")} >> stream\n${stream}\nendstream endobj`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj + "\n";
  }
  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

export async function ensureDemoEnvironmentSeeded(): Promise<{
  estateId: string;
  accounts: Record<DemoAccountDescriptor["key"], Profile>;
}> {
  if (!isDemoModeEnabled()) {
    throw new Error("Demonstration mode is disabled in production.");
  }
  if (isSupabaseConfigured()) {
    // Still works if profiles are seeded, though local evaluation mode handles auth directly
  }

  const repo = getDbRepo();
  const existingOwner = await repo.getProfileByEmail(DEMO_ACCOUNTS[0].email);
  if (existingOwner) {
    const estates = await repo.listEstatesByOwner(existingOwner.id);
    if (estates.length > 0) {
      const profiles = await Promise.all(
        DEMO_ACCOUNTS.map(async (d) => [d.key, (await repo.getProfileByEmail(d.email))!] as const)
      );
      if (estates[0].is_demo && profiles.every(([, p]) => p?.is_demo_account)) {
        return {
          estateId: estates[0].id,
          accounts: Object.fromEntries(profiles) as Record<
            DemoAccountDescriptor["key"],
            Profile
          >,
        };
      }
    }
  }

  return resetAndSeedDemoEnvironment();
}

export async function resetAndSeedDemoEnvironment(): Promise<{
  estateId: string;
  accounts: Record<DemoAccountDescriptor["key"], Profile>;
}> {
  if (!isDemoModeEnabled()) {
    throw new Error("Demonstration mode is disabled in production.");
  }

  const repo = getDbRepo();
  const purged = await repo.purgeDemoData();
  const buckets = getStorageBuckets();
  for (const p of purged.assetPaths) await deleteEncryptedBlob(buckets.vault, p);
  for (const p of purged.evidencePaths) await deleteEncryptedBlob(buckets.evidence, p);
  for (const p of purged.legacyPaths) await deleteEncryptedBlob(buckets.legacy, p);

  const demoPass = await hashPassword(process.env.DEMO_PASSWORD || crypto.randomBytes(32).toString("base64url"));
  const accountMap = {} as Record<DemoAccountDescriptor["key"], Profile>;

  for (const desc of DEMO_ACCOUNTS) {
    const id = crypto.randomUUID();
    const profile = await repo.createProfile({
      id,
      email: desc.email,
      full_name: desc.fullName,
      preferred_name: desc.fullName.split(" ")[0],
      platform_role: desc.key === "admin" ? "admin" : "user",
      email_verified: true,
      is_demo_account: true,
    });
    if (!isSupabaseConfigured()) {
      await localRepo.createLocalCredentials({
        userId: id,
        passwordHash: demoPass.hash,
        passwordSalt: demoPass.salt,
        emailVerificationTokenHash: null,
      });
    }
    accountMap[desc.key] = profile;
  }

  const owner = accountMap.owner;
  const estate = await repo.createEstate({
    is_primary: true,
    owner_id: owner.id,
    name: "Vance Family Legacy Vault [DEMO]",
    description:
      "Fictional demonstration estate illustrating conditional asset protection, Dead Man's Switch check-ins, and multi-person verification.",
    is_demo: true,
  });

  // Check-in settings (30d interval, 2 verifier quorum, 48h waiting period)
  await repo.upsertCheckinSettings({
    estate_id: estate.id,
    owner_id: owner.id,
    interval_days: 30,
    interval_preset: "30",
    grace_period_days: 7,
    required_verifier_approvals: 2,
    waiting_period_hours: 48,
    next_checkin_due_at: new Date(Date.now() + 18 * 86400 * 1000).toISOString(),
    last_checkin_at: new Date(Date.now() - 12 * 86400 * 1000).toISOString(),
    grace_expires_at: null,
    reminder_sent_count: 0,
    status: "active",
  });

  await repo.createCheckinHistory({
    estate_id: estate.id,
    owner_id: owner.id,
    action: "confirmed",
    notes: "Initial demonstration owner safety check-in recorded.",
    performed_by: owner.id,
  });

  // Beneficiaries
  const ben1 = await repo.createBeneficiary({
    estate_id: estate.id,
    owner_id: owner.id,
    user_id: accountMap.beneficiary1.id,
    full_name: "Marcus Vance",
    email: accountMap.beneficiary1.email,
    relationship: "Spouse",
    status: "accepted",
    accepted_at: new Date().toISOString(),
  });
  const ben2 = await repo.createBeneficiary({
    estate_id: estate.id,
    owner_id: owner.id,
    user_id: accountMap.beneficiary2.id,
    full_name: "Claire Bennett",
    email: accountMap.beneficiary2.email,
    relationship: "Sibling",
    status: "accepted",
    accepted_at: new Date().toISOString(),
  });

  // Trusted Verifiers
  await repo.createVerifier({
    estate_id: estate.id,
    owner_id: owner.id,
    user_id: accountMap.verifier1.id,
    full_name: "Arthur Pendleton, Esq.",
    email: accountMap.verifier1.email,
    relationship: "Estate Attorney",
    status: "accepted",
    accepted_at: new Date().toISOString(),
  });
  await repo.createVerifier({
    estate_id: estate.id,
    owner_id: owner.id,
    user_id: accountMap.verifier2.id,
    full_name: "Dr. Priya Nair",
    email: accountMap.verifier2.email,
    relationship: "Family Physician",
    status: "accepted",
    accepted_at: new Date().toISOString(),
  });

  // 5 Fictional Assets + Encrypted PDF Attachments
  const assetSpecs = [
    {
      name: "Horizon Mutual Term Life Policy",
      category: "insurance_policy" as const,
      institution: "Horizon Mutual Assurance",
      maskedRef: "POL-****-8841",
      value: 750000,
      description:
        "20-year term life policy coverage summary, claims contact office, and policy binder reference.",
      pdfLines: [
        "SIMULATED DEMO DOCUMENT - NOT A REAL POLICY",
        "Policyholder: Eleanor Vance (Fictional Demo)",
        "Policy Reference: POL-****-8841",
        "Coverage Amount: USD 750,000",
        "Claims Desk: +1 (800) 555-0142 | claims@horizon-demo.invalid",
      ],
      assignTo: ben1.id,
      permission: "view_and_download" as const,
    },
    {
      name: "Oakridge Residence Title Deed & Survey",
      category: "property_document" as const,
      institution: "County Land Registry",
      maskedRef: "DEED-****-2049",
      value: 620000,
      description:
        "Certified copy of residential property deed, parcel map, and municipal tax parcel reference.",
      pdfLines: [
        "SIMULATED DEMO DOCUMENT - NOT A REAL TITLE DEED",
        "Parcel ID: OAK-****-2049",
        "Recorded Owner: Eleanor Vance",
        "Notes: Mortgage paid in full; original deed in bank safe box #14.",
      ],
      assignTo: ben2.id,
      permission: "view_and_download" as const,
    },
    {
      name: "Vanguard Retirement & Index Portfolio",
      category: "investment" as const,
      institution: "Northstar Brokerage Services",
      maskedRef: "ACCT-****-4410",
      value: 310000,
      description:
        "Quarterly statement summary, advisor contact details, and TOD beneficiary form reference.",
      pdfLines: [
        "SIMULATED DEMO DOCUMENT - PORTFOLIO REFERENCE",
        "Account Reference: ACCT-****-4410",
        "Advisor: Meridian Wealth Group (advisor@meridian-demo.invalid)",
        "Note: No credentials stored; contact advisor with certified request.",
      ],
      assignTo: ben1.id,
      permission: "view" as const,
    },
    {
      name: "Family Vital Records & Passport Binder",
      category: "personal_document" as const,
      institution: "Personal Safe Archive",
      maskedRef: "DOC-****-1192",
      value: null,
      description:
        "Emergency reference sheet listing birth certificate locations, passport numbers (masked), and notarization log.",
      pdfLines: [
        "SIMULATED DEMO DOCUMENT - FAMILY VITAL RECORDS INDEX",
        "Safe Location: Study closet fireproof box (key with Spouse).",
        "Contains: Birth certificates, marriage record, immunization logs.",
      ],
      assignTo: ben2.id,
      permission: "view_and_download" as const,
    },
    {
      name: "Joint Household Checking & Bill Schedule",
      category: "bank_account" as const,
      institution: "Civic Trust National Bank",
      maskedRef: "CHK-****-7730",
      value: 48500,
      description:
        "Recurring utility auto-pay schedule and branch relationship manager contact (no passwords stored).",
      pdfLines: [
        "SIMULATED DEMO DOCUMENT - BANK REFERENCE",
        "Institution: Civic Trust National Bank",
        "Reference: CHK-****-7730",
        "Branch Manager: R. Holloway (+1 555-0199)",
      ],
      assignTo: ben1.id,
      permission: "view_and_download" as const,
    },
  ];

  let totalStorageUsed = 0;
  for (const spec of assetSpecs) {
    const asset = await repo.createAsset({
      estate_id: estate.id,
      owner_id: owner.id,
      name: spec.name,
      category: spec.category,
      description: spec.description,
      institution_name: spec.institution,
      masked_reference: spec.maskedRef,
      estimated_value: spec.value,
      currency: "USD",
      access_conditions:
        "Released exclusively after independent 2-of-2 verifier approval and waiting period completion.",
      sensitivity_level: "high",
      is_essential: true,
    });

    const pdfBytes = createMinimalValidPdf(spec.name, spec.pdfLines);
    const fileId = crypto.randomUUID();
    const enc = encryptBuffer(pdfBytes, `vault:${estate.id}:${asset.id}`, fileId);
    const safeName = spec.name.toLowerCase().replace(/[^a-z0-9]+/g, "_") + ".pdf";
    const storagePath = `${estate.id}/${asset.id}/${crypto.randomUUID()}-${safeName}.enc`;
    await putEncryptedBlob(buckets.vault, storagePath, enc.ciphertext);

    await repo.createAssetFile({
      id: fileId,
      asset_id: asset.id,
      estate_id: estate.id,
      uploaded_by: owner.id,
      original_filename: safeName,
      sanitized_filename: safeName,
      mime_type: "application/pdf",
      file_extension: ".pdf",
      file_size_bytes: pdfBytes.length,
      sha256_checksum: enc.checksum,
      storage_bucket: buckets.vault,
      storage_path: storagePath,
      encryption_alg: "aes-256-gcm",
      encryption_iv: enc.iv,
      encryption_auth_tag: enc.authTag,
      encryption_key_id: enc.keyId,
      preview_safe: true,
    });
    totalStorageUsed += pdfBytes.length;

    await repo.upsertAssetPermission({
      estate_id: estate.id,
      asset_id: asset.id,
      beneficiary_id: spec.assignTo,
      permission_level: spec.permission,
      granted_by: owner.id,
    });
  }

  await repo.updateEstate(estate.id, { storage_used_bytes: totalStorageUsed });

  // Personal Legacy Message
  const messageId = crypto.randomUUID();
  const encLetter = encryptText(
    "Dearest Marcus,\n\nIf you are reading this letter, the verification committee has confirmed an emergency event. Please remember that the Horizon life insurance policy binder and household utility guide are unlocked in your released vault view. Take care of Claire and know how deeply you are loved.\n\n— Eleanor (Demonstration Record)",
    `legacy:${estate.id}`, messageId
  );
  await repo.createLegacyMessage({
    id: messageId,
    estate_id: estate.id,
    owner_id: owner.id,
    beneficiary_id: ben1.id,
    title: "Personal Letter & Family Guidance for Marcus",
    encrypted_body: encLetter.ciphertextBase64,
    body_iv: encLetter.iv,
    body_auth_tag: encLetter.authTag,
    body_key_id: encLetter.keyId,
    release_condition: "upon_emergency_grant",
    status: "sealed",
    attachment_filename: null,
    attachment_mime_type: null,
    attachment_size_bytes: null,
    attachment_storage_path: null,
    attachment_iv: null,
    attachment_auth_tag: null,
    attachment_key_id: null,
  });

  // Revocable Emergency Information Card
  await repo.upsertEmergencyCard({
    estate_id: estate.id,
    owner_id: owner.id,
    public_token: `demo-vance-${crypto.randomBytes(6).toString("hex")}`,
    preferred_name: "Eleanor Vance",
    emergency_contact_name: "Marcus Vance (Spouse)",
    emergency_contact_phone: "+1 (555) 234-8910",
    blood_group: "O+",
    medical_notes: "Allergic to penicillin. No other chronic conditions.",
    emergency_contacts: [
      { name: "Marcus Vance (Spouse)", phone: "+1 (555) 234-8910" },
      { name: "Arthur Pendleton (Attorney)", phone: "+1 (555) 234-8911" },
    ],
    general_instructions:
      "In a medical emergency, contact Marcus Vance or Arthur Pendleton, Esq. Digital vault remains locked until multi-person verification.",
    show_blood_group: true,
    show_allergies: true,
    show_emergency_contacts: true,
    is_active: true,
    revoked_at: null,
    last_rotated_at: new Date().toISOString(),
  });

  await recordAuditEvent({
    estateId: estate.id,
    actorId: owner.id,
    actorEmail: owner.email,
    actorRole: "owner",
    action: "demo.environment_seeded",
    resourceType: "estate",
    resourceId: estate.id,
    status: "success",
    metadata: { assetCount: assetSpecs.length, beneficiaries: 2, verifiers: 2 },
  });

  return { estateId: estate.id, accounts: accountMap };
}
