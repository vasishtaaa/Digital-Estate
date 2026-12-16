import { decryptText, encryptText } from "./crypto";

export const metadataFields = ["description", "institution_name", "masked_reference"] as const;
type Field = typeof metadataFields[number];
type Metadata = Partial<Record<Field, string>>;

export function encryptMetadata(estateId: string, id: string, values: Metadata): Metadata {
  const result: Metadata = {};
  for (const field of metadataFields) {
    if (values[field] === undefined) continue;
    const enc = encryptText(values[field], `assetmeta:${estateId}:${id}:${field}`);
    const key = Buffer.from(enc.keyId).toString("base64url");
    result[field] = `enc:v1:${key}.${enc.iv}.${enc.authTag}.${enc.ciphertextBase64}`;
  }
  return result;
}

export function decryptMetadata(estateId: string, id: string, field: Field, value: string) {
  if (!value.startsWith("enc:v1:")) throw new Error("Invalid encrypted asset metadata.");
  const parts = value.slice(7).split(".");
  if (parts.length !== 4) throw new Error("Invalid encrypted asset metadata.");
  const [key, iv, tag, body] = parts;
  return decryptText(body, iv, tag, `assetmeta:${estateId}:${id}:${field}`, Buffer.from(key, "base64url").toString());
}
