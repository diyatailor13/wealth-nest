# Known Issues & Phase 2 Suggestions

## Known Issues (from Step 13 audit)

1. **Login rate-limit IP spoofing (`api/src/routes/auth.js`):** `getClientIp()` reads `x-forwarded-for` unconditionally. Configure Express `trust proxy` explicitly behind a reverse proxy so clients cannot spoof headers when hitting Node directly.
2. **Lockout status on 5th vs. 6th failed login (`api/src/routes/auth.js`):** The 5th failed attempt returns `429` immediately rather than `401` (with `429` starting on the 6th).
3. **Editing an FD to swap to an Inactive holder/company (`api/src/routes/fds.js`):** `PUT /api/fds/:id` permits saving existing Inactive references so historical FDs can be marked `Matured`/`Closed`, but does not currently prevent _newly swapping_ to a different Inactive member/company.
4. **Empty string tenure coercion (`api/src/routes/fds.js`):** `Number('')` coerces to `0` instead of returning a field validation error when `tenureYears`/`tenureMonths` is cleared.
5. **Nominee matching by name (`api/src/routes/members.js`):** Because Phase 1 stores nominees as plain text `{ name, relationship }`, two family members sharing the exact same name would both display `Nominee on FD-x`.
6. **Concurrent `seqNo` gaps (`api/src/routes/fds.js`):** Under a rare concurrent duplicate `bank + fdNumber` race, the unique index still rejects the duplicate, but `Counter.seq` may skip a number.

## Phase 2 Suggestions

- Family member invites and role-based multi-user logins
- PAN masking and full audit trail (`createdBy`, `updatedBy`, timestamps)
- Ownership % splits and expanded company types
- Operating instructions for Joint FDs
- Up to four nominees with share % and minor/guardian checks
- Interest payout schedules and manual calculation overrides
- Renewal chains and premature closure tracking
- Reports and CSV / Excel / PDF exports
- Document/certificate uploads (FD receipts)
- Server-side automated E2E tests (Playwright) comparing screenshots against mockups
