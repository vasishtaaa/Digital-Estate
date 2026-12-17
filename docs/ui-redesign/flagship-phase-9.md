# Phase 9 Digital Vault

Phase 8 keeps the text-only assignment prompt and the hover and keyboard labels in the collapsed sidebar. The overview, Digital Vault, add form and asset details use the full desktop workspace.

## Finding an asset

The vault opens in list view. Choose Grid for cards. The three counts above the search field always refer to the whole vault. Selecting a count filters the current search and category. Clear filters restores all assets and preserves the sort order and view.

Search matches asset names, institutions, descriptions and assigned people. The recipient summary counts each invited or accepted person once per record and excludes revoked assignments. If people cannot load, the vault offers a retry and disables the Unassigned filter. Assignment does not establish whether a recipient has received access.

## Review

Run `npm run test:e2e -- vault-ledger.spec.ts design-verification.spec.ts` with the isolated Playwright database. The workflow creates a fictional record, checks filters and simulates a failed beneficiary lookup. Visual comparisons cover both themes at 360, 768 and 1280 pixels.
