#!/usr/bin/env bash
# Run with bash verify-fixes.sh. Static checks complement the behavioral tests below.

cd -- "$(dirname -- "$0")" || exit 2
if [[ ! -f package.json || ! -d src ]]; then
  echo "Run the verifier from the Digital Estate checkout."
  exit 2
fi

passed=0
failed=0
check() {
  local id="$1" description="$2" output
  shift 2
  if output=$("$@" 2>&1); then
    printf 'PASS  %-5s %s\n' "$id" "$description"
    passed=$((passed + 1))
  else
    printf 'FAIL  %-5s %s\n' "$id" "$description"
    if [[ -n "$output" ]]; then printf '%s\n' "$output"; fi
    failed=$((failed + 1))
  fi
}

has() { local pattern="$1"; shift; grep -rqiE -- "$pattern" "$@"; }
absent() {
  local status=0
  has "$@" || status=$?
  [[ $status -eq 1 ]]
}
files_exist() {
  local file
  for file in "$@"; do [[ -f "$file" ]] || return 1; done
}
run_tests() {
  npm run test -- "$@"
}
run_named_test() (
  local file="$1" name="$2" report
  report=$(mktemp .verify-fixes.XXXXXXXX) || exit 1
  trap 'rm -f -- "$report"' EXIT
  npm --silent run test -- "$file" -t "$name" --reporter=json --outputFile "$report" || {
    cat -- "$report"
    exit 1
  }
  node -e '
    const report = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
    if (!report.success || !(report.numPassedTests > 0)) {
      console.error("No matching regression test passed.");
      process.exitCode = 1;
    }' "$report"
)
single_forwarded_header_reader() {
  local matches
  matches=$(grep -rl 'x-forwarded-for' src) || return 1
  [[ "$matches" == "src/lib/api/client-ip.ts" ]]
}
protected_route_count() {
  local matches count
  matches=$(grep -rlE 'await (enforceRateLimit|enforceIdentityLimit|checkPublicEmergencyCardLimit|confirmTotpEnrollment)\(' src/app/api) || return 1
  count=$(printf '%s\n' "$matches" | wc -l)
  [[ $count -ge 15 ]] || { printf 'Found %s protected route files\n' "$count"; return 1; }
}

migration=supabase/migrations/006_security_hardening.sql
workflow=tests/integration/workflow-engine.test.ts
notifications=tests/integration/notifications.test.ts
findings=tests/integration/review-findings.test.ts

echo "=== Critical and high ==="
check '#1' 'Cron route and Vercel schedule' files_exist vercel.json src/app/api/cron/checkins/route.ts
check '#1' 'Deadlines and cron authorization' run_tests tests/integration/checkin-sweep.test.ts
check '#2' 'Migration revokes client writes' has 'REVOKE.*(INSERT|UPDATE|DELETE)' "$migration"
check '#2' 'Composite estate-owner foreign keys' has 'FOREIGN KEY \(estate_id, owner_id\)' "$migration"
check '#3' 'Unrestricted profile update policy removed' has 'DROP POLICY .*Users update own profile' "$migration"
check '#4' 'Verified invitations and registration response' run_tests tests/integration/verified-invitations.test.ts
check '#5' 'Invitation state and revocation' run_tests tests/integration/invitations.test.ts
check '#6' 'Startup, production crypto rejection and development fallback boundary' run_tests tests/unit/env-validation.test.ts
check '#6' 'Sample environment omits placeholder secrets' absent 'replace-with' .env.example
check '#7' 'MFA enrollment, replay and disable guards' run_tests tests/integration/auth-hardening.test.ts
check '#8' 'Demo release bypass flag removed' absent 'forceExpireWaitingPeriodForDemo' src
check '#9' 'Migration verification script exists' files_exist supabase/verify_hardening.sql
check '#9' 'Migration order is documented' run_tests tests/unit/migrations.test.ts

