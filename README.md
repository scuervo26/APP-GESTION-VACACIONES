<p align="center">
  <h1 align="center">Leaveboard</h1>
  <p align="center">
    A modern vacation management portal for teams — request, approve, and track time off with ease.
  </p>
</p>

<p align="center">
  <a href="https://github.com/scuervo26/APP-GESTION-VACACIONES/actions/workflows/ci.yml">
    <img src="https://github.com/scuervo26/APP-GESTION-VACACIONES/actions/workflows/ci.yml/badge.svg" alt="CI" />
  </a>
  <a href="https://github.com/scuervo26/APP-GESTION-VACACIONES/blob/main/LICENSE">
    <img src="https://img.shields.io/badge/license-MIT-green" alt="License" />
  </a>
  <img src="https://img.shields.io/badge/node-%3E%3D20-brightgreen" alt="Node.js" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-blue" alt="TypeScript" />
</p>

---

## About

Leaveboard is a full-stack time-off management system built database-first. Business logic, validation, and access control live in PostgreSQL — enforced through Row Level Security policies, triggers, and stored procedures — so security holds no matter what the frontend does.

It covers the full team workflow: employees request leave, managers approve or deny, and admins oversee the organization through an interactive department chart and a complete audit log. Atomic approvals (status, balance, and notifications in one transaction) and database-level overlap prevention keep the data correct under concurrency.

## Features

- [x] **Google OAuth** authentication via Supabase Auth
- [x] **Role-based access control** — Employee, Manager, Admin, Owner
- [x] **Vacation request workflow** — create, approve, deny, cancel with business day calculation
- [x] **Real-time updates** via Supabase Postgres subscriptions
- [x] **Interactive org chart** — drag-and-drop department visualization with React Flow
- [x] **Team calendar** — visual overview of team availability
- [x] **Audit log** — immutable record of all actions for compliance
- [x] **Employee invitation system** — invite by email with guided onboarding
- [x] **Overlap prevention** — database-level GIST exclusion constraints prevent conflicting requests

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | [React 19](https://react.dev) + [TypeScript](https://www.typescriptlang.org) + [Vite](https://vite.dev) |
| **Styling** | [Tailwind CSS](https://tailwindcss.com) + [Framer Motion](https://motion.dev) |
| **Visualization** | [React Flow](https://reactflow.dev) (@xyflow/react) |
| **Backend** | [Supabase](https://supabase.com) (Auth, Database, Realtime) |
| **Database** | PostgreSQL with RLS, Triggers, Stored Procedures |
| **Testing** | [Vitest](https://vitest.dev) (Unit) + [Playwright](https://playwright.dev) (E2E) |
| **Validation** | [Zod](https://zod.dev) |
| **CI/CD** | GitHub Actions |

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org) >= 20
- [Supabase CLI](https://supabase.com/docs/guides/cli) (requires Docker)

### Setup

```bash
# Clone the repository
git clone https://github.com/scuervo26/APP-GESTION-VACACIONES.git
cd APP-GESTION-VACACIONES

# Install dependencies
npm install

# Configure environment
cp .env.local.example .env.local
cp .env.e2e.example .env.e2e

# Start Supabase (runs PostgreSQL, Auth, and Realtime locally)
npm run db:start

# Update .env.local with the keys from `supabase start` output

# Start the development server
npm run dev
```

> [!NOTE]
> The first time you run `npm run db:start`, Supabase will pull Docker images and run all migrations + seed data automatically. This may take a few minutes.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server on port 3000 |
| `npm run build` | Build for production |
| `npm run lint` | Run ESLint (zero warnings enforced) |
| `npm test` | Run unit tests with coverage |
| `npm run e2e` | Run Playwright E2E tests |
| `npm run db:start` | Start local Supabase instance |
| `npm run db:stop` | Stop local Supabase |
| `npm run db:reset` | Reset database with migrations + seed data |
| `npm run db:types` | Regenerate TypeScript types from database schema |

## Project Structure

```
├── src/
│   ├── components/         # UI components
│   │   ├── ui/             # Base primitives (Button, Card, Modal, etc.)
│   │   ├── react-flow/     # Department org chart (nodes, edges, controls)
│   │   ├── department-canvas/  # Canvas panel and toolbar
│   │   └── canvas/         # Canvas modals
│   ├── views/              # Page-level components (Dashboard, Calendar, etc.)
│   ├── hooks/              # Custom hooks (useAuth, useToast, useRealtimeRequests)
│   ├── lib/                # API clients, Supabase config, utilities
│   │   └── api/            # API functions (requests, departments, employees)
│   ├── context/            # React contexts (AuthContext, RequestContext)
│   ├── types/              # TypeScript type definitions
│   └── utils/              # Utility functions (date formatting)
├── tests/                  # Unit & integration tests (Vitest)
├── e2e/                    # End-to-end tests (Playwright)
├── supabase/
│   ├── migrations/         # SQL migrations (schema, RLS, triggers)
│   └── seed.sql            # Development seed data
└── .github/
    └── workflows/ci.yml    # CI pipeline (lint, type check, build, test)
```

## Architecture

The application follows a **database-centric** design where PostgreSQL handles:

- **Authentication** — Supabase Auth with custom JWT claims (`app_role`, `org_id`)
- **Authorization** — Row Level Security (RLS) policies on every table
- **Business logic** — Stored procedures for approvals, balance calculations, day counting
- **Data integrity** — Triggers for cascading updates, GIST constraints for overlap prevention
- **Audit trail** — Immutable `audit_logs` table populated by triggers

The frontend is a thin client that renders state and dispatches actions through the Supabase client.

## License

This project is licensed under the [MIT License](LICENSE).
