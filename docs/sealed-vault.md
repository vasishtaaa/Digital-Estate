# Sealed vault keys

**Security hold.** No release is approved in [vault-policy.ts](../src/lib/security/vault-policy.ts). This build also refuses sealed operation in production even with a pin. Keep production unchanged. Leave the sealed variables, generation and flag absent on existing plaintext installations. Even empty entries count as present. The server rejects sealed inputs without explicit opt-in and rejects opt-in without an independently reviewed release.

Run `npm run vault:pqc:check` to verify the offline dependency snapshot and run the vault unit and integration suites using test fixtures. Passing these checks does not authorize production activation. The [review report](pqc-security-review.md) lists the scope of this check and remaining release conditions.

### Preparing a release for review

1. From a clean checkout of the candidate commit, run `npm run --silent vault:pqc:manifest > vault-review.json` with Bash or PowerShell 7.4+. Compare its SHA-256 with the Verify job summary for the same commit. The manifest records the commit, path, Git mode and SHA-256 of every committed blob, including binary assets. It excludes local changes, installed dependencies, runtime configuration and build outputs. Independently review the generator and verify the commit identity. A pull request job can run against a temporary merge commit.
2. Rebuild with the locked dependencies in a clean environment. Retain the dependency signature results, current advisory and runtime patch assessment, Node and OpenSSL versions, test results and build identity with the manifest. The focused suite includes interrupted rotation and recovery using disposable data.
3. Verify checkpoint custody and rollback controls separately. [Vercel Functions](https://vercel.com/docs/functions/runtimes) provide a read-only filesystem and instance-local scratch space. Neither a bundled file nor temporary storage meets the independent checkpoint requirement. [Instant Rollback](https://vercel.com/docs/instant-rollback) can restore old configuration. Require a reviewed hosting design that keeps the checkpoint outside the deployment and prevents a superseded build from regaining key access.
4. Rehearse recovery on a separately authorized isolated Supabase restore. Record the inventory comparison, storage and signed history checks, interruption and retry results, and recovery of historical keys. Keep sensitive material outside CI. Obtain a signed independent assessment of the exact candidate and evidence before a separate activation decision.

The manifest digest identifies source only. Never install it as the vault release checkpoint.

### Rehearsing the Linux checkpoint requirement

The checkpoint answers one question. Which vault release may run now? If a restore brings back both the app and its approval record, the restored app can see an outdated approval. Keep the decision outside the systems being restored. The custodian is the person or service allowed to change that decision. The application and normal deployment automation must lack that permission.

The [custodian tool](../scripts/vault-custodian.mjs) accepts **test scope only**. It keeps a private SQLite history of release proposals, checkpoint digests and immutable image IDs, and publishes just the current digest to a separate directory. Treat the history as sensitive. Do not place it in the repository, the app's database, the app's backup set or an application image. The tool does not store any vault keys. It does not sign or independently approve a proposal.

Run `bash scripts/rehearse-vault-host.sh` from the repository root on a disposable Docker runner. The Verify workflow runs it in the evaluation job. A separate container publishes synthetic checkpoints to a temporary volume. The application container runs as an unprivileged user with no network, a read-only root filesystem and a read-only mount of the checkpoint directory. The rehearsal checks missing and malformed files, accepts two successive matching digests and rejects the previous digest after advancement.

The rehearsal also builds two probe images. Before starting an image, the launcher checks its exact digest and the public checkpoint against the latest private history entry. Restoring an old public volume blocks both images until the current checkpoint is republished. The fixtures share one Docker daemon, so this exercises the protocol without demonstrating independent administrative control.

For an isolated test environment, run the following commands from the custodian's trusted checkout. Create a private state directory and an empty `public` subdirectory on separate custody and publication storage. Only the public directory is exposed to the app. The digest and immutable image ID must come from the independently approved release record. Serialize deployments and advances, with workers stopped until admission succeeds.

| Operation | Command after `node scripts/vault-custodian.mjs` |
| --- | --- |
| Establish generation 1 once | `bootstrap <state> <checkpoint> sha256:<image-id> <proposal.json>` |
| Advance by exactly one generation with all prior key IDs retained | `advance <state> <checkpoint> sha256:<image-id> <proposal.json>` |
| Check the latest release before launching the exact image | `check <state> <checkpoint> sha256:<image-id>` |
| Recover the public file from the latest private entry | `republish <state> <checkpoint> sha256:<image-id>` |

On interruption, keep workers paused. Check the ledger against the independent release record. Preserve and investigate any leftover `.pending` file before clearing it. Republish only the confirmed current entry and repeat admission. Never reinitialize missing history to recover an existing installation.

**Still required for production.** Restrict the launcher, image selection and key delivery outside the candidate application. Deny direct launches and stop obsolete workers. Keep a separate record of the highest approved generation to detect restoration of the custodian's own database. A privileged administrator able to roll back both volumes or bypass the launcher can defeat this rehearsal. Neither the test CLI nor CI enforces Vercel traffic policies.

On an isolated candidate Linux host, run `npm run vault:pqc:host -- <independently-verified-checkpoint-sha256>` under the actual application identity with Node 24.20 or later. Use the custodian's expected digest. Reading the expected value from the same mount would invalidate the comparison. The command reads the fixed checkpoint before and after a disposable ML-KEM-768 round trip. It never needs the application's keys. Do not mount a rehearsal checkpoint on a running plaintext deployment, since the application would refuse to read its existing keys.

This tests local file permissions, digest agreement and runtime support. It cannot establish independent custody or stop a provider restoring an older mount. Before activation, the host operator must demonstrate that restoring a prior build leaves the advanced checkpoint intact and that deployments predating the guard cannot receive traffic or keys. The current Vercel deployment remains on hold.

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
