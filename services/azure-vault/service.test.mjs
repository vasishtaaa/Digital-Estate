import assert from "node:assert/strict";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import test from "node:test";
import { generateKeyPair, SignJWT } from "jose";
import { checkpointDigest, recipientFingerprint, releaseDigest, retainedKeys, sealVaultRing } from "../../src/lib/security/vault-envelope.ts";
import { createProbe, issuer } from "./service.mjs";
import { azureStore } from "./store.mjs";

const signer = await generateKeyPair("RS256");
const recipient = generateKeyPairSync("ml-kem-768");
const ring = { test: randomBytes(32).toString("hex") };
const envelope = sealVaultRing(JSON.stringify(ring), recipient.publicKey);
const pin = {
  scope: "test", generation: 1, retained: retainedKeys(new Map(Object.entries(ring)), null),
  digest: releaseDigest("test", 1, "test", recipientFingerprint(recipient.publicKey), envelope),
};
const approval = { deploymentId: "dpl_Test1", generation: 1, checkpoint: checkpointDigest(pin) };
const settings = {
  jwks: signer.publicKey, pin, envelope, activeId: "test",
  current: async () => approval,
  privateKey: async () => recipient.privateKey.export({ type: "pkcs8", format: "der" }).toString("base64"),
};
const sign = (claims = {}) => new SignJWT({
  iss: issuer, aud: "https://vercel.com/vast4", sub: "owner:vast4:project:digital-estate:environment:preview",
  owner_id: "team_3r5VZSHVCc94A2T1eXnCoHfR", project_id: "prj_pCmFIMHZpDWcDEj1eiObRTy0ujJh",
  deployment_id: approval.deploymentId, environment: "preview", exp: Math.floor(Date.now() / 1000) + 60, ...claims,
}).setIssuedAt().setProtectedHeader({ alg: "RS256" }).sign(signer.privateKey);

test("approved preview can verify a disposable ring without exporting it", async () => {
  assert.equal(await createProbe(settings)(await sign()), 204);
  assert.throws(() => createProbe({ ...settings, pin: { ...pin, scope: "production" } }));
});

test("unapproved requests never read the recipient secret", async () => {
  let reads = 0;
  const probe = createProbe({ ...settings, privateKey: async () => { reads++; } });
  assert.equal(await probe(""), 401);
  for (const claims of [{ exp: 1 }, { iss: "other" }, { aud: "other" }, { sub: "other" }]) {
    assert.equal(await probe(await sign(claims)), 401);
  }
  for (const claims of [{ environment: "production" }, { deployment_id: "dpl_Old" }, { project_id: "other" }, { owner_id: "other" }]) {
    assert.equal(await probe(await sign(claims)), 403);
  }
  assert.equal(reads, 0);
});

test("a changed checkpoint or an unavailable store prevents success", async () => {
  let checks = 0;
  const current = async () => ++checks === 1 ? approval : { ...approval, generation: 2 };
  assert.equal(await createProbe({ ...settings, current })(await sign()), 403);
  assert.equal(await createProbe({ ...settings, current: async () => null })(await sign()), 503);
  assert.equal(await createProbe({ ...settings, privateKey: async () => "" })(await sign()), 503);
});

test("Azure checks the current recipient version and rereads approval for each request", async () => {
  const recipientVersion = "a".repeat(32);
  let revision = 1;
  let change = false;
  let keyVersion = recipientVersion;
  const store = azureStore({
    async getSecret(name) {
      if (name === "pilot-recipient") {
        if (change) revision++;
        return { value: await settings.privateKey(), properties: { version: keyVersion } };
      }
      assert.equal(name, "pilot-approval");
      return { value: JSON.stringify({ ...approval, recipientVersion }), properties: { version: String(revision) } };
    },
  });
  const token = await sign();
  const probe = createProbe({ ...settings, ...store });
  assert.equal(await probe(token), 204);
  change = true;
  assert.equal(await probe(token), 403);
  keyVersion = "b".repeat(32);
  assert.equal(await probe(token), 503);
});