echo
echo "=== Medium ==="
check '#10' 'Sparse asset updates' run_tests tests/integration/asset-patch.test.ts
check '#11' 'SQL cancellation RPC' has 'CREATE FUNCTION public\.cancel_access_request' "$migration"
check '#11' 'SQL release applies letter conditions' has 'release_condition=.*upon_emergency_grant' "$migration"
check '#11' 'SQLite release conditions, quorum and cancellation' run_tests "$workflow"
check '#12' 'Persistent rate limiter and trusted proxy parsing' run_tests tests/integration/rate-limits.test.ts
check '#12' 'Client IP header parsing has one implementation' single_forwarded_header_reader
check '#13' 'SMTP, notification types, redaction and retry' run_tests "$notifications"
check '#14' 'Audited private operations fail closed' run_tests tests/integration/audit-fail-closed.test.ts
check '#15' 'Production script policy with nonce and no unsafe directives' run_tests tests/unit/csp.test.ts
check '#15' 'HSTS header configured' has 'Strict-Transport-Security' next.config.ts
check '#16' 'Key ring decryption after rotation' run_tests tests/unit/key-rotation.test.ts
check '#16' 'Password hashing avoids blocking scrypt' absent 'scryptSync' src
check '#17' 'Private asset reads are restricted' has 'REVOKE SELECT ON public\.assets FROM authenticated' "$migration"
check '#17' 'Security helpers pin their search paths' has "ALTER FUNCTION.*SET search_path = ''" "$migration"
check '#18' 'Bounded uploads, archive and PDF validation' run_tests tests/unit/upload-hardening.test.ts
check '#19' 'Typed errors and private error details' run_tests tests/unit/api-errors.test.ts
check '#19' 'Message-based status mapper removed' absent 'mapServiceErrorToStatus' src
check '#19' 'Route handlers avoid raw error messages' absent 'err instanceof Error \? err\.message' src/app/api

echo
echo "=== Lower priority ==="
check '#20' 'Grant revocation uses grant ID' has 'getAccessGrantById\(grantId\)' src/lib/services/verification.ts
check '#21' 'Public origins avoid a hardcoded Vercel host' absent 'digital-estate-nu\.vercel\.app' src/lib/config.ts
check '#22' 'Check-in configuration uses its dedicated update' has 'saveCheckinConfiguration' src/lib/services/checkins.ts
check '#23' 'Primary-estate read has no create call' absent 'createEstate' src/lib/services/access-control.ts
check '#24' 'Overview lists released letter metadata' has 'beneficiary_message_summary' src/app/api/beneficiary/estates/route.ts
check '#25' 'Hosted registration has a provisioning transaction' has 'provision_registration' "$migration"
check '#26' 'Local email tokens have expiry' has 'email_verification_expires_at' src/lib/db
check '#27' 'Safe return navigation' run_tests tests/unit/login-destination.test.ts
check '#28' 'Audit cursors and phone validation' run_tests tests/unit/audit-pagination.test.ts
check '#29' 'Legacy letter credential warning' has 'hasDisallowedCredentialWarning' src/lib/services/legacy.ts
check '#30' 'Revoked card links share the missing-card response' absent 'active: false' src/lib/services/emergency-card.ts
check '#31' 'Malformed stored password hashes are rejected' run_tests tests/unit/security-and-crypto.test.ts

echo
echo "=== Additional review findings ==="
check 'N1' 'Permission revocation is scoped to the owning estate' has 'WHERE id = \? AND estate_id = \? AND revoked_at IS NULL' src/lib/db/repository-local.ts
check 'N1' 'Supabase permission revocation is estate-scoped' has '\.eq\("id", id\)\.eq\("estate_id", estateId\)\.is\("revoked_at", null\)' src/lib/db/repository-supabase.ts
check 'N2' 'Estate-linked report authorization' run_named_test "$findings" 'requires ownership'
check 'N3' 'Evidence downloads use the encoded filename helper' has 'downloadDisposition\(evidence\.original_filename\)' 'src/app/api/evidence/[evidenceId]/route.ts'
check 'N4' 'Request API returns vote and evidence summaries' run_named_test "$findings" 'returns vote and evidence summaries'
check 'N5' 'Emergency card indexing is blocked by the response policy' has 'X-Robots-Tag.*noindex' src/proxy.ts
check 'N6' 'Legacy message and attachment reads are audited' has 'legacy_message\.(read|download|decrypt)' src/lib/services/legacy.ts
check 'N6' 'Legacy attachments use shared storage reservation' has 'storeReservedUpload\(estate\.id,' src/lib/services/legacy.ts
check 'N7' 'Invitation responses check pending state in the write' has "WHERE id=\? AND status='pending'" src/lib/db/repository-local.ts
check 'N8' 'Rate limiting covers at least 15 routes, including service-level MFA' protected_route_count
check 'N9' 'Notification links are validated before delivery or storage' run_named_test "$notifications" 'rejects unsafe notification destinations'
check 'N9' 'Unsafe stored notification links stay out of the API' run_named_test "$findings" 'omits unsafe links'

echo
printf 'Result: %s passed, %s failed\n' "$passed" "$failed"
[[ $failed -eq 0 ]]
