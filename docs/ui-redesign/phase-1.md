# Phase 1 foundations

The landing styles, shared controls, and toast surfaces use the same ivory and ink palette. Tailwind exposes the color tokens and the type stacks use self-hosted Inter, Newsreader, and JetBrains Mono. The archive illustration keeps its existing layout and draws from the same palette.

Light, Dark, and System are available in the public and owner shells. The root document reads the preference cookie before rendering. In System mode the CSS follows the OS setting. The full-screen splash is removed. The three-pixel navigation indicator remains, with a static presentation for reduced motion.

The contrast check covers 108 text, status, focus, and control-border combinations. It runs before `npm run build`. The stronger control borders and light brass were adjusted to meet the required ratios. The developer-only `/kitchen-sink` route previews the initial tokens and controls.

The dashboard motion spec checks that the splash is absent, that the progress indicator exists, and that the saved theme is present in the server response. Its theme control keeps the name “Switch color mode” and now uses a combobox. The sidebar width transition uses the 200 ms duration token.

The [Phase 0 audit](phase-0.md) records the approved baseline gaps. The signed-in `/demo-estate` and runtime error fallbacks remain pending for visual QA. Phase 1 introduces no API changes.
