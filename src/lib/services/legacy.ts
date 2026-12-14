import { hasDisallowedCredentialWarning } from "@/lib/validation/schemas";
import { Forbidden, NotFound, Validation } from "@/lib/errors";
import { scanUpload } from "@/lib/security/scan-upload";
import { storeReservedUpload } from "@/lib/storage/reserved-upload";
import crypto from "node:crypto";
import { getStorageBuckets } from "@/lib/config";
import { getDbRepo } from "@/lib/db/repository";
import {
  decryptBuffer,
  decryptText,
  encryptBuffer,
  encryptText,
} from "@/lib/security/crypto";
import { validateUploadedFile } from "@/lib/security/file-validation";
import {
  cleanupEncryptedBlob,
  getEncryptedBlob,
} from "@/lib/storage/private-storage";
import { recordAuditEvent, recordAuditEventStrict } from "./audit";
import { getAcceptedBeneficiaryForEstate, requireEstateOwner } from "./access-control";
import type { LegacyMessage, Profile } from "@/types/database";

export async function createEncryptedLegacyMessage(
  owner: Profile,
  input: {
    estateId: string;
    beneficiaryId: string;
    title: string;
    body: string;
    releaseCondition: LegacyMessage["release_condition"];
    status: "draft" | "sealed";
    attachment?: {
      filename: string;
      mimeType: string;
      buffer: Buffer;
    } | null;
  }
): Promise<LegacyMessage> {
  const estate = await requireEstateOwner(input.estateId, owner);
  const repo = getDbRepo();
  const ben = await repo.getBeneficiaryById(input.beneficiaryId);
  if (!ben || ben.estate_id !== estate.id || ben.status === "revoked") {
    throw new Validation("Selected beneficiary is invalid or revoked.");
  }

  const warning = hasDisallowedCredentialWarning([input.title, input.body, input.attachment?.filename].join(" "));
  if (warning) throw new Validation(warning);
  const messageId = crypto.randomUUID();
  const encryptedBody = encryptText(input.body, `legacy:${estate.id}`, messageId);

  let blob: Buffer | undefined;
  let attachmentMeta: {
    filename: string | null;
    mimeType: string | null;
    sizeBytes: number | null;
    storagePath: string | null;
    iv: string | null;
    authTag: string | null;
    keyId: string | null;
  } = {
    filename: null,
    mimeType: null,
    sizeBytes: null,
    storagePath: null,
    iv: null,
    authTag: null,
    keyId: null,
  };

  if (input.attachment) {
    const val = validateUploadedFile(
      input.attachment.filename,
      input.attachment.mimeType,
      input.attachment.buffer
    );
    if (!val.ok) {
      throw new Validation(val.error);
    }
    await scanUpload(input.attachment.buffer);
    const encFile = encryptBuffer(
      input.attachment.buffer,
      `legacy-file:${estate.id}`, messageId
    );
    const path = `${estate.id}/${crypto.randomUUID()}-${val.data.sanitizedFilename}.enc`;
    blob = encFile.ciphertext;
    attachmentMeta = {
      filename: val.data.sanitizedFilename,
      mimeType: val.data.mimeType,
      sizeBytes: input.attachment.buffer.length,
      storagePath: path,
      iv: encFile.iv,
      authTag: encFile.authTag,
      keyId: encFile.keyId,
    };
  }

  const insert = () => repo.createLegacyMessage({
    id: messageId,
    estate_id: estate.id,
    owner_id: owner.id,
    beneficiary_id: ben.id,
    title: input.title,
    encrypted_body: encryptedBody.ciphertextBase64,
    body_iv: encryptedBody.iv,
    body_auth_tag: encryptedBody.authTag,
    body_key_id: encryptedBody.keyId,
    release_condition: input.releaseCondition,
    status: input.status,
    attachment_filename: attachmentMeta.filename,
    attachment_mime_type: attachmentMeta.mimeType,
    attachment_size_bytes: attachmentMeta.sizeBytes,
    attachment_storage_path: attachmentMeta.storagePath,
    attachment_iv: attachmentMeta.iv,
    attachment_auth_tag: attachmentMeta.authTag,
    attachment_key_id: attachmentMeta.keyId,
  });

  const msg = blob && attachmentMeta.storagePath ? await storeReservedUpload(estate.id, getStorageBuckets().legacy,
    attachmentMeta.storagePath, blob, insert, () => repo.getLegacyMessageById(messageId)) : await insert();

  await recordAuditEvent({
    estateId: estate.id,
    actorId: owner.id,
    actorEmail: owner.email,
    actorRole: "owner",
    action: "legacy_message.create",
    resourceType: "legacy_message",
    resourceId: msg.id,
    status: "success",
    metadata: { status: msg.status },
  });

  return msg;
}

