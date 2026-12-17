# Phase 8 owner dashboard

Phase 7 retains the shared headerless account layout described in [Phases 6 and 7](./flagship-phase-6-7.md).

The owner overview at `/dashboard` uses the full space beside the collapsible navigation. The safety check-in comes first, with its UTC deadline, countdown and action together. People and recent documents follow in the same order on small screens. Glass is reserved for navigation and controls so the ledger stays legible.

The overview shows up to three invited or accepted beneficiaries and four recently updated records. Each assignment counts once per person and record. Revoked permissions are excluded. Assignment alone does not grant access. The review link opens a record from the owner's overview. Without an assigned record, the prompt leads to legacy messages.

## Letters and people

Legacy Messages requires a recipient choice. The composer holds unsaved text and a file in memory while switching between letters on the page. Leaving or refreshing the page discards unsaved content. Save an encrypted draft to keep it. Letter bodies load only when the owner chooses Open letter. Sealing requires confirmation and does not send a message.

Beneficiaries groups assignments by person. New assignments default to view only. Selecting an existing assignment loads its permission level. The summary counts distinct assets assigned to invited or accepted beneficiaries and excludes revoked permissions.

Trusted Verifiers compares accepted reviewers with the required approvals from the estate settings. Pending invitations do not count. The review team and the number of approvals on a particular request are separate.

## Safety and access

The full-width owner pages use the Black Seal heading, theme-aware glass controls and a reading column for context. Family details come from the current estate. The safety pages use names, relationships and assigned records without adding stock photographs.

- Trust Graph pairs a visual map with a keyboard-accessible picker and a list of connections. The simulator shows how one beneficiary’s assigned records would move through verification.
- Safety Check-ins keeps the saved deadline separate from the schedule being edited. Confirming safety preserves those edits.
- Access Requests separates open reviews, approved requests, active grants and closed cases. Release remains subject to server validation. Active grants show an expiry and a per-record revoke action.
- Emergency Card lists the sharing choices from the saved card. The replacement dialog explains what happens to printed copies. Keep QR codes and token URLs out of snapshots.

## Account pages

Notifications uses the account-wide unread count. The Unread view keeps pagination available when older messages are still unread. Activity searches the events already loaded and exports only matching rows. Exact timestamps use UTC to match date groups. Settings keeps profile edits while refreshing verification or session details.

The account browser tests use a local demo profile. Paginated notifications, verification changes and failed profile saves use simulated responses.

## Other roles

The beneficiary can move through an access request with the keyboard. Changing estates clears the previous explanation and attached evidence. The first accepted estate with assigned assets is selected. A separate message distinguishes a failed evidence upload from a failed submission.

Verifier, invitation and task screens present the action alongside an explanation of its scope. The administrator console uses a full-width header and retains the read-only demo state. Pending invitation actions block duplicate responses. The recovery headings use the active language.

## Verification

Run `npm run test:e2e -- design-verification.spec.ts dashboard-motion.spec.ts people-letters.spec.ts safety-workspace.spec.ts account-workspace.spec.ts role-workspace.spec.ts` for workflow, accessibility and visual checks. Dashboard snapshots cover active, missed, grace, verification, waiting and released states at 360, 768 and 1280 pixels in both themes. Dates and other dynamic values are masked during comparison.

Letter and people comparisons cover 360, 768 and 1280 pixels in both themes. Browser tests use fictional records. Invitation creation is simulated to avoid sending email. Safety tests use the local demo estate for confirmation and card visibility, with a simulated owner response for waiting and active requests.
