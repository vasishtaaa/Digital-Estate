import { Conflict } from "@/lib/errors";
import { getDbRepo } from "@/lib/db/repository";
import { cleanupEncryptedBlob, putEncryptedBlob } from "./private-storage";

export async function storeReservedUpload<T>(estateId: string, bucket: string, path: string,
  ciphertext: Buffer, insert: () => Promise<T>, verify: () => Promise<T | null>) {
  const repo = getDbRepo();
  if (!await repo.reserveStorage(estateId, ciphertext.length)) throw new Conflict("Estate encrypted storage quota exceeded.");
  try {
    await putEncryptedBlob(bucket, path, ciphertext);
    try { return await insert(); }
    catch (error) {
      // A disconnected database can acknowledge a commit late. Preserve the blob when status is unknown.
      const existing = await verify().catch(() => { throw new UncertainUpload(); });
      if (existing) return existing;
      throw error;
    }
  } catch (error) {
    if (!(error instanceof UncertainUpload)) {
      await cleanupEncryptedBlob(bucket, path);
      await repo.releaseStorage(estateId, ciphertext.length);
    }
    throw error;
  }
}

class UncertainUpload extends Error {
  constructor() { super("Upload status could not be confirmed."); }
}
