# Project Guidelines

## Project Overview
Employee self-service portal for vacation/leave management. Built database-centric: most business logic, security, and validation lives in PostgreSQL (Supabase), not the frontend.

## Tech Stack
- **Frontend:** React 19 + Vite + TypeScript 5.8
- **Styling:** TailwindCSS + `framer-motion` (animations) + `@xyflow/react` (org chart canvas)
- **Routing:** React Router v7
- **Backend:** Supabase (PostgreSQL 15 + Auth + RLS + Edge Functions)
- **Testing:** Vitest (unit/integration) + Playwright (E2E)

## Project Structure
All source code lives in `src/`:
- `src/components/` — UI components; `ui/` holds primitives (Button, Card, etc.)
- `src/components/react-flow/` — Department org chart (nodes, edges, hooks)
- `src/components/department-canvas/` — Canvas panel, toolbar, empty state
- `src/context/` — React contexts (`AuthContext`, `RequestContext`)
- `src/views/` — Page-level components (Dashboard, Approver, Onboarding, AuditLog, DepartmentManagement)
- `src/hooks/` — Custom hooks (`useAuth`, `useToast`, etc.)
- `src/lib/` — Supabase client, API helpers, canvas utils, generated DB types
- `src/types/` — Shared TypeScript types
- `src/utils/` — Pure utilities (date calc, etc.)
- `supabase/migrations/` — SQL migration history; source of truth for the schema
- `e2e/` — Playwright tests
- `tests/` — Vitest unit/integration tests

## Key Commands
```bash
npm run dev          # Start dev server
npm run build        # Production build
npm run lint         # ESLint (zero warnings policy)
npm test             # Vitest with coverage
npm run e2e          # Playwright E2E tests
npm run db:types     # Regenerate TypeScript types from local Supabase schema
npm run db:reset     # Reset local Supabase DB and replay all migrations
```

## Architecture Notes
- **RLS everywhere:** Access control is enforced in the database via Row Level Security policies, not the frontend. Never skip RLS when writing migrations.
- **JWT custom claims:** `app_role` and `org_id` are embedded in the JWT to avoid per-query permission joins. Helper functions: `public.jwt_is_admin()`, `public.jwt_org_id()`.
- **Atomic operations:** Vacation approval is a single PL/pgSQL transaction (`approve_vacation_request`) — updates status, debits balance, and fires notifications.
- **Overlap prevention:** `vacation_requests` uses a GIST EXCLUDE index to block date overlaps at the database level.
- **Department tree:** Adjacency list with `parent_id`; fetched via `get_department_tree` RPC which returns full hierarchy + canvas coordinates.

## Coding Conventions
- **Immutability:** Always return new objects; never mutate state directly.
- **Spanish UI:** All user-facing text is in Spanish.
- **Error handling:** `try/catch` with `console.error` + re-throw with a descriptive message. Validate at system boundaries (user input, Supabase responses).
- **Input validation:** Use `zod` for any schema validation.
- **File size:** Keep files under 400 lines; extract utilities when growing larger.
- **No `console.log`:** Hooks block and audit for stray `console.log` statements.
- **`cn()` utility:** Use `lib/utils.ts` `cn()` for conditional Tailwind classes.
- **Toast notifications:** `useToast()` → `addToast('error'|'success'|..., message)`.

## Environment Variables
Never commit `.env.local` or `.env.e2e`. Use the `.example` files as templates:
- `.env.local.example` → `.env.local` (Supabase URL + anon key)
- `.env.e2e.example` → `.env.e2e` (E2E test credentials)

## Testing Guidelines
- Write tests first (TDD): RED → GREEN → refactor.
- Target 80%+ coverage; `npm test` enforces this via `@vitest/coverage-v8`.
- E2E tests cover full flows: Login → Request → Approval. Run with `npm run e2e`.
- Do not mock Supabase in integration tests; use the local Supabase instance (`npm run db:start`).

## Commit Convention
`feat | fix | refactor | docs | test | chore | perf | ci`: short description
