# Wealth Nest, Phase 1

Source of truth: docs/SRS.pdf, docs/DECISIONS.md, docs/mockups/.
The stack below is approved and OVERRIDES the stack, file names and tables in the SRS.

## Stack (MERN, JavaScript)
- web/: React (Vite), React Router, Tailwind
- api/: Node, Express, Mongoose, MongoDB
- Auth: JWT in an httpOnly, SameSite cookie; bcrypt
- Tests: Vitest, Supertest
- No Next.js, TypeScript, PostgreSQL, Prisma or AI features

## Rules
- Build only Phase 1. Never add deferred features.
- All calculations live in api/src/calc.js. The frontend never calculates.
- Money: Decimal128 in MongoDB, decimal.js in code, never float.
- Every query is filtered by familyId taken from the JWT, never from the request.
- Check that every referenced member and company belongs to that family.
- Validate on the server even if the form validates.
- camelCase fields, PascalCase components (shared ones prefixed WealthNest).
- Never commit .env. Keep .env.example complete.
- Show a plan and wait for approval before writing code.
- Do only the step requested, run its tests, then stop.

## Design
Primary #0F5C4D, Joint #4F9C86, Individual #A9D3C4, page #F5F6F3,
card white with 1px #E3E6E1 border and 12px radius, text #18201C / #56605A.
Space Grotesk for headings and big numbers, Inter elsewhere.
Controls: min height 44px, radius 8px. Sidebar 240px; stacks above content below 900px.
Tables scroll sideways. Money in Indian format (₹25,00,000). Dates like 01 Apr 2028.

## Errors
{ "error": { "code": "VALIDATION", "fields": { "amount": "Must be greater than 0" } } }
Status 400, 401, 404, 409 (duplicate).
