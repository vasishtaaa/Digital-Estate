# Sealed vault keys

**Security hold.** No release is approved in [vault-policy.ts](../src/lib/security/vault-policy.ts). This build also refuses sealed operation in production even with a pin. Keep production unchanged. Leave the sealed variables, generation and flag absent on existing plaintext installations. Even empty entries count as present. The server rejects sealed inputs without explicit opt-in and rejects opt-in without an independently reviewed release.

Run `npm run vault:pqc:check` to verify the offline dependency snapshot and run the vault unit and integration suites using test fixtures. Passing these checks does not authorize production activation. The [review report](pqc-security-review.md) lists the scope of this check and remaining release conditions.

This optional server feature protects a copy of the vault key ring during storage or transfer when the recipient private key is kept separate. Existing records, audit signatures and key IDs remain unchanged. File encryption continues to use AES-256-GCM. Transport security, authentication and public sharing are unchanged.

The application needs both secrets at runtime. Anyone who obtains both can open the ring. This feature cannot protect against compromise of the running server, a leak of its complete environment, or disclosure of earlier plaintext key backups. Losing the private key and all recovery copies can permanently lock the vault.

## Rehearse offline with disposable fixtures

1. Use a patched Node 24 runtime with native ML-KEM-768 support. Work outside cloud sync and the repository. Prepare private encrypted parent directories with restricted permissions, including Windows ACLs.
2. Run `npm run vault:pqc -- keygen /private/recovery` on the recovery host. The output directory must be new. Keep `VAULT_MLKEM_PRIVATE_KEY` private. Transfer only `recipient.pem` over an authenticated channel.
3. Authenticate the SHA-256 fingerprint printed at key generation through a separate trusted channel. Supply it as `VAULT_RECIPIENT_SHA256` on both offline hosts. Deriving it from the received PEM would defeat this check.
4. Inject exactly one trusted source, either `VAULT_ENCRYPTION_KEY` or the complete `VAULT_ENCRYPTION_KEYS` JSON. Preserve `VAULT_ENCRYPTION_KEY_ID`. Run `npm run vault:pqc -- seal /trusted/recipient.pem /backup/new-set`. Transfer the resulting `VAULT_SEALED_RING` separately.
5. On the recovery host inject the independently held complete source and active ID. Run `npm run vault:pqc -- verify /private/recovery/VAULT_MLKEM_PRIVATE_KEY /backup/new-set/VAULT_SEALED_RING`. Verification requires exact key equivalence. Keep encrypted offline copies of all versions.
6. To rehearse release review, run `npm run vault:pqc -- propose /private/recovery/VAULT_MLKEM_PRIVATE_KEY /backup/new-set/VAULT_SEALED_RING test /private/proposal`. This repeats source verification and creates an inert proposal. Protect its key identifiers and fingerprints. Never include raw keys or the envelope in a review.

## Release and recovery rules

The initial complete source must come from trusted recovery custody. Future proposals compare every retained key fingerprint against the current pin and increment its generation. The digest covers the exact envelope, recipient fingerprint, active ID, scope and generation. Scope uses the hosting environment (`VERCEL_ENV`) or `NODE_ENV` outside Vercel. The runtime requires a matching `VAULT_GENERATION`, explicit `VAULT_REQUIRE_SEALED=true` and no plaintext variables. A policy change requires separate approval.

The runtime compares the reviewed pin with an external SHA-256 checkpoint on each sealed read, including cache hits. A checkpoint or approval blocks plaintext fallback regardless of scope. The fixed file is `/etc/digitalestate/vault-release.sha256` on Unix or `C:/ProgramData/DigitalEstate/vault-release.sha256` on Windows. Its parent and file must be independently controlled, read-only to the app, and excluded from deployment and backup rollback. A proposed `candidate.sha256` has no authority on its own.

From a trusted checkout the release custodian can run `node scripts/check-vault-release.mjs prior.json protected.sha256 successor.json` to check a successor against the protected prior digest. The check requires a single generation increment, unchanged scope and all retained keys. It never installs an approval. Verify the new digest independently against the reviewed build. The first generation requires separate bootstrap review. Keep all workers paused during any approved transition. Block older builds without this guard at the deployment provider. A host without a protected checkpoint mechanism must remain on hold.

## Backup inventory and restore

1. Pause writers. With the complete ring, run `npm run db:verify-recovery -- --inventory` on the trusted source before copying the database and private blobs. Store the digest and counts separately from the backup.
2. Point an isolated worker at the restored copy. Run `npm run db:verify-recovery -- --expect <trusted-sha256>` with the recorded digest. The scan uses read-only SQLite without migrations, or the configured Supabase backend. Compare only equivalent storage formats and schema versions.
3. The digest covers the selected recovery columns in record order. The scan authenticates referenced encrypted payloads and signed audit entries. Counts refer to encrypted rows and signed events. Empty encrypted datasets and unsigned legacy audit entries block recovery and rotation. Preserve legacy evidence for separate review. Do not delete or retroactively sign events to make checks pass. Independently account for unrelated tables, unreferenced storage objects and offline keys.

Rotation repeats this scan before any changes. Keep writers paused throughout. The write pass is resumable and can partially complete. On interruption retain both old and new keys and all blobs, verify recovery and retry. For rollback, require a newly approved generation retaining every key used for writes, even if reverting the active ID. Never regenerate a missing key or simply restore a stale build or envelope.

## Format

The `de-pq1:` prefix selects a single fixed suite. The base64 payload contains a 1088-byte ML-KEM-768 encapsulation, 12-byte random nonce, 16-byte authentication tag and AES-256-GCM ciphertext of the UTF-8 JSON ring. HKDF-SHA256 derives the wrapping key using the encapsulation as salt and a fixed versioned purpose as info. GCM authenticates that purpose as additional data. The private key uses base64 PKCS#8 DER. The envelope provides no independent proof of sender identity. Protect the integrity of the provisioning channel.

See [NIST FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) and the [Node crypto API](https://nodejs.org/api/crypto.html#cryptoencapsulatekey-callback). This application-specific envelope has no FIPS validation.
