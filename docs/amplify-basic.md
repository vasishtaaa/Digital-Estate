# Digital Estate on Amplify Basic

This is a hosting-only migration. The plan is an AWS account setting. The repository cannot enforce the account plan. Live vaults use AES-256-GCM with `VAULT_ENCRYPTION_KEY` / `VAULT_ENCRYPTION_KEYS`.

## Before deploying

1. Verify [Amplify usage and pricing](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html) shows Basic at $0 and sufficient remaining allowances. Stop if unavailable. Use the latest Amplify (amplifygen3), the included hostname and managed protections. Skip paid services, custom DNS, backend creation, log export and upgrades. Use manual releases to conserve shared compute.
2. Confirm Supabase is Free and check storage, egress and email provider limits.
3. Use a reviewed clean checkout. Run `npm ci` and the pinned build from `amplify.jsonc` with Node 24. Verify `.amplify/deployment-manifest.json` includes Node 24 compute. Exclude local secrets and test archives from any upload. Never deploy the working directory with unreviewed edits.
4. Set `NEXT_PUBLIC_APP_URL` to the exact assigned HTTPS origin. Configure `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` at build and runtime. Keep existing bucket overrides. Use [Amplify secrets](https://docs.aws.amazon.com/amplify/latest/userguide/environment-secrets.html) for `SUPABASE_SERVICE_ROLE_KEY`, `AUTH_SESSION_SECRET`, `CRON_SECRET` and the existing `VAULT_ENCRYPTION_KEY` or `VAULT_ENCRYPTION_KEYS` with its matching `VAULT_ENCRYPTION_KEY_ID`. Preserve the complete production key history. Stop if originals are unavailable. Never generate replacement vault keys during migration. Leave `VERCEL_*` and demo flags unset.

## Cutover and rollback

- Keep Vercel serving until HTTPS, headers, authentication redirects, private routes, signed file access, test-vault decryption and recovery pass. Verify an unauthorized cron request fails. Never trigger a production release as a test.
- Allow the exact new callback URLs in Supabase Auth. Change the site URL and public links only after verification. Keep exactly one hourly scheduler. If using Supabase Cron, retarget the existing Vault `checkin_url` to the new origin plus `/api/cron/checkins`. If using Vercel Cron, disable that schedule before enabling Supabase Cron per README. Verify the next scheduled job and application result.
- Verify production monitoring points at the new origin. Monitor Basic usage and cron failures. If compute or delivery pauses, restore the previous origin, callbacks and single scheduler target on Vercel. Verify login and the next check-in. Keep the database and keys unchanged.

## Manual teardown: retired PQC pilot & preview flag

PQC envelope wrapping was removed from this repository; live infrastructure was **not** modified automatically. Complete these steps manually if you no longer need the test resources:

1. **AWS Amplify Mumbai preview (`preview-ka6t--digital-estate.amplify.app`):**
   - Open the [Amplify Console (`ap-south-1`)](https://ap-south-1.console.aws.amazon.com/amplify/apps) → `digital-estate` → preview environment variables.
   - Delete `PQC_PREVIEW_CHECK` (and verify no `VAULT_REQUIRE_SEALED`, `VAULT_SEALED_RING`, `VAULT_MLKEM_PRIVATE_KEY`, `VAULT_GENERATION`, or `VAULT_RECIPIENT_SHA256` variables are present).
   - Redeploy the preview branch if you want the live preview to reflect the removal.
2. **Azure pilot (`de-vault-probe`, Indonesia Central):**
   - In the Azure portal, locate the dedicated resource group created for the PQC pilot (containing Container App `de-vault-probe`, its managed identity, and the dedicated Standard Key Vault — verify it holds **only** disposable test secrets before deleting).
   - Delete the Container App, managed identity, and pilot resource group. Note that the Key Vault was deployed with 7-day soft delete and purge protection, so it will remain in soft-deleted state for 7 days after deletion before permanent purge.
   - Remove the two isolated Vercel preview probe deployments if still listed (`dpl_2mWRQHT6hzwAtQ5w1esDWAKXQN8K` and `dpl_7fr4k5Tmg3bjsydKHAsgs4gPs7Gv`).
   - Do **not** touch the live Vercel production deployment or Supabase database/keys.
