# Wealth Nest — User Guide (Phase 1)

Wealth Nest lets one family manager track **Individual**, **Joint**, and **Company** Fixed Deposits in one place without double-counting.

## 1. Login and Sign up

- **Sign up:** Click **Create an account** on the login screen and enter your name, email, and a password (minimum 8 characters).
- **Log in:** Enter your email and password. Sessions last **8 hours**.
- After **5 failed login attempts** within 1 minute for the same email and IP, further attempts are blocked for 1 minute.
- Use **Log out** at the bottom of the sidebar to end your session.

## 2. Dashboard

- Shows **Active FDs only**, counting each FD once:
  - **Individual:** counted under its single holder.
  - **Joint:** counted under its **primary holder** only.
  - **Company:** counted under the **company** only.
- Displays Active FD count, Total principal, Expected interest, Maturity value, the **By ownership type** split bar with percentages, **By holder** bars (longest first; ₹0 for nominee-only members), and the top 5 **Upcoming maturities** with the count falling in the next 30 days.

## 3. Family members

- Add members with full name (2–100 chars), relationship (`Self`, `Spouse`, `Son`, `Daughter`, `Parent`, `Sibling`, `Other`), date of birth (not future), optional 10-digit phone (starting 6–9), optional email, and status (`Active` / `Inactive`).
- Only one member can be marked **Self**.
- There is no delete in Phase 1 — click **Edit** and change status to **Inactive** instead. Inactive members stay in history but cannot be picked for new FDs.
- **FDs held** shows the count and principal counted for that member, or `Nominee on FD-x`.

## 4. Companies

- Add companies with a unique name, type (`Private Limited`, `OPC Private Limited`, `LLP`, `Partnership`, `Other`), PAN (`AAAAA9999A`), registered address, city, and at least one linked family member with a role (`Director`, `Shareholder`, `Partner`, `Other`).
- A company with **Active FDs** cannot be marked **Inactive**.
- Click **View FDs →** on any company card to open the FD list filtered to that company.

## 5. Add / Edit Fixed Deposit

- Pick **Ownership type** first:
  - **Individual:** pick one Active member.
  - **Joint:** pick two or more distinct Active members; row 1 is the **Primary holder**. Use **↑ / ↓** to reorder, **Remove** to delete a row, or **+ Add holder** to add more.
  - **Company:** pick one Active company. Linked members display for reference only; nominees are not used for company FDs.
- Switching ownership type clears **Holder** and **Nominee** while keeping **Deposit details**.
- Amount formats automatically in Indian style (`5,00,000`) as you type.
- The **Calculated** panel updates live using the backend API:
  - **Cumulative (quarterly):** `A = P(1 + r/400)^(4t)`
  - **Non-cumulative:** `I = P × r ÷ 100 × t`, maturity value equals `P`
- Click **Save FD** to save and open the FD list, or **Cancel** to return to the Dashboard.

## 6. FD list

- Filter by **Member**, **Company**, **Bank**, **Ownership type**, and **Status** (defaults to `Active`). Filters combine with **AND**.
- Filtering by a **Member** includes FDs where they are **any** holder (including Joint holder 2+).
- Rows are sorted by nearest maturity date. The **Total** row sums principal and maturity value for the rows currently shown.
- Click any **FD-x** label to open that deposit in **Edit Fixed Deposit** mode.
