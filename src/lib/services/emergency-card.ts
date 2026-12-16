import QRCode from "qrcode";
import { getAppUrl } from "@/lib/config";
import { getDbRepo } from "@/lib/db/repository";
import { getClientIp } from "@/lib/api/client-ip";
import { generateRandomToken } from "@/lib/security/crypto";
import { limitKey, rateLimiter } from "@/lib/security/rate-limit";
import { recordAuditEvent } from "./audit";
import { requireEstateOwner } from "./access-control";
import type { EmergencyCard, Profile } from "@/types/database";

export function checkPublicEmergencyCardLimit(headers: Headers) {
  return rateLimiter().check(limitKey("emergency-card:public", getClientIp(headers)), 30, 60_000);
}

export async function upsertOwnerEmergencyCard(
  owner: Profile,
  input: {
    estateId: string;
    preferredName: string;
    emergencyContacts: Array<{ name: string; phone: string }>;
    bloodGroup: string;
    allergies: string;
    generalInstructions: string;
    showBloodGroup: boolean;
    showAllergies: boolean;
    showEmergencyContacts: boolean;
    isActive: boolean;
    rotateToken?: boolean;
  }
): Promise<{ card: EmergencyCard; qrDataUrl: string; publicUrl: string }> {
  const estate = await requireEstateOwner(input.estateId, owner);
  const repo = getDbRepo();
  const existing = await repo.getEmergencyCardByEstate(estate.id);
  const now = new Date().toISOString();

  const token =
    input.rotateToken || !existing?.public_token
      ? generateRandomToken(24)
      : existing.public_token;

  const card = await repo.upsertEmergencyCard({
    estate_id: estate.id,
    owner_id: owner.id,
    public_token: token,
    preferred_name: input.preferredName,
    emergency_contact_name: input.emergencyContacts[0].name,
    emergency_contact_phone: input.emergencyContacts[0].phone,
    blood_group: input.bloodGroup,
    medical_notes: input.allergies,
    emergency_contacts: input.emergencyContacts,
    general_instructions: input.generalInstructions,
    show_blood_group: input.showBloodGroup,
    show_allergies: input.showAllergies,
    show_emergency_contacts: input.showEmergencyContacts,
    is_active: input.isActive,
    revoked_at: input.isActive ? null : now,
    last_rotated_at:
      input.rotateToken || !existing ? now : existing.last_rotated_at,
  });

  const publicUrl = `${getAppUrl()}/emergency-card/${card.public_token}`;
  const qrDataUrl = await QRCode.toDataURL(publicUrl, {
    width: 280,
    margin: 2,
    color: {
      dark: "#0B0B0C",
      light: "#FFFFFF",
    },
  });

  await recordAuditEvent({
    estateId: estate.id,
    actorId: owner.id,
    actorEmail: owner.email,
    actorRole: "owner",
    action: input.rotateToken
      ? "emergency_card.rotate_token"
      : "emergency_card.update",
    resourceType: "emergency_card",
    resourceId: card.id,
    status: "success",
  });

  return { card, qrDataUrl, publicUrl };
}

export async function getSanitizedPublicEmergencyCard(token: string): Promise<{
  active: boolean;
  bloodGroup?: string;
  allergies?: string;
  emergencyContacts?: Array<{ name: string; phone: string }>;
} | null> {
  const card = await getDbRepo().getEmergencyCardByToken(token);
  if (!card?.is_active || card.revoked_at) return null;
  const active = card.is_active && !card.revoked_at;
  const fieldsShown: string[] = [];
  if (active && card.show_blood_group) fieldsShown.push("blood_group");
  if (active && card.show_allergies) fieldsShown.push("allergies");
  if (active && card.show_emergency_contacts) fieldsShown.push("emergency_contacts");
  await recordAuditEvent({
    estateId: card.estate_id,
    actorEmail: "anonymous",
    actorRole: "public",
    action: "emergency_card.public_access",
    resourceType: "emergency_card",
    resourceId: card.id,
    status: active ? "success" : "denied",
    metadata: { fieldsShown, active },
  });

  if (!active) return { active: false };

  return {
    active: true,
    ...(card.show_blood_group ? { bloodGroup: card.blood_group } : {}),
    ...(card.show_allergies ? { allergies: card.medical_notes } : {}),
    ...(card.show_emergency_contacts
      ? {
          emergencyContacts: card.emergency_contacts.map(({ name, phone }) => ({
            name,
            phone,
          })),
        }
      : {}),
  };
}
