import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/services/auth";
import { getPrimaryEstateForOwner } from "@/lib/services/access-control";
import { getDbRepo } from "@/lib/db/repository";
import { createVaultAsset, uploadEncryptedAssetFile } from "@/lib/services/vault";
import { inviteBeneficiary, inviteTrustedVerifier, assignAssetPermission } from "@/lib/services/people";
import { createEncryptedLegacyMessage } from "@/lib/services/legacy";
import { upsertOwnerEmergencyCard } from "@/lib/services/emergency-card";
import { dispatchNotification } from "@/lib/services/notifications";
import type { Asset } from "@/types/database";

const TEAM_EMAIL = "team-review@example.com";
const samples: { name: string; category: Asset["category"]; value: number; institution: string; ref: string }[] = [
  { name: "[DEMO] Family life insurance", category: "insurance_policy", value: 5000000, institution: "Example Life Assurance", ref: "DEMO-LI-****-101" },
  { name: "[DEMO] Emergency savings", category: "bank_account", value: 250000, institution: "Example Savings Bank", ref: "DEMO-****-202" },
  { name: "[DEMO] Equity mutual fund", category: "investment", value: 480000, institution: "Example Investment House", ref: "DEMO-MF-****-303" },
  { name: "[DEMO] Family apartment", category: "property_document", value: 6500000, institution: "Example Property Registry", ref: "DEMO-PR-****-404" },
  { name: "[DEMO] Health insurance", category: "insurance_policy", value: 1000000, institution: "Example Health Assurance", ref: "DEMO-HI-****-505" },
  { name: "[DEMO] Digital recovery instructions", category: "digital_recovery", value: 0, institution: "Example Digital Services", ref: "DEMO-DR-****-606" },
  { name: "[DEMO] Family will", category: "legal_document", value: 0, institution: "Example Legal Office", ref: "DEMO-WL-****-707" },
  { name: "[DEMO] Vehicle loan", category: "loan_liability", value: 180000, institution: "Example Finance", ref: "DEMO-LN-****-808" },
];

async function teamOwner() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (session.user.email.toLowerCase() !== TEAM_EMAIL || session.user.platform_role !== "user") notFound();
  return session.user;
}

