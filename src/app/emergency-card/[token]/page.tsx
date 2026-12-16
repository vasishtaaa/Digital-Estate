import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { PublicCardContent } from "./public-card-content";
import { checkPublicEmergencyCardLimit, getSanitizedPublicEmergencyCard } from "@/lib/services/emergency-card";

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
  return <PublicCardContent card={card} />;
}
