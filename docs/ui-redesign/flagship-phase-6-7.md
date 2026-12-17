# DigitalEstate landing and account pages

## Phase 6 baseline

The landing page spans the desktop viewport. The header, headline, safeguards and footer share outer margins. The envelope anchors the introduction and the family photograph accompanies the Vance example. Use the existing light and dark themes and keep the glass treatment on navigation and small controls.

The access preview at `/#access-preview` is a local simulation. A visitor chooses a document, recipient and waiting period. The dial cycles through sealed, waiting and released states. Changes stay in memory and have no effect on a vault or on registration.

## Phase 7 account pages

The shared `AccountAccess` layout covers sign-in, two-factor verification, registration and email confirmation. Sign-in uses a decorative vault seal rendered by `node scripts/render-vault-seal.mjs`. Registration uses the family album photograph. At 760 px and below, the artwork becomes a short banner above the form. The form can scroll on short displays or when messages need more room.

Both pages place the brand above the form and the Home link, display preferences and theme toggle below it. Keep authentication fields on a solid background. The account pages use the same server endpoints, redirects, email confirmation flow and administrator entry as before.

## Review

Run `npm run test:e2e -- account-access.spec.ts signup-confirmation.spec.ts dashboard-motion.spec.ts component-library.spec.ts design-verification.spec.ts public-states.spec.ts`. Compare the two account routes at 360, 768 and 1280 px in both themes. Check keyboard navigation, password visibility, errors, the code prompt and the return path to sign-in. The confirmation and two-factor UI tests use simulated server responses.
