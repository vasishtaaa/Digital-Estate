# Phase 6 verification and polish

Shared controls now use accessible names that include their visible labels. The demo audit table is keyboard-scrollable, the settings email field has an explicit label, and the logo and footer colors meet the shared palette contrast requirements. The portal has a skeleton, an offline notice, and a recovery view for route errors. Browser regression tests cover keyboard sign-in, check-in, and a verifier decision.

## Phase record

- [Phase 0 baseline](phase-0.md)
- [Phase 1 type, theme, and color](phase-1.md)
- [Phase 2 component library](phase-2.md)
- [Phase 3 portal navigation](phase-3.md)
- [Phase 4 estate workflow components](phase-4.md)
- [Phase 5 public and estate pages](phase-5.md)

## Mobile Lighthouse

Lighthouse 13.8.0 ran against the locally served production build in a Vercel preview configuration.

| Page | Performance | Accessibility | Best practices | SEO | LCP | CLS | TBT |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Landing | 100 | 100 | 100 | 100 | 0.9 s | 0 | 60 ms |
| Sign-in | 100 | 100 | 100 | 100 | 0.9 s | 0 | 30 ms |

Lighthouse measured lab performance. Field INP requires real interactions in a deployed environment.

The production build lists about 237 kB gzipped across the dashboard client manifest and shared framework entries, including fallback chunks. This inventory exceeds the 200 kB budget. The actual first-load transfer for a hosted signed-in dashboard still needs a scoped account to measure it.

## Automated verification

The production build, TypeScript, ESLint, 74 Vitest tests, 14 Playwright tests, and 172 palette contrast checks passed. The Vercel build runs the contrast checks through `prebuild`. Axe found zero serious or critical violations in 31 local routes and states per theme, including the role workspaces and the local `/demo-estate` fallback.

## Visual coverage

The Playwright regression fixtures include 78 screenshots of 13 key views and states at 360, 768, and 1280 px in light and dark. The viewport checks also exercise 375, 1440, and 1920 px. All estate records in this suite are fictional.

The before index contains 296 full-page screenshots across 37 views and states. The after index contains 320 across 40 views and states. Neither capture matrix detected horizontal overflow. The after matrix includes the portal runtime error in both themes at all four widths. A browser fixture supplied a malformed dashboard response and verified that “Try again” recovered after removing the fixture.

The signed-in Supabase `/demo-estate` workspace and root and global runtime error fallbacks still require dedicated fixtures. The baseline also lacks a portal runtime error capture. Physical-device and VoiceOver or NVDA testing require a device or screen-reader session.

## Remaining interface scope

The people pages use the existing invitation copy and revoke actions. Resending an invitation and a dedicated verifier setup wizard remain open. Quorum settings live in Safety Check-ins. Per-asset activity and device metadata on activity events require additional data. The settings page keeps the existing account security actions and session data.

## Data and selector changes

- `/api/dashboard/overview` returns `releaseWaitingUntil`.
- Request summaries return evidence `file_size_bytes`. Owner request views also return `activeGrants`.
- The public emergency card returns `updatedAt`.
- Dashboard motion tests verify splash removal and cookie-backed theme controls. “Switch color mode” is a combobox, and the mobile navigation button is named “Toggle navigation menu”.
- The workflow test advances the asset and beneficiary review steps, selects the beneficiary tabs, and confirms verifier approvals. Existing sign-in IDs and workflow status labels are preserved.

The preview startup fixes isolate Vercel’s schedule and origin. Preview deployments omit the hourly cron and use their generated HTTPS origin. Hourly production scheduling requires a Vercel plan or scheduler that supports it.
