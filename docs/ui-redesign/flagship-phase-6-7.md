# DigitalEstate landing and account pages

## Phase 6 baseline

The landing page spans the desktop viewport. The header, headline, safeguards and footer share outer margins. The envelope anchors the introduction and the family photograph accompanies the Vance example. Use the existing light and dark themes and keep the glass treatment on navigation and small controls.

The access preview at `/#access-preview` is a local simulation. A visitor chooses a document, recipient and waiting period. The dial cycles through sealed, waiting and released states. Changes stay in memory and have no effect on a vault or on registration.

## Phase 7 account pages

The shared `AccountAccess` layout covers personal and administrator sign-in, two-factor verification, registration, email confirmation and password recovery. Sign-in uses a decorative vault seal rendered by `node scripts/render-vault-seal.mjs`. Registration uses the family album photograph. At 760 px and below, the artwork becomes a short banner above the form. The form can scroll on short displays or when messages need more room.

These pages place the brand above the form and the Home link, display preferences and theme toggle below it. Keep authentication fields on a solid background. The existing authentication endpoints and separate administrator entry remain in use.

Signed-out invitation visitors keep the inbox destination across sign-in and registration. Only the inbox path is carried into registration. Invitations are retrieved for the verified email address. The inbox distinguishes verification and loading failures from an empty result.

Owners with no records see direct links to add a record, choose people and review check-ins. Easy mode retains the guided setup. Once records exist the document list replaces the introductory links.

## Review

Run `npm run test:e2e -- account-access.spec.ts account-recovery.spec.ts admin-login.spec.ts signup-confirmation.spec.ts dashboard-motion.spec.ts component-library.spec.ts design-verification.spec.ts public-states.spec.ts`. Compare the account routes at 360, 768 and 1280 px in both themes. Check keyboard navigation, password visibility, errors, the code prompt and the return path to sign-in. Confirmation, recovery errors, two-factor challenges and invitation verification states use simulated responses. Run the recovery integration tests with the local database. Verify real email delivery and redirects separately in an authorized hosted preview.