export async function decryptLegacyMessageForUser(
  user: Profile,
  messageId: string
): Promise<{ message: LegacyMessage; plaintextBody: string }> {
  const repo = getDbRepo();
  const msg = await repo.getLegacyMessageById(messageId);
  if (!msg) throw new NotFound("Legacy message not found.");

  const isOwner = msg.owner_id === user.id;
  if (!isOwner) {
    const ben = await getAcceptedBeneficiaryForEstate(msg.estate_id, user);
    if (!ben || ben.id !== msg.beneficiary_id || msg.status !== "released") {
      throw new Forbidden("Unauthorized: This personal legacy message has not been released to you.");
    }
  }

  const plaintextBody = decryptText(
    msg.encrypted_body,
    msg.body_iv,
    msg.body_auth_tag,
    `legacy:${msg.estate_id}`, msg.body_key_id, msg.id
  );

  await recordAuditEventStrict({
    estateId: msg.estate_id, actorId: user.id, actorEmail: user.email,
    actorRole: msg.owner_id === user.id ? "owner" : "beneficiary",
    action: "legacy_message.read", resourceType: "legacy_message", resourceId: messageId, status: "success",
  });
  return { message: msg, plaintextBody };
}

export async function downloadLegacyAttachment(
  user: Profile,
  messageId: string
): Promise<{ filename: string; mimeType: string; buffer: Buffer }> {
  const { message } = await decryptLegacyMessageForUser(user, messageId);
  if (
    !message.attachment_storage_path ||
    !message.attachment_iv ||
    !message.attachment_key_id ||
    !message.attachment_auth_tag
  ) {
    throw new NotFound("No attachment exists on this legacy message.");
  }
  const ciphertext = await getEncryptedBlob(
    getStorageBuckets().legacy,
    message.attachment_storage_path
  );
  const buffer = decryptBuffer(
    ciphertext,
    message.attachment_iv,
    message.attachment_auth_tag,
    `legacy-file:${message.estate_id}`, message.attachment_key_id, message.id
  );
  await recordAuditEventStrict({
    estateId: message.estate_id, actorId: user.id, actorEmail: user.email,
    actorRole: message.owner_id === user.id ? "owner" : "beneficiary",
    action: "legacy_message.attachment_download", resourceType: "legacy_message", resourceId: messageId, status: "success",
  });
  return {
    filename: message.attachment_filename || "attachment.bin",
    mimeType: message.attachment_mime_type || "application/octet-stream",
    buffer,
  };
}

export async function deleteLegacyMessageForOwner(owner: Profile, messageId: string) {
  const repo = getDbRepo();
  const msg = await repo.getLegacyMessageById(messageId);
  if (!msg) throw new NotFound("Legacy message not found.");
  await requireEstateOwner(msg.estate_id, owner);

  await repo.deleteLegacyMessage(msg.id);
  if (msg.attachment_storage_path) {
    await cleanupEncryptedBlob(getStorageBuckets().legacy, msg.attachment_storage_path);
  }

  await recordAuditEvent({
    estateId: msg.estate_id,
    actorId: owner.id,
    actorEmail: owner.email,
    actorRole: "owner",
    action: "legacy_message.delete",
    resourceType: "legacy_message",
    resourceId: msg.id,
    status: "success",
  });
}
