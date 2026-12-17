import type { Asset, AssetPermission, Beneficiary } from "@/types/database";

// The overview needs labels and counts only. Assignment does not imply a release grant.
export function dashboardPreview(assets: Asset[], beneficiaries: Beneficiary[], permissions: AssetPermission[]) {
  const people = beneficiaries.filter(person => person.status === "accepted" || person.status === "invited");
  const names = new Map(people.map(person => [person.id, person.full_name]));
  const records = new Set(assets.map(asset => asset.id));
  const recipients = new Map<string, Set<string>>();
  const counts = new Map<string, number>();
  for (const { asset_id, beneficiary_id, revoked_at } of permissions) {
    if (revoked_at || !names.has(beneficiary_id) || !records.has(asset_id)) continue;
    const assigned = recipients.get(asset_id) ?? new Set<string>();
    if (assigned.has(beneficiary_id)) continue;
    assigned.add(beneficiary_id);
    recipients.set(asset_id, assigned);
    counts.set(beneficiary_id, (counts.get(beneficiary_id) ?? 0) + 1);
  }
  const recent = [...assets].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
  return {
    people: people.slice(0, 3).map(({ id, full_name, relationship, status }) => ({
      id, name: full_name, relationship, status, count: counts.get(id) ?? 0,
    })),
    records: recent.slice(0, 4).map(({ id, name, category }) => {
      const ids = [...(recipients.get(id) ?? [])];
      return { id, name, category, recipient: names.get(ids[0]) ?? null, count: ids.length };
    }),
  };
}

export type DashboardPreview = ReturnType<typeof dashboardPreview>;
