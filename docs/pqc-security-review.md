# Vault key wrapping security review

**18 December 2026 · a8c84fb · Hold production activation**

## Phase 4 decision — production remains blocked

The reviewed files are local changes based on the commit above. No production release, external checkpoint, branch, hosted deployment or human sign-off was created. The runtime now refuses production sealed mode even if an approval is supplied. A null approval remains in source. These changes have no effect on the previously deployed build.

### Offline dependency verification

- Recovered 509 missing SHA-512 integrity pins and registry URLs from locally cached registry metadata. No versions changed. The six bundled descendants are covered by the signed Tailwind WASM parent. The offline verifier checks their expected names and versions.
- Ran `npm run vault:verify-dependencies` against the included signature snapshot and two public registry keys from local Corepack. All 703 separately distributed entries verified across 655 distinct name/version pairs. Of these entries, 241 use the retired historical key. This confirms signature mathematics against local trust material. Current key revocation status and signing times remain unverified. Protect the verifier, public keys and snapshot under independent review. Refresh the snapshot from authenticated metadata when the lockfile changes.
- A clean Windows installation in a separate directory used `npm ci --offline --no-audit --ignore-scripts --no-fund`. It installed 604 packages with no npm tree problems. All 24 focused tests passed there. Other platforms and lifecycle scripts were outside this run.
- A local search located 149 cached npm advisory records, including 84 direct records. Only 33 lockfile entries matched package names, six of them runtime entries. No direct runtime range match was found in this subset. An older cached record for GHSA-mh99-v99m-4gvg includes development dependency brace-expansion 1.1.22 under a broad range. A newer record for that advisory limits the 1.x range to versions below 1.1.17. Both cached lists predate 1.1.22. Eight indirect development matches also need reconciliation against a complete dated snapshot. No online dependency query was made. A complete offline advisory database and Node/OpenSSL patch clearance are outstanding.

### Recovery, custody and hosting

The local Supabase test uses the actual client with network requests intercepted in memory. It verified 101 synthetic MFA rows plus an encrypted blob, paging beyond row 100, missing data rejection, restoration and GET-only traffic. It does not test hosted policies, backups, credentials or live storage. No paid branch was created.

