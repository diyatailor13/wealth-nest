# Wealth Nest (Phase 1)

A family Fixed Deposit tracker built with the **MERN** stack (JavaScript). One admin records Individual, Joint, and Company Fixed Deposits and views a family dashboard where every Active FD is counted once.

## Stack

- **Frontend (`web/`):** React 19 (Vite), React Router, Tailwind CSS v4
- **Backend (`api/`):** Node.js, Express 5, Mongoose 8, MongoDB 8
- **Auth:** JWT in an `httpOnly`, `SameSite=Lax` cookie (8-hour expiry), `bcryptjs`
- **Calculations:** `decimal.js` in `api/src/calc.js`; money stored as `Decimal128`
- **Tests:** Vitest, Supertest
- **Code quality:** ESLint, Prettier, Husky + `lint-staged` pre-commit hook

## Prerequisites

- Node.js (LTS)
- Docker Desktop (for MongoDB 8)
- Git

## Setup

1. Clone the repository and open the `wealth-nest` folder:
   ```powershell
   git clone <repo-url>
   cd wealth-nest
   ```
2. Copy `.env.example` to `.env` and set strong values for `JWT_SECRET` and `SEED_PASSWORD` (at least 8 characters):
   ```powershell
   Copy-Item .env.example .env
   ```
   Never commit `.env`.
3. Start MongoDB:
   ```powershell
   docker compose up -d
   ```
4. Install dependencies:
   ```powershell
   npm install
   npm --prefix api install
   npm --prefix web install
   ```

## Seed Sample Data (Shah Family)

Loads the demo admin (`vikram@shahfamily.example`, password from `SEED_PASSWORD`), four members, Veradata Technologies (OPC) Pvt Ltd, and FD-1, FD-2, FD-3. Safe to run twice (idempotent); refuses to run when `NODE_ENV=production`.

```powershell
npm --prefix api run seed
```

## Run Locally

Start the API (`http://localhost:4000`) and web app (`http://localhost:5173`) in separate terminals:

```powershell
npm --prefix api run dev
```

```powershell
npm --prefix web run dev
```

Vite proxies `/api` requests to `http://localhost:4000`.

## Scripts

| Folder | Command         | Purpose                                 |
| ------ | --------------- | --------------------------------------- |
| `api/` | `npm run dev`   | Start API with watch mode               |
| `api/` | `npm run seed`  | Load idempotent Shah family sample data |
| `api/` | `npm test`      | Run Vitest + Supertest suite            |
| `api/` | `npm run lint`  | Run ESLint                              |
| `web/` | `npm run dev`   | Start Vite dev server                   |
| `web/` | `npm run build` | Production build                        |
| `web/` | `npm test`      | Run Vitest suite                        |
| `web/` | `npm run lint`  | Run ESLint                              |

## Documentation

- [User guide](docs/user-guide.md)
- [Postman collection (16 endpoints)](docs/wealth-nest.postman_collection.json)
- [Known issues & Phase 2 suggestions](docs/known-issues.md)
- [Architecture & decisions](docs/DECISIONS.md)
