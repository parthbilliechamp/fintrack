# FinTrack Improvement Intent

**Status:** Proposed roadmap  
**Scope:** Application audit and intended improvements only. No application code or dependencies were changed as part of this audit.

## Goal

Bring FinTrack to a reliable, secure, testable standard for a personal-finance application. Preserve the existing Angular, Express, and MongoDB stack unless implementation work demonstrates a concrete reason to change it. Prioritize user-data protection and correctness before adding features or visual polish.

## Application areas reviewed

- Authentication and navigation: registration, login, local session restoration, route guards.
- Expenses: create, edit, delete, month filtering, summaries, category/month aggregation, dashboards, and history charts.
- Investments: account CRUD, portfolio summaries and charts.
- Contribution limits: yearly limits and contribution status.
- Budget planner: income, salary allocation, investment/ETF allocation, monthly expenses, and row CRUD.
- Shared services, models, API routes, database initialization/migration/seed scripts, SSR/build configuration, and existing specs.

## Audit evidence and confirmed issues

### Security and data isolation — critical

- The API has no authentication/authorization middleware or server-issued session/token. Expense, investment, and contribution-limit routes accept a `userId` from the URL and use it directly; a caller can request or change another user's data by substituting that ID. The Angular [`AuthGuard`](frontend/src/app/shared/guards/auth.guard.ts) only protects client-side navigation and is not an API security boundary.
- [`auth.ts`](backend/src/routes/auth.ts) exposes `GET /api/auth/users`, which returns every user's name and email without authentication. Its own comment identifies it as a debugging endpoint.
- The financial plan is a single global `default` document. Its read and write routes have no user scope or authorization, so planner data is shared and mutable across users.
- CORS is unrestricted in [`index.ts`](backend/src/index.ts), and the API has no visible request throttling or login-attempt controls.

**Intent:** Make the server the authority for identity and ownership. Require authenticated identity on every private endpoint; scope all user data (including planner data) to that identity; remove the public user-list endpoint; and restrict cross-origin access and brute-force exposure. Add tests that prove one user cannot read or mutate another user's records. Treat the existing shared planner seed as migration input, not as an implicit shared user workspace.

### Confirmed functional and data-contract bugs — high

- Expense summary response shape disagrees across tiers. [`expenses.ts`](backend/src/routes/expenses.ts) returns `byCategory` as an object keyed by category, while [`expense.interface.ts`](frontend/src/app/shared/interfaces/expense.interface.ts) and the expense dashboard template treat it as an array of category records. The category-summary section can therefore fail to render, and the declared API type is inaccurate.
- Currency presentation is inconsistent: the planner and most investment views use CAD, while [`ExpenseService`](frontend/src/app/shared/services/expense.service.ts) and the main dashboard use USD. This can materially misrepresent balances for the Canadian account types and financial-plan data.
- Pay-period conversions use two biweekly paychecks per month in the planner and overview. A biweekly schedule generally has 26 pay periods per year; the model already stores `payPeriodsPerYear`, but the UI calculations use `× 2` and do not use that field. Annualized monthly income and related cash-flow figures can be understated. Confirm intended presentation, then use one documented conversion consistently.
- Contribution status is not actually historical by year. [`Investment`](backend/src/database/models/Investment.ts) stores one unqualified `yearInvestedAmount`; [`investments.ts`](backend/src/routes/investments.ts) counts it only for the current year and reports zero for past/future years. The year-to-date field can also become stale when a new calendar year begins.
- The investment dashboard labels a line chart “Portfolio Growth Over Time,” but plots invested/current totals by account type from a single summary request. It has no dated valuation series and cannot show growth over time.
- Expense and investment services convert some API failures into empty arrays or zero-valued summaries. Planner loading similarly turns failures into `null`. These fallbacks can make an outage or authorization failure look like a genuinely empty account.
- Chart components create Chart.js instances without destroying them on component teardown. Expense history also subscribes repeatedly to the long-lived `expenses$` stream when history data reloads, without unsubscribing.
- Several edit forms derive the edited record only from an in-memory list and do not present a clear not-found/load-failure state. This is fragile on refresh, delayed loading, or API failure.

### Test and delivery gaps

- Frontend build succeeds, but `npm test -- --watch=false --browsers=ChromeHeadless` currently fails TypeScript compilation: [`app.component.spec.ts`](frontend/src/app/app.component.spec.ts) expects an `AppComponent.title` property that no longer exists.
- Most existing Angular specs only assert that a service/component can be created; they do not exercise business behavior or API boundaries.
- The backend has a TypeScript build script but no test script or backend test suite. There is no Playwright dependency or configured end-to-end suite. The frontend README also notes that no E2E framework is configured.
- The production frontend build succeeds, but reports [`investment-list.component.scss`](frontend/src/app/investments/investment-list/investment-list.component.scss) above its component-style budget (20.18 kB against 16 kB).
- The development build reports Angular's SSR `HttpClient` fetch recommendation. Node v23 also emits the odd-numbered-version warning; document and pin supported LTS versions instead of relying on “Node 18+”.
- The root [`README.md`](README.md) describes JSON-file storage and a source tree that do not match the current MongoDB/Mongoose implementation. Its feature claims also call protected API endpoints out even though the API currently has no authorization.

