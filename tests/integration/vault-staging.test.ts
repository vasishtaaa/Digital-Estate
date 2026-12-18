import { generateKeyPairSync, randomBytes } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { encryptBuffer, packMfaSecret } from "@/lib/security/crypto";
import { sealVaultRing } from "@/lib/security/vault-envelope";
import { verifyRecovery } from "@/scripts/rotate-keys";
import { approveFixture } from "../vault-fixture";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("checks paginated Supabase recovery and storage locally without network or writes", async () => {
  const origin = "https://vault-stage.invalid";
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", origin);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fixture");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "fixture");
  const { publicKey, privateKey } = generateKeyPairSync("ml-kem-768");
  const ring = JSON.stringify({ stage: randomBytes(32).toString("hex") });
  vi.stubEnv("VAULT_ENCRYPTION_KEY_ID", "stage");
  vi.stubEnv("VAULT_ENCRYPTION_KEY", undefined);
  vi.stubEnv("VAULT_ENCRYPTION_KEYS", undefined);
  vi.stubEnv("VAULT_SEALED_RING", sealVaultRing(ring, publicKey));
  vi.stubEnv("VAULT_MLKEM_PRIVATE_KEY", privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"));
  vi.stubEnv("VAULT_REQUIRE_SEALED", "true");
  approveFixture(publicKey, ring, "stage");

  const profiles = Array.from({ length: 101 }, (_, index) => {
    const id = String(index + 1).padStart(3, "0");
    return { id, mfa_secret_encrypted: packMfaSecret("fixture", id), mfa_pending_secret_encrypted: null };
  });
  const file = encryptBuffer(Buffer.from("synthetic estate"), "vault:e:a", "f");
  const files = [{ id: "f", asset_id: "a", estate_id: "e", storage_bucket: "fixture", storage_path: "f.enc",
    encryption_iv: file.iv, encryption_auth_tag: file.authTag, encryption_key_id: file.keyId }];
  let missing = false;
  const requests: Request[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    requests.push(request);
    if (url.origin !== origin || request.method !== "GET") throw new Error("Unexpected staging request.");
    if (url.pathname.startsWith("/storage/")) {
      if (!url.pathname.endsWith("/fixture/f.enc") || missing) {
        return Response.json({ message: "Missing blob" }, { status: 404 });
      }
      return new Response(new Uint8Array(file.ciphertext));
    }
    const table = url.pathname.split("/").pop();
    const rows = table === "profiles" ? profiles : table === "asset_files" ? files : [];
    const after = url.searchParams.get("id")?.replace(/^gt\./, "") ?? "";
    return Response.json(rows.filter(row => row.id > after).slice(0, Number(url.searchParams.get("limit"))));
  });
  const inventory = await verifyRecovery();
  expect(inventory.records).toBe(102);
  expect(requests.some(request => request.url.includes("id=gt.100"))).toBe(true);
  const last = profiles.pop()!;
  await expect(verifyRecovery(inventory.digest)).rejects.toThrow(/inventory mismatch/);
  profiles.push(last);
  missing = true;
  await expect(verifyRecovery(inventory.digest)).rejects.toThrow(/storage download failed/);
  missing = false;
  expect(await verifyRecovery(inventory.digest)).toEqual(inventory);
  expect(requests.every(request => request.method === "GET")).toBe(true);
});
