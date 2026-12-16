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
    emergencyContactName: string;
    emergencyContactPhone: string;
    bloodGroup: string;
    medicalNotes: string;
    generalInstructions: string;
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
    emergency_contact_name: input.emergencyContactName,
    emergency_contact_phone: input.emergencyContactPhone,
    blood_group: input.bloodGroup,
    medical_notes: input.medicalNotes,
    general_instructions: input.generalInstructions,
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
      dark: "#09090B",
      light: "#FAFAFA",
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
  preferredName?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  bloodGroup?: string;
  medicalNotes?: string;
  generalInstructions?: string;
  updatedAt?: string;
} | null> {
  const card = await getDbRepo().getEmergencyCardByToken(token);
  if (!card?.is_active || card.revoked_at) return null;

  await recordAuditEvent({
    estateId: card.estate_id,
    actorEmail: "anonymous",
    actorRole: "public",
    action: "emergency_card.viewed",
    resourceType: "emergency_card",
    resourceId: card.id,
    status: "success",
  });
  // Strictly return ONLY explicit public fields — never vault, asset, or beneficiary metadata!
  return {
    active: true,
    preferredName: card.preferred_name,
    emergencyContactName: card.emergency_contact_name,
    emergencyContactPhone: card.emergency_contact_phone,
    bloodGroup: card.blood_group,
    medicalNotes: card.medical_notes,
    generalInstructions: card.general_instructions,
    updatedAt: card.updated_at,
  };
}
