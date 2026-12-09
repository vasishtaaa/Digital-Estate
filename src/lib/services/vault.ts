import { Forbidden, NotFound, Validation } from "@/lib/errors";
import { scanUpload } from "@/lib/security/scan-upload";
import { storeReservedUpload } from "@/lib/storage/reserved-upload";
import crypto from "node:crypto";
import { getStorageBuckets } from "@/lib/config";
import { getDbRepo } from "@/lib/db/repository";
import { decryptBuffer, encryptBuffer } from "@/lib/security/crypto";
import { validateUploadedFile } from "@/lib/security/file-validation";
import {
  cleanupEncryptedBlob,
  getEncryptedBlob,
} from "@/lib/storage/private-storage";
import { hasDisallowedCredentialWarning } from "@/lib/validation/schemas";
import { recordAuditEvent, recordAuditEventStrict } from "./audit";
import { authorizeAssetFileAccess, requireEstateOwner } from "./access-control";
import type { Asset, AssetFile, Profile } from "@/types/database";

export async function createVaultAsset(
  user: Profile,
  input: {
    estateId: string;
    name: string;
    category: Asset["category"];
    description: string;
    institutionName: string;
    maskedReference: string;
    estimatedValue: number | null;
    currency: string;
    accessConditions: string;
    sensitivityLevel: Asset["sensitivity_level"];
    isEssential: boolean;
  }
): Promise<Asset> {
  await requireEstateOwner(input.estateId, user);

  const warning = hasDisallowedCredentialWarning(
    Object.values(input).filter((value) => typeof value === "string").join(" ")
  );
  if (warning) {
    throw new Validation(warning);
  }

  const asset = await getDbRepo().createAsset({
    estate_id: input.estateId,
    owner_id: user.id,
    name: input.name,
    category: input.category,
    description: input.description,
    institution_name: input.institutionName,
    masked_reference: input.maskedReference,
    estimated_value: input.estimatedValue,
    currency: input.currency,
    access_conditions: input.accessConditions,
    sensitivity_level: input.sensitivityLevel,
    is_essential: input.isEssential,
  });

  await recordAuditEvent({
    estateId: input.estateId,
    actorId: user.id,
    actorEmail: user.email,
    actorRole: "owner",
    action: "asset.create",
    resourceType: "asset",
    resourceId: asset.id,
    status: "success",
    metadata: { category: asset.category },
  });

  return asset;
}

export async function uploadEncryptedAssetFile(params: {
  user: Profile;
  assetId: string;
  originalFilename: string;
  mimeType: string;
  plaintextBuffer: Buffer;
}): Promise<AssetFile> {
  const repo = getDbRepo();
  const asset = await repo.getAssetById(params.assetId);
  if (!asset) throw new NotFound("Asset not found.");
  const estate = await requireEstateOwner(asset.estate_id, params.user);

  const validation = validateUploadedFile(
    params.originalFilename,
    params.mimeType,
    params.plaintextBuffer
  );
  if (!validation.ok) {
    await recordAuditEvent({
      estateId: estate.id,
      actorId: params.user.id,
      actorEmail: params.user.email,
      actorRole: "owner",
      action: "asset_file.upload_rejected",
      resourceType: "asset",
      resourceId: asset.id,
      status: "denied",
      metadata: { reason: validation.error },
    });
    throw new Validation(validation.error);
  }

  await scanUpload(params.plaintextBuffer);
  const fileId = crypto.randomUUID();
  const encrypted = encryptBuffer(
    params.plaintextBuffer,
    `vault:${estate.id}:${asset.id}`, fileId
  );
  const bucket = getStorageBuckets().vault;
  const storagePath = `${estate.id}/${asset.id}/${crypto.randomUUID()}-${validation.data.sanitizedFilename}.enc`;

  const fileRecord = await storeReservedUpload(estate.id, bucket, storagePath, encrypted.ciphertext, () => repo.createAssetFile({
    id: fileId,
    asset_id: asset.id,
    estate_id: estate.id,
    uploaded_by: params.user.id,
    original_filename: validation.data.sanitizedFilename,
    sanitized_filename: validation.data.sanitizedFilename,
    mime_type: validation.data.mimeType,
    file_extension: validation.data.extension,
    file_size_bytes: params.plaintextBuffer.length,
    sha256_checksum: encrypted.checksum,
    storage_bucket: bucket,
    storage_path: storagePath,
    encryption_alg: "aes-256-gcm",
    encryption_iv: encrypted.iv,
    encryption_auth_tag: encrypted.authTag,
    encryption_key_id: encrypted.keyId,
    preview_safe: validation.data.previewSafe,
  }), () => repo.getAssetFileById(fileId));

  await recordAuditEvent({
    estateId: estate.id,
    actorId: params.user.id,
    actorEmail: params.user.email,
    actorRole: "owner",
    action: "asset_file.upload",
    resourceType: "asset_file",
    resourceId: fileRecord.id,
    status: "success",
    metadata: {
      assetId: asset.id,
      sizeBytes: fileRecord.file_size_bytes,
      encryptionAlg: "aes-256-gcm",
    },
  });

  return fileRecord;
}

