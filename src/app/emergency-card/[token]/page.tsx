import { getSanitizedPublicEmergencyCard } from "@/lib/services/emergency-card";
import { PublicCardContent } from "./public-card-content";

export const dynamic = "force-dynamic";
export const metadata = { title: "Emergency Information Card" };

export default async function PublicEmergencyCardPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const card = await getSanitizedPublicEmergencyCard(token);
  return <PublicCardContent card={card} />;
}
