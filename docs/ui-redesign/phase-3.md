# Phase 3 portal navigation

The portal now shows the active estate role and offers a context switcher for the owner and accepted beneficiary and verifier memberships. The desktop sidebar expands to 240 px and collapses to a 72 px icon rail. Mobile uses a five-item bottom bar and a navigation sheet. The owner’s existing Check in action is reachable from the header.

The header includes breadcrumbs, a searchable command palette for navigation and common actions, the five most recent notifications with the unread count, a theme control, and an account menu. The command palette works with Ctrl or Cmd + K. The member views filter their existing responses when a specific estate is selected. No API endpoints or authorization rules changed.

The dashboard browser spec verifies keyboard focus in the palette, notification popover, and mobile sheet. The mobile sheet uses the accessible name “Toggle navigation menu”. The desktop “My estate” and dashboard “Quick access” landmarks remain in use.
