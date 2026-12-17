# DigitalEstate flagship design system

The approved direction combines Black Seal’s dark stationery, Family Album’s focus on recipients and Clear Ledger’s task hierarchy. This guide supersedes the Inter-only heading direction in the [earlier brief](flagship-brief.md). The original [Phase 4 workflow components](phase-4.md) still describe the estate workflows.

## Building a screen

Start with `PageHeader`, one next action and the person or document it affects. Use `Section` for groups, `Card` for independently meaningful items and `Table` for comparisons. Import shared components from `@/components/ui`. Keep data loading, permissions and release decisions outside visual components.

Open `/dev/ui` with `npm run dev` to compare materials, form states, dialogs and estate examples. This route returns 404 in production. The Vance family records are fictional.

## Typography and layout

| Role | Treatment |
| --- | --- |
| Public display | Newsreader, fluid 52–112 px at the default root size |
| Page and section headings | Newsreader, 36–56 px and 26–36 px respectively |
| Body, fields, navigation | Inter, 16 px body and fields, 14 px supporting text |
| Codes and shortcuts | JetBrains Mono, tabular figures for comparisons |

The variable Latin fonts and their OFL licenses live under `src/app/fonts`. Keep script fallbacks for Telugu and Hindi. Use sentence case, short labels and natural wrapping. Leave room for Easy mode. Use the page gutter, panel padding and section spacing tokens in `src/styles/tokens.css`.

## Materials

| Card material | Use |
| --- | --- |
| `paper` | Default opaque reading surface for records and forms |
| `priority` | One softly tinted area for the next decision, such as a safety deadline |
| `raised` | A separate inspector or floating panel |
| `glass` | Navigation or a short utility control with a dense tint |

Use `de-glass de-lens` only for a small refractive surface such as the theme switch or envelope insert. Preserve an opaque fallback. Increased contrast, forced colors and reduced transparency remove refraction. Keep document contents, permissions and form text on solid surfaces. Change glass treatment in `src/styles/materials.css`.

## Interaction rules

- Use one primary action per task. Reserve danger for destructive actions. Keep the visible words in accessible names and label icon-only buttons.
- Default controls have a 44 px minimum height. Focus appears immediately. Feedback uses 120 ms for controls, 200 ms for theme changes and 320 ms for longer transitions. Honor reduced motion.
- Show a persistent label and link errors through `FormField`. Keep invalid, disabled and busy states distinct. A loading button is disabled and exposes `aria-busy`.
- Keep Cancel as the initial focus in destructive confirmations. Return focus to the trigger on dismissal. Keep the dialog open during a pending destructive action.
- Pair icons with explicit status words. Use `Deadline` for an exact UTC timestamp and `RelativeTime` for activity. During grace, the ring counts toward grace expiry. Confirm the same deadline appears on the status rail.
- Place the owner’s deadline and check-in button before the release stages. At 360 × 800 the entire button must clear the fixed mobile navigation.

## Verification

Run `npm run check:contrast`, `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`. Use `npm run test:e2e -- component-library.spec.ts public-states.spec.ts dashboard-motion.spec.ts` for keyboard, glass, responsive navigation and sign-in checks. Review both themes at phone and desktop widths, especially the content behind a sticky header. Approve visual baseline changes only after reviewing each screen.

Run `npm run test:e2e -- design-verification.spec.ts` for route accessibility, mobile check-in placement and 78 visual comparisons. Pink masks cover changing times and counts. Check the missed and grace views separately. The missed view should show “Overdue” and the grace view should show the grace deadline.

## Phase 5 illustration

Open the [vault dial](illustrations/hairline-vault-dial.html) locally and press Play. At the default setting, the grip sweeps from −87° through 0° to +87° and settles at −38°. Only the grip moves so the fixed scale remains readable. This standalone study has no connection to vault access, authentication or user records.

Edit [vault-dial.js](illustrations/vault-dial.js) and regenerate the page from the illustrations directory with the Hairline skill’s `look.mjs vault-dial.js --answer 28,-28,5 --edge 55,145 --edge 345,145 --zoom rest`. Review the [still](illustrations/hairline-vault-dial-rest.png) and the generated motion sheet at thumbnail size.