async function populate() {
  "use server";
  const user = await teamOwner();
  const estate = await getPrimaryEstateForOwner(user.id);
  if (estate.owner_id !== user.id) notFound();
  const estateId = estate.id;
  const repo = getDbRepo();
  const assets = await repo.listAssetsByEstate(estateId);
  const seeded: Asset[] = [];
  for (const sample of samples) {
    const asset = assets.find(a => a.name === sample.name) ?? await createVaultAsset(user, {
      estateId, name: sample.name, category: sample.category,
      description: "FICTIONAL TEST RECORD. For academic demonstration only. No real account or policy exists.",
      institutionName: sample.institution, maskedReference: sample.ref,
      estimatedValue: sample.value || null, currency: "INR",
      accessConditions: "Release only after independent verification and waiting period.",
      sensitivityLevel: "high", isEssential: true,
    });
    seeded.push(asset);
  }
  const beneficiaries = await repo.listBeneficiariesByEstate(estateId);
  const people = [
    { fullName: "Meera Demo", email: "de-team-meera@example.invalid", relationship: "Spouse" },
    { fullName: "Ishan Demo", email: "de-team-ishan@example.invalid", relationship: "Sibling" },
    { fullName: "Anaya Demo", email: "de-team-anaya@example.invalid", relationship: "Child" },
  ];
  const nominated = [];
  for (const person of people) {
    const existing = beneficiaries.find(b => b.email === person.email && b.status !== "revoked");
    const beneficiary = existing ?? (await inviteBeneficiary(user, { estateId, ...person })).beneficiary;
    nominated.push(beneficiary);
  }
  const verifiers = await repo.listVerifiersByEstate(estateId);
  for (const person of [
    { fullName: "Rohan Demo", email: "de-team-rohan@example.invalid", relationship: "Family friend" },
    { fullName: "Nisha Demo", email: "de-team-nisha@example.invalid", relationship: "Legal adviser" },
  ]) {
    if (!verifiers.some(v => v.email === person.email && v.status !== "revoked")) {
      await inviteTrustedVerifier(user, { estateId, ...person });
    }
  }
  const permissions = await repo.listAssetPermissionsByEstate(estateId);
  for (let i = 0; i < seeded.length; i++) {
    const asset = seeded[i];
    const beneficiary = nominated[i % nominated.length];
    if (!permissions.some(p => p.asset_id === asset.id && p.beneficiary_id === beneficiary.id)) {
      await assignAssetPermission(user, { estateId, assetId: asset.id, beneficiaryId: beneficiary.id, permissionLevel: i % 2 ? "view" : "view_and_download" });
    }
  }
  const messages = await repo.listLegacyMessagesByEstate(estateId);
  for (let i = 0; i < nominated.length; i++) {
    const title = "[DEMO] Family guidance for " + nominated[i].full_name;
    if (!messages.some(m => m.title === title)) {
      await createEncryptedLegacyMessage(user, { estateId, beneficiaryId: nominated[i].id,
        title, body: "This is a fictional family message for testing. Review the sample records and coordinate with your trusted verifiers.",
        releaseCondition: "upon_emergency_grant", status: i === 2 ? "draft" : "sealed" });
    }
  }
  if (!await repo.getEmergencyCardByEstate(estateId)) {
    await upsertOwnerEmergencyCard(user, { estateId, preferredName: "Aarav Demo (FICTIONAL)",
      emergencyContactName: "Meera Demo (FICTIONAL)", emergencyContactPhone: "+1 202 555 0147",
      bloodGroup: "O+", medicalNotes: "DEMO ONLY — not medical information.",
      generalInstructions: "Academic test card. Do not call the fictional contact or use for an emergency.", isActive: true });
  }
  // Upload real encrypted sample files through the normal storage service.
  // Storage can be unavailable; allow a subsequent run to retry missing files.
  let fileFailures = 0;
  for (const asset of seeded.slice(0, 4)) {
    const filename = "fictional-record.txt";
    try {
      const files = await repo.listAssetFilesByAsset(asset.id);
      if (!files.some(f => f.original_filename === filename)) {
        await uploadEncryptedAssetFile({ user, assetId: asset.id, originalFilename: filename, mimeType: "text/plain",
          plaintextBuffer: Buffer.from("FICTIONAL DIGITAL ESTATE TEST DOCUMENT\n" + asset.name + "\nFor academic testing only; not a financial or legal record.\n") });
      }
    } catch { fileFailures++; }
  }
  const title = "[DEMO] Sample estate records ready";
  if (!(await repo.listNotificationsByUser(user.id)).some(n => n.title === title && n.estate_id === estateId)) {
    await dispatchNotification({ userId: user.id, estateId, type: "permission_changed", title,
      message: "Fictional assets, people and permissions are available for team testing.", actionUrl: "/dashboard/vault" });
  }
  redirect(fileFailures ? "/team-demo-data?files=retry" : "/dashboard");
}

export default async function TeamDemoData({ searchParams }: { searchParams: Promise<{ files?: string }> }) {
  await teamOwner();
  const retry = (await searchParams).files === "retry";
  return <main className="mx-auto max-w-xl space-y-6 px-5 py-16">
    <h1 className="font-editorial text-4xl">Populate your test estate</h1>
    <p>Load eight fictional assets, three beneficiaries, two trusted verifiers, three legacy messages, conditional permissions, an emergency QR card, a notification, and four encrypted sample documents.</p>
    <p className="text-sm text-[var(--text-secondary)]">Only the signed-in team test account is eligible. Existing records are not overwritten. No private assets are released, and invitations remain pending.</p>
    {retry && <p role="alert">The records were added, but some sample files could not be uploaded. You can retry or open the dashboard.</p>}
    <form action={populate}><button className="rounded-lg bg-emerald-500 px-5 py-3 font-semibold text-zinc-950">Load fictional data</button></form>
    <Link href="/dashboard" className="underline">Return to dashboard</Link>
  </main>;
}
