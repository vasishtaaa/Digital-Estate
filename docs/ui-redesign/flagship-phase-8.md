# Phase 8 owner dashboard

Phase 7 retains the shared headerless account layout described in [Phases 6 and 7](./flagship-phase-6-7.md).

The owner overview at `/dashboard` uses the full space beside the collapsible navigation. The safety check-in comes first, with its UTC deadline, countdown and action together. People and recent documents follow in the same order on small screens. Glass is reserved for navigation and controls so the ledger stays legible.

The overview shows up to three invited or accepted beneficiaries and four recently updated records. Each assignment counts once per person and record. Revoked permissions are excluded. Assignment alone does not grant access. The review link opens a record from the owner's overview. Without an assigned record, the prompt leads to legacy messages.

## Verification

Run `npm run test:e2e -- design-verification.spec.ts dashboard-motion.spec.ts` for workflow, accessibility and visual checks. Dashboard snapshots cover active, missed, grace, verification, waiting and released states at 360, 768 and 1280 pixels in both themes. Dates and other dynamic values are masked during comparison.
