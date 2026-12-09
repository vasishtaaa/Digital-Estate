import fs from "node:fs";
import path from "node:path";
import { isSupabaseConfigured } from "@/lib/config";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

function getLocalStorageRoot(): string {
  return (
    process.env.DIGITALESTATE_STORAGE_PATH ||
    path.join(process.cwd(), ".digitalestate", "storage")
  );
}

function assertSafeStoragePath(storagePath: string): string {
  const normalized = storagePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized || normalized.includes("..")) {
    throw new Error("Invalid storage object path");
  }
  return normalized;
}

export async function putEncryptedBlob(
  bucket: string,
  storagePath: string,
  ciphertext: Buffer
): Promise<void> {
  const safePath = assertSafeStoragePath(storagePath);

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.storage.from(bucket).upload(safePath, ciphertext, {
      contentType: "application/octet-stream",
      upsert: false,
    });
    if (error) {
      throw new Error(`Supabase private storage upload failed: ${error.message}`);
    }
    return;
  }

  const root = getLocalStorageRoot();
  const fullPath = path.join(/*turbopackIgnore: true*/ root, bucket, ...safePath.split("/"));
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, ciphertext);
}

export async function getEncryptedBlob(
  bucket: string,
  storagePath: string
): Promise<Buffer> {
  const safePath = assertSafeStoragePath(storagePath);

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.storage.from(bucket).download(safePath);
    if (error || !data) {
      throw new Error(
        `Supabase private storage download failed: ${error?.message ?? "Missing blob"}`
      );
    }
    return Buffer.from(await data.arrayBuffer());
  }

  const root = getLocalStorageRoot();
  const fullPath = path.join(/*turbopackIgnore: true*/ root, bucket, ...safePath.split("/"));
  if (!fs.existsSync(fullPath)) {
    throw new Error("Encrypted document payload not found in private storage.");
  }
  return fs.readFileSync(fullPath);
}

export async function deleteEncryptedBlob(
  bucket: string,
  storagePath: string
): Promise<void> {
  const safePath = assertSafeStoragePath(storagePath);

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.storage.from(bucket).remove([safePath]);
    if (error) throw error;
    return;
  }

  const root = getLocalStorageRoot();
  const fullPath = path.join(/*turbopackIgnore: true*/ root, bucket, ...safePath.split("/"));
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}

export async function cleanupEncryptedBlob(bucket: string, storagePath: string) {
  try { await deleteEncryptedBlob(bucket, storagePath); }
  catch { console.error("Private storage cleanup required", { bucket, storagePath }); }
}