## Intended roadmap

### Phase 0 — protect user data

1. Define the authentication/session model and central server-side authentication/authorization middleware.
2. Scope expenses, investments, contribution limits, and planner data to the authenticated user. Reject unauthenticated requests and ignore/reject caller-supplied ownership IDs.
3. Remove or secure the user enumeration/debug endpoint.
4. Restrict CORS to configured origins; add login/register throttling, request/input limits, and safe production error responses.
5. Migrate the existing singleton planner and preserve user data with an explicit, tested migration strategy.

**Acceptance:** API integration tests prove unauthenticated access is rejected and a second user cannot read, update, or delete another user's records or planner.

### Phase 1 — correct financial behavior and contracts

1. Specify and type API request/response contracts; reconcile expense `byCategory` shape end-to-end.
2. Centralize currency/locale configuration and consistently present CAD (or make the currency an explicit user setting before supporting multiple currencies).
3. Decide whether monthly income is a two-paycheck budgeting convention or a calendar-month average. Document that choice and use it consistently with `payPeriodsPerYear`.
4. Replace the ambiguous annual contribution field with year-aware contribution records or another explicit year-indexed representation; support correct status for selected years.
5. Change the investment graph to accurately describe its current account-type comparison, or add dated valuations before claiming a time series.
6. Preserve API failures as visible error states rather than showing empty/zero data as success. Add actionable empty, loading, not-found, and retry states to the relevant forms and dashboards.
7. Destroy charts and subscriptions with component lifecycles; avoid duplicate requests and stale update races.
8. Validate API query parameters, identifiers, amount/date boundaries, and malformed JSON consistently. Add pagination/filtering before expense history becomes unbounded.

**Acceptance:** Contract and calculation tests cover empty data, each account/category, year boundaries, invalid input, precision/rounding, and server failures; charts represent only data the API actually provides.

### Phase 2 — meaningful automated testing

1. Repair/remove stale generated smoke specs and make the existing Angular test command pass.
2. Add frontend unit tests for auth state, form validation, service request/response mapping, expense summaries, contribution calculations, and planner calculations.
3. Add backend unit/integration tests for route validation, persistence behavior, error responses, auth, and ownership isolation. Use an isolated test database; tests must not depend on personal or production data.
4. Add Playwright end-to-end coverage for registration/login/logout, protected navigation, expense CRUD/filtering, investment CRUD, contribution-limit editing, and planner edits. Use deterministic fixtures and test-only configuration.
5. Add CI checks for frontend/backend builds, unit/integration tests, Playwright, formatting/linting, and dependency/security review. Keep test credentials and database configuration isolated from production.

**Acceptance:** A clean checkout can run documented checks; CI blocks regressions; E2E tests verify the critical user journeys and cross-user privacy boundaries.

### Phase 3 — product quality and maintainability

- Make dashboard definitions explicit: distinguish portfolio value from net worth, include liabilities only if collected, and label savings rate and pay-period assumptions accurately.
- Improve expense workflows with consistent confirmation dialogs, accessible validation/error feedback, useful filters, and bounded/paginated history.
- Improve investment tracking by distinguishing manually entered balances from transaction/valuation history; avoid implying live market data or performance history when none is stored.
- Review mobile layouts, keyboard/screen-reader access, chart alternatives, and SSR behavior.
- Reduce the investment-list style budget and review initial bundle composition; keep production budgets meaningful.
- Update READMEs and database setup/API documentation to describe the implemented MongoDB architecture, supported Node LTS versions, environment variables, test commands, and security model.

## Test/build baseline observed

- `cd backend && npm run build` — passed.
- `cd frontend && npm run build` — passed; emitted the investment-list component-style budget warning.
- `cd frontend && npm run build -- --configuration development` — passed; emitted the SSR `HttpClient` fetch advisory.
- `cd frontend && npm test -- --watch=false --browsers=ChromeHeadless` — failed before test execution because `app.component.spec.ts` references the removed `title` property.

## Out of scope for this intent

- No application implementation, dependency changes, database migration, deployment changes, or product integrations are included yet.
- No live market-data provider, bank linking, financial advice, or automated transfers are assumed. Any future automation involving real financial accounts requires explicit user consent, provider/security review, and a separate product decision.
