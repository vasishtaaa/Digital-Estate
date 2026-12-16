# DigitalEstate UI redesign audit

The baseline is commit `2b0cbdc` plus the working copy’s existing changes to sign-in, admin, and two Playwright specs. The current branch is `ui-redesign`.

## Route inventory

| Area | Pages |
| --- | --- |
| Public | `/`, `/about`, `/how-it-works`, `/security`, `/demo`, `/demo-estate`, `/emergency-card/[token]` |
| Authentication | `/login`, `/register`, `/forgot-password`, `/reset-password` |
| Owner overview and vault | `/dashboard`, `/dashboard/vault`, `/dashboard/vault/new`, `/dashboard/vault/[assetId]`, `/dashboard/legacy-messages` |
| Owner people and safety | `/dashboard/beneficiaries`, `/dashboard/verifiers`, `/dashboard/trust-graph`, `/dashboard/checkins`, `/dashboard/requests`, `/dashboard/emergency-card` |
| Owner account | `/dashboard/notifications`, `/dashboard/activity`, `/dashboard/settings` |
| Other contexts | `/beneficiary`, `/verifier`, `/invitations/accept`, `/admin` |
| Route states | Root not-found, root error, global error, portal loading |

Admin already has its own shell in the working copy. The scoped Supabase `/demo-estate` workspace is separate from the SQLite-backed local `/demo` workflow. Request detail is embedded in the owner and verifier pages.

## Shared UI inventory

- The root layout mounts the theme, toast, and page-motion providers. The portal adds a dashboard shell and shared loading component. The public header and footer, brand logo, policy specimen, demo controls, and trust graph canvas are independent components.
- The shared UI exports Button, Card, Badge, Input, Textarea, Select, FieldLabel, Skeleton, and EmptyState. Select is native. The installed Radix packages have no imports in application source.
- Global CSS defines the portal palette. The landing, sign-in, admin, and toast styles define their own palettes. The graph includes Tailwind palette utilities and inline React Flow styles. Inter and Newsreader have fallback stacks, with no font loader in the baseline.
- The root HTML is rendered with `class="dark"`. The theme provider reads and writes the `de-theme` localStorage key, then changes the class after hydration. Light users can see the dark palette before hydration. The splash and route progress share a component and CSS rules.
- The baseline E2E suite checks accessible names, prompt and status copy, a small set of CSS selectors and transitions, route destinations, and CSP hydration on landing and login. The design brief also reserves the `Toggle navigation menu`, `My estate`, and `Quick access` contracts.

## Source inventories

- [UI source files](ui-files.txt)
- [Hard-coded palette values and utilities](colors.txt)
- [Inline style attributes and configuration](inline-styles.txt)
- [Browser storage](browser-storage.txt)
- [Playwright selectors and assertions](playwright-contracts.txt)

The inventory includes CSS color literals, Tailwind palette classes, and SVG presentation values. Inline styles are recorded at their application call sites. React Flow and motion libraries also produce styles at runtime.

## Browser baseline

Captured 296 full-page screenshots across 37 views and states, in light and dark at 360, 768, 1280, and 1920 px. The capture checked document width and found no horizontal overflow across the matrix. The snapshot index and PNGs accompany the audit in the workspace artifacts.

The snapshot matrix uses Chrome, a 900 px viewport height, reduced motion, and isolated demo fixtures. The baseline includes a not-found response. The live `/demo-estate` workspace requires a scoped Supabase demo account. The local configuration exercises its 404 fallback. The runtime error boundaries are inventoried in source. They have no ordinary route for direct screenshot capture.

Phase 1 proceeds with this baseline as approved. The signed-in `/demo-estate` view and the runtime `error.tsx` and `global-error.tsx` fallbacks are missing from the before screenshots.

## Checks

| Check | Result |
| --- | --- |
| TypeScript | Passed |
| ESLint | Passed |
| Vitest | 73 passed across 20 files |
| Playwright | 9 passed |

## Sites

This checkout has no Sites project manifest. The application currently uses Next.js server features, Supabase, a local SQLite and filesystem demo adapter, and a Node mail transport. A Sites deployment would require a supported server build and verification of the adapters and scoped Supabase workflow on that host. The redesign brief assigns no hosting migration to its phases.
