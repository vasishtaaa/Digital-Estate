import type { Asset, AssetCategory, TrustedVerifier } from "@/types/database";

export interface AssetDiscoveryCandidate {
  institutionName: string;
  category: AssetCategory;
  maskedReference: string;
}

export function extractAssetDiscoveryCandidate(text: string): AssetDiscoveryCandidate {
  const institution =
    text.match(
      /\b(?:institution|issuer|insurer|provider|bank)\s*[:=-]\s*([^\r\n,;]{2,100})/i
    )?.[1] ??
    text.match(
      /\b([A-Z][A-Za-z&.' -]{1,60}\b(?:Bank|Insurance|Life|Mutual|Finance|EPFO))\b/
    )?.[1] ??
    "";
  const reference = text.match(
    /\b(?:policy|account|member|reference|claim|UAN)(?:\s*(?:no\.?|number|id))?\s*[:#=-]\s*([A-Z0-9][A-Z0-9/-]{3,31})/i
  )?.[1];
  const normalized = text.toLowerCase();
  const category: AssetCategory =
    /\b(epf|epfo|provident fund|uan)\b/i.test(normalized)
      ? "investment"
      : /\b(insurance|policy|premium|insurer)\b/i.test(normalized)
        ? "insurance_policy"
        : /\b(bank|account|savings|current account)\b/i.test(normalized)
          ? "bank_account"
          : "other";

  return {
    institutionName: institution.trim().replace(/\s+/g, " "),
    category,
    maskedReference: reference
      ? `****${reference.replace(/[^A-Z0-9]/gi, "").slice(-4)}`
      : "",
  };
}

export function findNomineeMismatches(input: {
  assets: Asset[];
  nomineeByAssetId: ReadonlyMap<string, string>;
  beneficiaries: Array<{ full_name: string; status: string }>;
}): Array<{ assetId: string; assetName: string; nominee: string }> {
  const plannedNames = new Set(
    input.beneficiaries
      .filter((beneficiary) => beneficiary.status === "accepted")
      .map((beneficiary) => normalizePersonName(beneficiary.full_name))
  );
  const mismatches: Array<{ assetId: string; assetName: string; nominee: string }> = [];
  for (const asset of input.assets) {
    const nominee = input.nomineeByAssetId.get(asset.id)?.trim();
    if (!nominee) continue;
    if (!plannedNames.has(normalizePersonName(nominee))) {
      mismatches.push({ assetId: asset.id, assetName: asset.name, nominee });
    }
  }
  return mismatches;
}

function normalizePersonName(name: string): string {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

export interface ClaimChecklistTemplate {
  id: string;
  label: string;
  kind: "document" | "step";
}

export const CLAIM_CHECKLISTS: Record<
  "insurance" | "bank" | "epf",
  ClaimChecklistTemplate[]
> = {
  insurance: [
    { id: "policy-copy", label: "Policy schedule or policy number", kind: "document" },
    { id: "claim-form", label: "Insurer's current claim form", kind: "document" },
    { id: "identity", label: "Claimant identity and bank details", kind: "document" },
    { id: "event-proof", label: "Event proof required by the insurer (for example, death or medical records)", kind: "document" },
    { id: "notify-insurer", label: "Notify the insurer and record the claim reference", kind: "step" },
    { id: "submit-and-track", label: "Submit the requested documents and track the claim", kind: "step" },
  ],
  bank: [
    { id: "account-proof", label: "Account or deposit proof and account reference", kind: "document" },
    { id: "claim-form", label: "Bank's current claim / settlement form", kind: "document" },
    { id: "claimant-identity", label: "Claimant identity, address, and bank details", kind: "document" },
    { id: "nominee-or-legal-proof", label: "Nominee proof or documents requested for legal heirs", kind: "document" },
    { id: "notify-bank", label: "Notify the bank through its official channel", kind: "step" },
    { id: "submit-and-track", label: "Submit the bank's required documents and track the case", kind: "step" },
  ],
  epf: [
    { id: "member-details", label: "UAN / member ID and available service details", kind: "document" },
    { id: "identity-and-bank", label: "Claimant identity, address, and bank details", kind: "document" },
    { id: "nominee-proof", label: "Nominee / family details and supporting proof", kind: "document" },
    { id: "event-proof", label: "Death or incapacity proof, when relevant to the claim", kind: "document" },
    { id: "employer-epfo", label: "Contact the employer or EPFO channel to confirm applicable claim forms", kind: "step" },
    { id: "separate-benefits", label: "Check applicable provident-fund, pension, and insurance benefits", kind: "step" },
    { id: "track-claim", label: "Submit through the official channel and track the claim reference", kind: "step" },
  ],
};

export function getUnresponsiveVerifierInvites(
  verifiers: TrustedVerifier[],
  nowMs = Date.now(),
  unansweredAfterDays = 14
): TrustedVerifier[] {
  const threshold = unansweredAfterDays * 86_400_000;
  return verifiers.filter((verifier) =>
    verifier.status === "invited" &&
    nowMs - Date.parse(verifier.invited_at) >= threshold
  );
}
