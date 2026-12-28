<img width="1683" height="681" alt="Screenshot 2026-12-28 212646" src="https://github.com/user-attachments/assets/d8b72241-c8ee-491f-b75c-8d5083c734a9" /># Wealth Nest

A family Fixed Deposit tracker built with the MERN stack (JavaScript). One admin records Individual, Joint, and Company Fixed Deposits and views a family dashboard where every Active FD is counted once.

## Features

- Sign up and log in, with a block after repeated wrong passwords
- Manage family members and companies
- Add and edit FDs with automatic interest and maturity calculation
- FD list with filters
- Dashboard with totals, ownership split and upcoming maturities

## Screenshots

| Login | Dashboard |
| --- | --- |
| ![Login](<img width="1845" height="863" alt="image" src="https://github.com/user-attachments/assets/c137a0eb-3b86-40a7-af50-0ec8b0dc86c7" />
) | ![Dashboard](<img width="1651" height="885" alt="Screenshot 2026-12-28 212724" src="https://github.com/user-attachments/assets/8fcd490e-cd5b-453c-839e-ce39f34e5d90" />
) |
| **Family members** | **Companies** |
| ![Family members](<img width="1596" height="805" alt="Screenshot 2026-12-28 212701" src="https://github.com/user-attachments/assets/2da1bc82-522e-4681-a7a1-721422f54838" />
) | ![Companies](<img width="1593" height="866" alt="image" src="https://github.com/user-attachments/assets/c64598e3-06f9-4b33-a8f0-7bdfb1935719" />
) |
| **Add FD** | **FD list** |
| ![Add FD](<img width="1667" height="875" alt="Screenshot 2026-12-28 212553" src="https://github.com/user-attachments/assets/f232fd9d-ac6c-4f5a-aa62-b68d7b092397" /> ) 
| ![FD list](<img width="1622" height="791" alt="image" src="https://github.com/user-attachments/assets/a2b17149-5dc0-4db6-8b8e-fe1ab7188920" /> ) |

## Stack

- **Frontend (`web/`):** React 19 (Vite), React Router, Tailwind CSS v4
- **Backend (`api/`):** Node.js, Express 5, Mongoose 8, MongoDB 8
- **Auth:** JWT in an `httpOnly`, `SameSite=Lax` cookie (8-hour expiry), `bcryptjs`
- **Calculations:** `decimal.js` in `api/src/calc.js`; money stored as `Decimal128`
- **Tests:** Vitest, Supertest
- **Code quality:** ESLint, Prettier, Husky + `lint-staged` pre-commit hook
- **Hosting:** Render, MongoDB Atlas

## Prerequisites

- Node.js (LTS)
- Git
- Docker Desktop (for local MongoDB 8), or a MongoDB Atlas connection string

## How it works

```mermaid
flowchart LR
  A[Browser: React] -->|HTTPS + login cookie| B[Express API]
  B -->|check login, validate, calculate| C[(MongoDB Atlas)]
  C --> B
  B -->|JSON| A
```

## User flow

```mermaid
flowchart LR
  L[Sign up / Log in] --> M[Add family members]
  M --> C[Add companies]
  C --> F[Add FDs]
  F --> D[FD list and Dashboard]
```

## Project structure

```text
web/   React frontend
api/   Express backend (routes, models, calculations)
```

## Setup

1. Clone the repository:

```bash
git clone https://github.com/diyatailor13/wealth-nest.git
cd wealth-nest
```

2. Install the packages:

```bash
npm install
npm install --prefix api
npm install --prefix web
```

3. Create the environment file, then fill in your values:

```bash
cp .env.example .env
```

| Variable | Purpose |
| --- | --- |
| `PORT` | API port (4000) |
| `MONGODB_URI` | Local or Atlas connection string |
| `JWT_SECRET` | Long random text used to sign logins |

4. Start MongoDB (skip this if you use Atlas):

```bash
docker compose up -d
```

5. Start the API and the frontend in two terminals:

```bash
npm run dev --prefix api
npm run dev --prefix web
```

6. Open `http://localhost:5173`.

## Tests

```bash
npm test --prefix api
```

Point tests at a separate database, never at live data.

## API

| Area | Endpoints |
| --- | --- |
| Auth | `POST /api/auth/signup`, `login`, `logout`; `GET /api/auth/me` |
| Members | `GET`, `POST /api/members`; `PUT /api/members/:id` |
| Companies | `GET`, `POST /api/companies`; `PUT /api/companies/:id` |
| FDs | `GET`, `POST /api/fds`; `GET`, `PUT /api/fds/:id`; `POST /api/fds/calculate` |
| Dashboard | `GET /api/dashboard` |
| Health | `GET /api/health` |

All routes except sign up, log in and health need a login.

## Deployment (Render)

- **Build:** `npm install --include=dev --prefix web && npm run build --prefix web && npm install --prefix api`
- **Start:** `npm start --prefix api`
- **Environment:** `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`
- Add Render's outbound IP addresses to the MongoDB Atlas access list.

## Phase 2 ideas

Family member logins, more nominees, reports and exports, and document upload.
