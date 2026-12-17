# Sealed vault keys

This optional server feature protects a copy of the vault key ring during storage or transfer when the recipient private key is kept separate. Existing records, audit signatures and key IDs remain unchanged. File encryption continues to use AES-256-GCM. Transport security, authentication and public sharing are unchanged.

The application needs both secrets at runtime. Anyone who obtains both can open the ring. This feature cannot protect against compromise of the running server, a leak of its complete environment, or disclosure of earlier plaintext key backups. Losing the private key and all recovery copies can permanently lock the vault.

## Rehearse offline

1. Use a patched Node 24 runtime with native ML-KEM-768 support. Work outside cloud sync and the repository. Prepare private encrypted parent directories with restricted permissions, including Windows ACLs.
2. Run `npm run vault:pqc -- keygen /private/recovery` on the recovery host. The output directory must be new. Keep `VAULT_MLKEM_PRIVATE_KEY` private. Transfer only `recipient.pem` over an authenticated channel.
3. On the sealing host, supply either `VAULT_ENCRYPTION_KEY` or the full `VAULT_ENCRYPTION_KEYS` JSON via a secret manager. Preserve `VAULT_ENCRYPTION_KEY_ID`. Run `npm run vault:pqc -- seal /trusted/recipient.pem /backup/new-set`. Transfer the resulting `VAULT_SEALED_RING` separately.
4. On a trusted recovery host, run `npm run vault:pqc -- verify /private/recovery/VAULT_MLKEM_PRIVATE_KEY /backup/new-set/VAULT_SEALED_RING`. Keep the active ID unchanged. With a plaintext source injected, this checks every recovered key against the original. Otherwise it checks authentication, structure and the active ID only. Verify equivalence before switching. Keep offline recovery copies.
5. In staging, inject both files’ contents as server-only variables named after the files. Set `VAULT_REQUIRE_SEALED=true`, preserve the active ID, and remove both plaintext variables completely. Restart all readers and writers. Test old files, messages, MFA, audit signatures and new uploads after a restart. Check hosting secret size limits and obtain an independent review before production.

For rollback, unset `VAULT_REQUIRE_SEALED` and restore the original complete ring and active ID, remove both sealed variables and restart. This works only while the original ring contains every key used for writes. For future rotation, provision a new envelope from the complete updated ring including historical keys before switching writers. Keep recovery material for all versions. Never regenerate master keys to resolve an authentication failure.

## Format

The `de-pq1:` prefix selects a single fixed suite. The base64 payload contains a 1088-byte ML-KEM-768 encapsulation, 12-byte random nonce, 16-byte authentication tag and AES-256-GCM ciphertext of the UTF-8 JSON ring. HKDF-SHA256 derives the wrapping key using the encapsulation as salt and a fixed versioned purpose as info. GCM authenticates that purpose as additional data. The private key uses base64 PKCS#8 DER. The envelope provides no independent proof of sender identity. Protect the integrity of the provisioning channel.

See [NIST FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) and the [Node crypto API](https://nodejs.org/api/crypto.html#cryptoencapsulatekey-callback). This application-specific envelope has no FIPS validation.
