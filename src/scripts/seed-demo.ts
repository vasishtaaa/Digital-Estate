import { resetAndSeedDemoEnvironment } from "@/lib/services/demo";

async function main() {
  const res = await resetAndSeedDemoEnvironment();
  console.log("Seeded DigitalEstate demo environment:", {
    estateId: res.estateId,
    owner: res.accounts.owner.email,
    beneficiary1: res.accounts.beneficiary1.email,
    beneficiary2: res.accounts.beneficiary2.email,
    verifier1: res.accounts.verifier1.email,
    verifier2: res.accounts.verifier2.email,
    admin: res.accounts.admin.email,
  });
}

main().catch((err) => {
  console.error("Failed to seed demo data:", err);
  process.exit(1);
});
