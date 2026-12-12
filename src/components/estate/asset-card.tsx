import Link from "next/link";
import { Building2, CreditCard, FileLock2, Files, HeartHandshake, House, Scale, ShieldCheck } from "lucide-react";
import { AvatarStack } from "@/components/ui/avatar-stack";
import { RelativeTime } from "@/components/ui/relative-time";
import { Seal } from "@/components/ui/seal";
import { StatusPill } from "@/components/ui/status-pill";
import { cn } from "@/lib/utils";
import { ASSET_CATEGORY_LABELS, type AssetCategory, type SensitivityLevel } from "@/types/database";

const categoryIcons = {
  bank_account: CreditCard, insurance_policy: ShieldCheck, property_document: House, business_document: Building2,
  legal_document: Scale, personal_message: HeartHandshake,
};

export function AssetCard({ name, category, institution, sensitivity, fileCount, beneficiaries = [], released, updated, now, href, compact }: {
  name: string; category: AssetCategory; institution?: string; sensitivity: SensitivityLevel; fileCount: number;
  beneficiaries?: readonly { id: string; name: string }[]; released?: boolean; updated: string; now: number;
  href: string; compact?: boolean;
}) {
  const Icon = categoryIcons[category as keyof typeof categoryIcons] ?? FileLock2;
  const institutionTail = institution?.trim().slice(-4);

  return (
    <article className={cn("grid min-w-0 gap-3 rounded-xl border border-line bg-surface p-4", compact && "sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] sm:items-center")}>
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-muted text-accent"><Icon aria-hidden className="size-5" /></span>
        <div className="min-w-0">
          <p className="text-xs text-ink-muted">{ASSET_CATEGORY_LABELS[category]}</p>
          <h3 className="break-words font-semibold"><Link href={href} className="text-ink hover:text-accent hover:underline">{name}</Link></h3>
          {institutionTail && <p className="text-xs text-ink-muted">Institution ····{institutionTail}</p>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
        <StatusPill tone={sensitivity === "critical" ? "rose" : sensitivity === "high" ? "amber" : "zinc"}>{sensitivity}</StatusPill>
        <span className="flex items-center gap-1"><Seal state={released ? "unsealed" : "sealed"} className="size-7 text-[10px] [&>svg]:size-2" decorative />{released ? "Unlocked" : "Sealed"}</span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-xs text-ink-muted sm:border-t-0 sm:pt-0">
        <span className="flex items-center gap-1 tabular-nums"><Files aria-hidden className="size-4" />{fileCount} {fileCount === 1 ? "file" : "files"}</span>
        {!!beneficiaries.length && <AvatarStack people={beneficiaries} limit={3} />}
        <span>Updated <RelativeTime date={updated} now={now} /></span>
      </div>
    </article>
  );
}
