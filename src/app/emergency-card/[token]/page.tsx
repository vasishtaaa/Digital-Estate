import { headers } from "next/headers";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { EmergencyCardView } from "@/components/estate/emergency-card-view";
import { checkPublicEmergencyCardLimit, getSanitizedPublicEmergencyCard } from "@/lib/services/emergency-card";
import { getAppUrl } from "@/lib/config";

export const dynamic = "force-dynamic";
export const metadata = { title: "Emergency Information Card", referrer: "no-referrer", robots: { index: false, follow: false } };

export default async function PublicEmergencyCardPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const limit = await checkPublicEmergencyCardLimit(await headers());
  if (!limit.allowed) return (
    <main id="main" className="mx-auto max-w-xl p-6">
      <h1>Card temporarily unavailable</h1><p>Please wait a moment and try again.</p>
    </main>
  );
  const card = await getSanitizedPublicEmergencyCard(token);
  if (!card) notFound();
  const url = new URL(`/emergency-card/${encodeURIComponent(token)}`, getAppUrl());
  const qr = await QRCode.toDataURL(url.href, { width: 160, margin: 2 }).catch(() => undefined);

  return (
    <main id="main" className="mx-auto max-w-2xl px-4 py-5 sm:py-12 print:m-0 print:p-0">
      <EmergencyCardView card={card} qrSrc={qr} printable />
    </main>
  );
}