export async function decryptAuthorizedAssetFile(params: {
  fileId: string;
  user: Profile;
  mode: "preview" | "download";
}): Promise<{
  file: AssetFile;
  plaintext: Buffer;
}> {
  const authz = await authorizeAssetFileAccess(params);
  const repo = getDbRepo();
  const file = await repo.getAssetFileById(params.fileId);

  if (!authz.allowed || !file || !authz.asset) {
    await recordAuditEventStrict({
      estateId: file?.estate_id ?? null,
      actorId: params.user.id,
      actorEmail: params.user.email,
      actorRole: params.user.platform_role,
      action: `asset_file.${params.mode}_denied`,
      resourceType: "asset_file",
      resourceId: params.fileId,
      status: "denied",
      metadata: { reason: authz.reason ?? "Unauthorized" },
    });
    throw new Forbidden(authz.reason ?? "Unauthorized document access.");
  }

  if (params.mode === "preview" && !file.preview_safe) {
    throw new Forbidden("Inline preview is disabled for this file type to prevent unsafe execution. Use secure download.");
  }

  const ciphertext = await getEncryptedBlob(file.storage_bucket, file.storage_path);
  const plaintext = decryptBuffer(
    ciphertext,
    file.encryption_iv,
    file.encryption_auth_tag,
    `vault:${file.estate_id}:${file.asset_id}`, file.encryption_key_id, file.id
  );

  await recordAuditEventStrict({
    estateId: file.estate_id,
    actorId: params.user.id,
    actorEmail: params.user.email,
    actorRole: authz.asset.owner_id === params.user.id ? "owner" : "beneficiary",
    action: params.mode === "download" ? "asset_file.download" : "asset_file.preview",
    resourceType: "asset_file",
    resourceId: file.id,
    status: "success",
    metadata: { assetId: file.asset_id },
  });

  return { file, plaintext };
}

export async function deleteVaultAsset(user: Profile, assetId: string): Promise<void> {
  const repo = getDbRepo();
  const asset = await repo.getAssetById(assetId);
  if (!asset) throw new NotFound("Asset not found.");
  const estate = await requireEstateOwner(asset.estate_id, user);

  const files = await repo.listAssetFilesByAsset(assetId);
  await repo.deleteAsset(assetId);
  for (const file of files) await cleanupEncryptedBlob(file.storage_bucket, file.storage_path);

  await recordAuditEvent({
    estateId: estate.id,
    actorId: user.id,
    actorEmail: user.email,
    actorRole: "owner",
    action: "asset.delete",
    resourceType: "asset",
    resourceId: assetId,
    status: "success",
  });
}
