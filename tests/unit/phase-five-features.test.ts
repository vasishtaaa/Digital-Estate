import { describe, expect, it } from "vitest";
import {
  CLAIM_CHECKLISTS,
  extractAssetDiscoveryCandidate,
  findNomineeMismatches,
} from "@/lib/services/feature-templates";
import { delegationRecordSchema } from "@/lib/validation/feature-schemas";
import type { Asset } from "@/types/database";

const makeAsset = (id: string, name: string): Asset => ({
  id,
  estate_id: "estate-1",
  owner_id: "owner-1",
  name,
  category: "bank_account",
  description: "",
  institution_name: "",
  masked_reference: "",
  estimated_value: null,
  currency: "INR",
  access_conditions: "",
  sensitivity_level: "standard",
  is_essential: false,
  created_at: "",
  updated_at: "",
});

describe("Phase 5 feature helpers", () => {
  it("extracts a bank and masks statement references before review", () => {
    const candidate = extractAssetDiscoveryCandidate(
      "Bank: Example Bank\nAccount No: ACCT-7391842"
    );

    expect(candidate).toEqual({
      institutionName: "Example Bank",
      category: "bank_account",
      maskedReference: "****1842",
    });
    expect(JSON.stringify(candidate)).not.toContain("ACCT-7391842");
  });

  it("does not treat an unaccepted beneficiary as a plan match", () => {
    const mismatches = findNomineeMismatches({
      assets: [makeAsset("asset-1", "Savings account")],
      nomineeByAssetId: new Map([["asset-1", "  JANE   DOE "]]),
      beneficiaries: [{ full_name: "Jane Doe", status: "invited" }],
    });

    expect(mismatches).toEqual([
      { assetId: "asset-1", assetName: "Savings account", nominee: "JANE   DOE" },
    ]);
  });

  it("accepts only bounded task-category delegations", () => {
    const valid = delegationRecordSchema.safeParse({
      delegateName: "Alex Doe",
      delegateEmail: "ALEX@example.com",
      taskCategories: ["bill_payments"],
      durationDays: 30,
    });
    expect(valid.success).toBe(true);
    if (valid.success) expect(valid.data.delegateEmail).toBe("alex@example.com");

    expect(
      delegationRecordSchema.safeParse({
        delegateName: "Alex Doe",
        delegateEmail: "alex@example.com",
        taskCategories: ["vault_access"],
        durationDays: 31,
      }).success
    ).toBe(false);
  });

  it("provides document and action steps for each supported claim type", () => {
    expect(CLAIM_CHECKLISTS.insurance.some((item) => item.kind === "document")).toBe(true);
    expect(CLAIM_CHECKLISTS.bank.some((item) => item.kind === "step")).toBe(true);
    expect(CLAIM_CHECKLISTS.epf.length).toBeGreaterThan(0);
  });
});
