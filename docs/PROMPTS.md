# Antigravity prompts, in order

## 1. Plan
```text
Read AGENTS.md, docs/SRS.pdf, docs/DECISIONS.md and every file in docs/mockups.
Write docs/PLAN.md: folder structure, Mongoose schemas, the 16 endpoints,
React routes and components, and test plan. List anything unclear.
Do not write application code.
```
Check: 16 endpoints, six screens, nothing from Phase 2.

## 2. Skeleton
```text
Create web/ (Vite React, React Router, Tailwind) and api/ (Express, Mongoose),
both JavaScript. Each has npm scripts dev, test and lint; api also has seed.
Add ESLint, Prettier and a pre-commit hook. Proxy /api in Vite to
http://localhost:4000. Read the root .env in api. Use the existing
docker-compose.yml and .env.example. Add the design tokens to Tailwind. Stop.
```
Check: both apps start with npm run dev and the API connects to MongoDB.

## 3. Models
```text
Create Mongoose models for users, familyMembers, companies, fixedDeposits,
loginAttempts and a per-family counter for seqNo. Money is Decimal128.
Unique indexes: users.email, familyId+company name, familyId+bank+fdNumber,
familyId+seqNo. Write model validation tests. Stop.
```
Check: tests pass.

## 4. Calculations
```text
Create api/src/calc.js with decimal.js. t = (years*12+months)/12.
Cumulative: maturity = P*(1+r/400)^(4t), interest = maturity - P.
Non-cumulative: interest = P*r/100*t, maturity = P.
Maturity date = booking date + tenure, clamped to month end.
Test the three sample FDs and month-end dates.
```
Check: FD-1 74,441 / 5,74,441 / 01 Apr 2028. FD-2 72,500 / 10,00,000 / 15 Jul 2027. FD-3 2,78,348 / 27,78,348 / 01 Dec 2027.

## 5. Login and layout
```text
Build POST signup, login, logout and GET me. Signup creates the family admin.
Password min 8, bcrypt. JWT in an httpOnly cookie, 8 hours. After 5 failed
attempts in a minute for an email+IP, block for 1 minute. Wrong email or
password gives "Email or password is incorrect". Build Login, sign-up,
protected routes, redirect on expiry and WealthNestSidebar (Dashboard, FD list,
Add FD, Family members, Companies, name, Log out). Match 01-login.png. Add tests.
```
Check: sign up, log out, log in, six wrong passwords, open a page while logged out.

## 6. Family members
```text
Build GET, POST /api/members and PUT /api/members/:id, and the screen matching
03-members.png. Name 2-100 characters; relationship Self/Spouse/Son/Daughter/
Parent/Sibling/Other with only one Self; DOB required, not future; phone optional,
10 digits starting 6-9; email optional; status Active/Inactive; no delete.
"FDs held" shows count and counted amount, or "Nominee on FD-x". Add tests.
```
Check: add Vikram, Bhakti, Manan, Vivaan. A second Self is rejected.

## 7. Companies
```text
Build GET, POST /api/companies and PUT /api/companies/:id, and the screen
matching 04-companies.png. Name unique; type Private Limited/OPC Private Limited/
LLP/Partnership/Other; PAN AAAAA9999A; address required; city; status; at least
one member with role Director/Shareholder/Partner/Other; no duplicate member.
Block Inactive while it has Active FDs. Cards show FD count and total, and
View FDs links to the list filtered by company. Add tests.
```
Check: add Veradata Technologies (OPC) Pvt Ltd with Vikram as Director.

## 8. FD API
```text
Build GET /api/fds (memberId, companyId, bank, ownershipType, status),
GET /api/fds/:id, POST, PUT and POST /api/fds/calculate (saves nothing).
Individual: exactly 1 holder. Joint: 2+ different holders, first is primary.
Company: companyId, no holders, no nominee. New FDs use only Active members and
companies. Bank and FD number required; amount > 0; booking date not future;
months 0-11 and total at least 1; rate 0.01-20.00 with two decimals; status
Active/Matured/Closed; remarks max 500; one optional nominee (name, relationship).
Recalculate on every save. Member filter matches any holder. Test every rule.
```
Check: all tests pass, including another family's ids.

## 9. Add / Edit FD screen
```text
Build the screen matching 05-add-fd.png with Individual, Joint and Company.
Joint: ordered holder list; add, remove, reorder. Company: show linked members
for reference and "Not used for company FDs" for nominee. Changing type clears
Holder and Nominee only. Amount formats in Indian style while typing.
Calculated panel calls /api/fds/calculate, debounced. Save opens FD list; Cancel
opens Dashboard; edit mode titled "Edit Fixed Deposit". Show server field errors.
```
Check: save the three sample FDs. A Joint FD with one holder is rejected.

## 10. FD list
```text
Build the screen matching 06-fd-list.png: filters Member, Company, Bank,
Ownership type, Status (default Active), combined with AND; columns and holder
text as in the SRS; sort by nearest maturity; totals row for rows shown;
FD number opens edit mode.
```
Check: totals 40,00,000 and 43,52,789. Filtering Bhakti shows FD-1 and FD-2.

## 11. Dashboard
```text
Build GET /api/dashboard and the screen matching 02-dashboard.png. Active FDs
only, each once. Joint counts under primary holder, Company under the company.
Show count, principal, interest, maturity value, ownership bar with %, holder
bars longest first (nothing counted shows ₹0), top 5 upcoming maturities and
how many fall in the next 30 days. Add tests.
```
Check: 3 FDs, 4,25,289 interest, split 5,00,000 / 10,00,000 / 25,00,000.

## 12. Seed
```text
Write api/src/seed.js for the Shah family: a demo admin whose password comes
from SEED_PASSWORD, four members, Veradata linked to Vikram, and FD-1, FD-2,
FD-3 as in the SRS and DECISIONS.md. Running it twice must not duplicate data.
It must refuse to run when NODE_ENV=production.
```
Check: npm run seed, then the dashboard matches the mockup.

## 13. Test
```text
Act as a tester. Do not change app code. Test every SRS rule, login security,
cross-family access, mobile width below 900px. List failures with likely causes.
```
Then, for each failure:
```text
Write a failing test for this issue, fix only this issue, and run all tests: <paste>
```

## 14. Handover
```text
Write README.md (setup, run, seed, test), docs/user-guide.md, a Postman
collection for all 16 endpoints in docs/, and docs/known-issues.md with Phase 2
suggestions. Open each screen in the browser, save screenshots to
docs/screenshots and list differences from the mockups.
```
Check: clone into a new folder and follow only the README.
