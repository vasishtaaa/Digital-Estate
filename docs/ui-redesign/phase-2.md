# Phase 2 primitives

The shared controls now have individual modules and a common export. The developer gallery at `/dev/ui` shows the primitives with interactive examples, a theme selector, and responsive table rows. The gallery returns 404 in production. `/dev/ui` replaces the temporary Phase 1 gallery path.

Radix supplies the dialog, sheet, menus, select, tabs, switch, tooltip, and popover behavior. This phase adds the allowed Radix Popover package for the combobox and the later notifications panel. Existing forms keep their native Select interface until page migration. The confirmation component focuses Cancel first and keeps the dialog open while a security-sensitive action is running.

The component gallery browser test exercises combobox filtering, keyboard selection, OTP paste, focus return, and the mobile layout. The contrast matrix adds text on tinted callout surfaces. This phase introduces no API changes.
