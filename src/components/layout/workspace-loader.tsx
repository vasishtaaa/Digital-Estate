import { DigitalEstateLogo } from "@/components/brand/logo";

export function WorkspaceLoader({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="estate-loader flex min-h-[55vh] flex-col items-center justify-center gap-5 text-sm"
    >
      <DigitalEstateLogo size={56} showWordmark={false} />
      {label}
      <span className="estate-track" aria-hidden />
    </div>
  );
}
