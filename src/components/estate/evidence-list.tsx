import { FileText, FilePlus2, HeartPulse, Scale } from "lucide-react";
import { StatusPill } from "@/components/ui/status-pill";
import { formatBytes } from "@/lib/utils";
import type { EvidenceDocumentType } from "@/types/database";

const evidenceTypes = {
  death_certificate: { label: "Death certificate", icon: FileText },
  medical_record: { label: "Medical record", icon: HeartPulse },
  legal_affidavit: { label: "Legal affidavit", icon: Scale },
  other: { label: "Supporting document", icon: FilePlus2 },
};

interface EvidenceItem {
  id: string;
  filename: string;
  type: EvidenceDocumentType;
  bytes?: number;
  href?: string;
}

export function EvidenceList({ items }: { items: readonly EvidenceItem[] }) {
  if (!items.length) return <p className="text-sm text-ink-muted">No supporting documents have been added.</p>;

  return (
    <ul aria-label="Supporting documents" className="divide-y divide-line">
      {items.map(({ id, filename, type, bytes, href }) => {
        const { label, icon: Icon } = evidenceTypes[type];
        return (
          <li key={id} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-muted" />
              <div className="min-w-0">
                <p className="break-words text-sm font-medium">{filename}</p>
                <p className="text-xs text-ink-muted">{label}{bytes != null && <> · {formatBytes(bytes)}</>}</p>
              </div>
            </div>
            <StatusPill tone="emerald">Encrypted</StatusPill>
            {href && <a className="flex min-h-11 items-center text-sm font-medium text-accent underline underline-offset-4" href={href} target="_blank" rel="noreferrer">
              Download<span className="sr-only"> {filename}. Opens a secure download in a new tab.</span>
            </a>}
          </li>
        );
      })}
    </ul>
  );
}