The checkpoint reader now rejects malformed files, links, writable files and writable immediate parent directories, and checks Unix ownership and permissions. These checks cannot establish Windows ACLs or guarantee independent control of a hosting provider. File protections were tested with simulated filesystem responses. A real independently managed checkpoint, enforced promotion restrictions and evidence that old builds cannot regain traffic are still required. The current production workflow checks pages after deployment. It cannot prevent a rollback. Provider rollback can bypass rebuild checks as described in [Vercel's rollback documentation](https://vercel.com/docs/instant-rollback).

### Independent review handoff

No separate human assessment was found in the local project history, documents, downloads or user caches. Have a qualified independent reviewer identify the exact snapshot by its SHA-256 manifest, describe scope and exclusions, assess the envelope and key lifecycle, verify the trust boundary and recovery evidence, and record residual findings and disposition. Require a signed, dated assessment. No authorization is implied by the review packet.

The main workspace passed all 168 tests across 37 files, TypeScript and ESLint. An authenticated offline advisory snapshot, human assessment, verified hosting controls and a separately authorized hosted rehearsal remain release conditions. Local tests alone cannot close them.

## Phase 3 decision — keep the hold

This assessment covers local changes on top of the baseline commit. A second AI reviewer independently inspected the code and rechecked the main fixes. This is an internal engineering review. Independent human cryptographic assurance and live deployment verification are still outstanding.

| Finding | Local result |
| --- | --- |
| Scope change could permit a plaintext downgrade | Any approval or installed checkpoint now blocks plaintext fallback across scopes. |
| Reverting the build could restore its old approval | The application checks an external checkpoint before using sealed keys, even after a cached read. The offline successor check rejects stale, skipped, cross-scope and key-reassigning proposals. |
| An empty restore or stripped signatures could pass | Verification now rejects empty encrypted datasets and unsigned events. The CLI captures a source inventory and requires an independent comparison for restore verification. |
| Key IDs could change during UTF-8 storage | Validation rejects non-round-tripping IDs, embedded NULs and duplicate retained IDs. |

### Offline dependency evidence

Node 24.20.0, OpenSSL 3.5.7. Both full and production-only offline npm dependency trees passed. All 610 installed package versions matched the lockfile. Of 709 lock entries, 194 carried SHA-512 integrity pins. Of 283 non-development entries, 156 lacked integrity pins. No dependency versions or lock entries were changed.

The local npm cache supplied 607 matching archives, including the parent archive containing the three remaining bundled components. A file comparison covered 38,240 archive entries. Three declaration files in lucide-react 1.83.0 were missing or incomplete. The cached tarball integrity matched cached registry metadata, and the partial file matched the exact prefix. The missing bytes were restored locally and all three files matched afterward. These repairs are local to ignored node_modules. The cache is not an independent trust anchor. Extra installed files and build artifacts were outside this comparison.

No dependency inventory was submitted to an online advisory service. There was no current offline advisory database available. Current vulnerability clearance, an independently verified rebuild with complete integrity pins and runtime patch verification remain open.

### Isolated rehearsal

The [workflow test](../tests/integration/workflow-engine.test.ts) exercised disposable SQLite and blob copies with simulated approvals. It captured an inventory, restored a separate database and storage tree, detected blob damage and a wrong inventory digest, and confirmed signed history. A forced failure after file rotation left a readable mixed-key state. The retry completed. Returning to the original active ID under a newer generation succeeded, followed by zero changes on repeat. An unsigned event failed verification. The original fixture still matched its inventory. A separate disposable MFA database exercised the built recovery CLI with correct, wrong and missing arguments.

All 163 tests across 34 files passed. TypeScript, lint and whitespace checks passed. The [operator guide](sealed-vault.md) covers checkpoint custody and recovery commands.

### Release conditions

No release pin, external checkpoint or production settings were installed. A protected checkpoint outside the build, independent advancement controls, and provider enforcement against builds predating the guard are required before approval. The existing production workflow performs post-deployment smoke checks only. The fixed-path file design requires a host supporting a protected mount or an independently reviewed equivalent. Vercel support and live rollback restrictions were not established. No hosted Supabase restore was attempted. Keep the release on hold.

## Phase 2 local follow-up

The findings below describe the reviewed baseline. Local changes add an explicit opt-in and empty release policy, pin scope, recipient, generation, active ID and envelope, check historical key continuity, reject duplicate decoded IDs, and require a read-only recovery pass before rotation. See the [updated recovery guide](sealed-vault.md). No production activation is authorized.

All 161 tests across 34 files passed locally, including offline CLI recovery, wrong-key file recovery, replay refusal, failed preflight without database changes, signed audit history and repeated rotation. The trust boundary includes the reviewed build and trusted initial source. Independent review, deployment rollback controls and a staging backup restore remain outstanding.

## Original review

This local review covers the key envelope, server configuration, provisioning CLI, rotation and recovery dependencies. The production deployment metadata showed commit `a8c84fb` as ready. That identifies the deployed code only. The effective key mode was not independently verified. No production secrets, records or settings were accessed or changed.

**Keep the existing vault configuration unchanged.** Do not pre-stage either sealed variable in production. Leave `VAULT_REQUIRE_SEALED` unset on an existing plaintext deployment. Setting it to `false` causes a configuration error. Before any switch, have an authorized operator attest the current mode using variable presence alone, without exporting values. If already sealed, preserve the existing keys and investigate before attempting rollback.

## Release blockers

### High — A different key can silently reuse an existing ID

[Rotation](../src/scripts/rotate-keys.ts#L68) skips record-bound message bodies and blobs whose key ID already matches the active ID. [Ring validation](../src/lib/security/vault-envelope.ts#L10) checks the current ring in isolation. An operator can accidentally supply a different key with the same name.

Reproduced with a disposable one-file database mock and real encryption. Replacing the ring under the same ID returned zero changes from rotation. The file then failed authentication. Restoring the original envelope recovered it. Metadata or MFA reads can fail earlier in a populated database. Permanent loss depends on losing recovery copies.

Require an independent comparison of every retained ID and its key material before any write. Reject reassignment. Inventory all row types, MFA and [audit history](../src/lib/services/audit.ts#L34), including backup dependencies. Require a read-only recovery pass with the proposed ring. Test a wrong same-ID key, an omitted historical key and interrupted rotation. Each invalid preflight must stop before writing anything. Rotation itself updates individual records and does not migrate audit signatures.

### High under provisioning compromise — No independent approval or freshness check

[Envelope authentication](../src/lib/security/vault-envelope.ts#L32) binds a fixed suite and purpose. The runtime does not verify who authorized a ring, its deployment scope, the intended active ID or a trusted generation. Someone with the recipient public key and permission to replace the envelope can supply a different ring. A previous valid envelope can also be restored. This can make records unavailable or direct new writes to a known key. Replacement alone does not reveal old ciphertext. A shared provisioning channel compromise can also substitute the recipient public key before sealing.

The disposable test accepted a separately sealed replacement and then the earlier envelope. [CLI verification](../scripts/seal-vault.mjs#L50) caught a mismatch when supplied the independent source. Without that source it returned success with a warning. Never use that exit code alone for release approval.

Verify the recipient fingerprint through an independent channel. Require an independently approved immutable manifest or equivalent signed authorization binding the envelope digest, recipient, environment, active ID and generation. Keep the approved generation outside the envelope writer's control. Test stale, wrong-environment and unapproved material plus a separately authorized recovery procedure. See [NIST SP 800-227 on KEM use and authentication](https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-227.pdf).

### Medium — Sealed credentials implicitly enable the feature

[Configuration selection](../src/lib/security/env-validation.ts#L23) accepted both sealed variables with no plaintext variables and no explicit flag in a local production-mode fixture. The flag enforces sealed-only operation when true. Its absence does not disable sealed mode. Mixed or partial settings fail startup, creating an availability risk during staged changes.

Require explicit approval to enter sealed mode and reject sealed inputs without it. Protect production configuration changes separately. Test absent, partial, mixed, invalid, approved and downgrade cases at startup. Preserve existing plaintext-only behavior until approval.

### Medium — Duplicate key identifiers silently overwrite values

[Parsing](../src/lib/security/vault-envelope.ts#L10) uses JSON.parse before inspecting entries. A disposable duplicate-ID fixture retained only the last key. The CLI can normalize away the discarded entry before comparison. Reject duplicate decoded names before constructing the map, including equivalent escaped names. Bound ring size, count and identifier length. Require cryptographically random keys from a trusted source. Character diversity alone cannot establish randomness.

## Additional controls

- The [runtime cache](../src/lib/security/env-validation.ts#L21) retains the private key string and decrypted JSON. Full process or environment disclosure defeats this layer. Separate recovery custody, restrict dumps and logs, minimize secret lifetime and evaluate isolated unwrapping. Clearing selected buffers cannot erase JavaScript string copies.
- The [CLI](../scripts/seal-vault.mjs#L9) requests exclusive creation and restricted modes. Validate actual Windows ACLs and use encrypted storage outside synced folders. Add ignore and secret-scanning rules for the bare output filenames. Review old blob retention and backup access before retiring any key.
- This wraps a key ring. Record encryption remains AES-GCM. No change to login, TLS or public sharing was assessed. The custom envelope has no independent cryptographic validation. Verify deployed runtime support and cross-runtime recovery against the [Node 24 crypto API](https://nodejs.org/docs/latest-v24.x/api/crypto.html#cryptoencapsulatekey-callback).

## Evidence and remaining work

- Node 24.20.0 with OpenSSL 3.5.7. Local coverage run passed all 155 tests across 32 files. Type checking and lint passed. [Five additional regression tests](../tests/unit/vault-envelope.test.ts) cover downgrade refusal, malformed rings, malformed envelopes, parameter mismatch and historical MFA/audit dependencies.
- Separate temporary diagnostics used disposable keys and mocked storage. Six in-memory CLI cases covered key generation, sealing, matching and mismatched recovery, recovery without comparison and repository output refusal. Captured messages did not contain the fixture key, private key or envelope. Filesystem ACLs were not exercised.
- The online npm advisory check was blocked by the local-only review boundary. No current dependency clearance is claimed. No live infrastructure tests, production recovery drills, independent implementation vectors or provider certification checks were performed.

Keep the hold until the blockers have regression tests and fixes, independent review is complete, dependencies and runtime are checked, and an isolated staging restore and rollback drill proves historical reads, audit continuity and new writes across all workers. Require separate production authorization afterward.
