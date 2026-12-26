# FinTrack Application Improvement Specification

**Status:** Implementation in progress; release acceptance criteria remain open  
**Source:** [INTENT.md](./INTENT.md)  
**Scope:** Requirements and acceptance criteria for improving the existing Angular, Express, and MongoDB application. This document does not authorize or include implementation changes.

## 1. Purpose

Deliver a secure, correct, maintainable personal-finance application with tested core workflows. Protect financial and identity data first; correct calculations and API contracts next; then expand automated coverage and usability. Do not imply bank connectivity, live market prices, investment advice, or historical portfolio performance unless those capabilities are implemented and supported by stored data.

## 2. Current system context

- Frontend: Angular 19, Angular Material, RxJS, Chart.js, Angular SSR.
- Backend: Express 4, TypeScript, Mongoose, MongoDB.
- Current financial features: authentication UI, expenses and expense analytics, investment account tracking, annual contribution limits, and one global budget planner.
- Verification now includes backend Vitest/Supertest integration tests, Angular unit tests, a Playwright contribution/session journey, and GitHub Actions CI configuration. Further feature-level E2E coverage and several requirements below remain incomplete.

## 3. Requirements

### 3.1 Identity, authentication, and authorization

**AUTH-01 — Server-verified identity.** The backend shall establish identity after successful registration/login and verify it for every private API request. Client route guards are navigation UX only and shall not be treated as authorization.

**AUTH-02 — Safe session handling.** Authentication credentials shall not be persisted as bearer tokens in browser local storage. Use a server-validated session in a Secure, HttpOnly, SameSite cookie where deployment topology permits; protect state-changing requests from CSRF. Cookie flags and allowed origins shall be configurable appropriately for local development and production.

**AUTH-03 — Session lifecycle.** Provide a way for the frontend to restore the current session on reload and to log out server-side. Logout shall invalidate the session, clear the cookie, and clear in-memory user-specific data.

**AUTH-04 — Ownership.** Private routes shall derive the owner from authenticated server-side identity, never from a trusted `userId` supplied by the browser. Attempts to access another user's records shall not disclose their existence or contents.

**AUTH-05 — Account data.** Registration shall normalize email consistently, enforce documented password policy, handle duplicate registration races with a conflict response, and never return or log password hashes or plaintext credentials.

**AUTH-06 — User enumeration.** Remove `GET /api/auth/users` from production. Any administrative user listing must require a separate authorized role and must not expose credentials.

**AUTH-07 — Abuse controls.** Apply configurable throttling to login and registration, reasonable request-body limits, and safe handling of malformed/oversized requests.

### 3.2 API conventions and validation

**API-01 — Ownership-free paths.** Private API routes shall no longer accept a user ID as an ownership selector. The frontend and backend shall use the authenticated identity consistently.

**API-02 — Typed contracts.** Define explicit request and response DTOs for authentication, expenses, investments, contribution limits/status, and planner operations. Keep TypeScript types aligned with runtime validation and document the API contract.

**API-03 — Consistent errors.** Return a stable JSON error shape with a machine-readable code and safe human-readable message. Do not leak stack traces, database messages, secrets, or implementation details in production. Preserve actionable errors in the frontend rather than replacing them with empty success-shaped data.

**API-04 — Input validation.** Validate request body shape, required fields, string lengths, enum values, numeric bounds, date formats, query parameters, identifiers, and unsupported fields at the server boundary. Return 400 for invalid input, 401 for missing/invalid authentication, 403 where access is explicitly forbidden, 404 for unavailable records, and 409 for uniqueness conflicts.

**API-05 — Pagination.** Expense history shall support bounded server-side pagination and filtering by date range/category. Responses shall include enough metadata for the UI to indicate continuation and totals without downloading the user's complete history.

**API-06 — Logging.** Logs shall support request correlation while excluding passwords, cookies, authorization headers, full financial payloads, and unnecessary personal data. Production logs shall be structured and use a configurable level.

### 3.3 Expenses

**EXP-01 — CRUD and ownership.** Authenticated users can create, view, edit, and delete only their own expenses. Create/update validation must be equivalent between frontend and backend.

**EXP-02 — Amount and date rules.** Expense amount must be a finite positive monetary value with documented precision. Dates shall be parsed and filtered consistently across UTC, server timezone, and browser timezone; date-only inputs shall not shift to the previous/next day.

**EXP-03 — Summary contract.** Expense summary `byCategory` shall have one documented shape and match the frontend interface. The recommended shape is an array of `{ category, total, count, percentage }` records. Empty results shall return zero totals and an empty array in this same shape.

**EXP-04 — Analytics.** Monthly and category aggregates shall honor validated year/month filters and the user's own records. Month indexing and date-range inclusivity shall be documented and covered at year boundaries.

**EXP-05 — UI states.** List, edit, dashboard, and history views shall distinguish loading, successful empty results, missing records, and request failures. A failed request must not be presented as “no expenses.”

**EXP-06 — Chart lifecycle.** Chart instances and subscriptions shall be disposed when views are destroyed or reloaded. Changing year/filter shall not create duplicate subscriptions or leave stale chart data visible.

### 3.4 Investments and contribution tracking

**INV-01 — Account CRUD.** Authenticated users can create, view, edit, and delete only their own accounts. Amounts must be finite, non-negative, and validated consistently. Account type shall use a single shared allowed-value definition.

**INV-02 — Summary.** Portfolio totals and account-type breakdowns shall be computed from the user's accounts and have typed, stable response contracts. A zero invested amount shall not produce `NaN` or infinity in growth percentages.

**INV-03 — Performance presentation.** Until dated valuation history exists, portfolio visuals shall be labeled as a current account-type comparison, not growth over time. If time-series performance is later introduced, each point must derive from persisted, dated valuations and clearly identify manual versus externally sourced values.

**CON-01 — Year-aware contributions.** Contribution usage shall be attributable to an explicit account type and calendar year. Replace the unqualified `yearInvestedAmount` as the source of truth with year-specific contribution records or an equivalent year-indexed model.

**CON-02 — Contribution status.** For a requested year, status shall calculate `used` from that year's records, find that year's limit, and return documented `limit`, `used`, `remaining`, and over-limit state. Past/future years shall not silently report zero merely because the current-year field is unavailable.

**CON-03 — Limit uniqueness.** There shall be at most one limit per user, year, and eligible account type. Duplicate create/update conflicts shall be surfaced without losing the previously saved value.

**CON-04 — Editing UX.** Limit changes shall not issue duplicate writes from blur/Enter events. Show saving and failure states; do not treat a locally changed value as persisted until the API confirms it.

**CON-05 — Legacy contribution migration.** Preserve existing account balances and contribution values. Since historical years cannot be reconstructed from an unqualified current-year amount, migration shall not fabricate historical records; it shall apply an explicitly approved mapping and report the treatment.

### 3.5 Budget planner

**PLAN-01 — Private planner data.** Planner data shall be user-scoped. A user's plan must not be visible or mutable by another user.

**PLAN-02 — Planner operations.** Support reading/updating plan settings and adding/updating/deleting rows in salary, monthly investment, ETF allocation, and monthly expense sections. Validate section names, row identifiers, labels/tickers, amounts, percentages, and optional metadata at runtime.

**PLAN-03 — Stable row identity.** Every planner row shall have a persistent unique identifier suitable for update/delete. Updates and deletes shall affect only the selected user's plan and section.

**PLAN-04 — Consistent financial math.** Use one documented conversion policy for biweekly and monthly amounts, based on the configured number of pay periods per year where calendar-month averages are shown. Avoid silently mixing a two-paycheck budget month with a calendar-month average.

**PLAN-05 — Cash-flow definitions.** Clearly distinguish tracked portfolio value from net worth; do not label portfolio assets alone as net worth. Define the source data and formula for savings rate. Until income, expenses, and savings/investment flows can be reconciled to a defined period, label the displayed value as a cash-flow estimate rather than a verified savings rate.

**PLAN-06 — Planner migration.** Back up the existing global plan before migration. Do not copy the existing plan to every account or assign it to an arbitrary user. Resolve ownership and seed/default behavior before executing a production migration.

### 3.6 Frontend behavior and accessibility

**UI-01 — Currency.** Use CAD and a consistent locale by default across expenses, investments, dashboards, and planner views. Centralize formatting. If multi-currency is added, currency must be explicit data and conversions must not be implied without exchange-rate provenance.

**UI-02 — Error and empty states.** Display actionable error feedback and retry where safe. Empty states shall only appear after successful requests. Avoid silent fallback values that look like valid financial data.

**UI-03 — Forms.** Create/edit forms shall handle pending submission, server validation errors, missing records, and navigation without duplicate writes. Replace browser-native alerts/confirms with accessible application dialogs/snackbars.

**UI-04 — Responsive and accessible.** Core workflows shall be usable on narrow mobile viewports and by keyboard and screen-reader users. Provide labels, focus handling, visible validation, accessible chart summaries or tables, and sufficient contrast.

**UI-05 — SSR safety.** Browser-only APIs and chart initialization shall not execute during server rendering. Keep the frontend build/prerender functional and resolve or explicitly document SSR HTTP-client configuration warnings.

### 3.7 Storage, migration, and documentation

**DATA-01 — Monetary precision.** Define a consistent persistence/API precision strategy for money and rounding; prevent binary floating-point artifacts from changing displayed or aggregated balances. Any storage-format change requires a reversible or backed-up migration.

**DATA-02 — Data migration safety.** Migration scripts shall be repeatable or explicitly guarded, report inserted/skipped/failed records, avoid destructive replacement without confirmation, and have tests for partial failure and reruns.

**DOC-01 — Documentation accuracy.** Root and component READMEs shall describe the actual MongoDB/Mongoose architecture, API authorization, supported Node LTS range, environment configuration, database setup, test commands, and known limitations.

## 4. API shape target

The following is the intended direction, not a guarantee of final route naming. The implementation may retain route names only if identity always comes from authenticated server context.

| Area | Target operations |
|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/session`, `POST /api/auth/logout` |
| Expenses | `GET/POST /api/expenses`, `GET/PUT/DELETE /api/expenses/:id`, summary/aggregate routes under `/api/expenses` |
| Investments | `GET/POST /api/investments`, `GET/PUT/DELETE /api/investments/:id`, typed summary and account-type aggregate routes |
| Contributions | Limit CRUD and year-specific status under `/api/contribution-limits`; year-aware contribution recording/query operations |
| Planner | `GET /api/financial-plan`, settings update, and section row operations under the authenticated user's plan |
| Health | Keep `/api/health` for liveness; do not expose database credentials or private deployment data |

All private operations require valid authentication. Request and response schemas shall be documented and exercised by contract/integration tests.

## 5. Data model and migration expectations

- **User:** normalized unique email, password hash, display name, timestamps; session secrets or credentials never serialized in normal user responses.
- **Expense:** owner, category, details, date, amount, timestamps; indexes support owner/date and owner/category queries.
- **Investment account:** owner, account name/type, invested amount, current value, timestamps. Legacy annual contribution field is deprecated as the annual status source.
- **Contribution record:** owner, eligible account type, calendar year, contribution amount, contribution date, and optional description/reference. Index by owner/year/account type.
- **Contribution limit:** owner, year, eligible account type, limit; unique owner/year/account-type constraint.
- **Financial plan:** owner and the existing sections/settings, with stable row IDs and owner uniqueness.

Migration shall include a pre-migration backup, dry-run/report mode where practical, duplicate handling, and verification counts. The treatment of the global plan and unqualified annual contributions is a release-blocking decision; do not infer missing ownership or historical contribution data.

## 6. Verification strategy

### Frontend unit tests

Use the existing Angular test runner initially. Repair the stale app spec and add behavior-focused tests for:

- Auth session restoration, logout, and authenticated route behavior.
- Form validation, duplicate-submit prevention, and surfaced API failures.
- Expense summary response mapping and date/month filtering.
- Currency and pay-period conversions.
- Contribution status display, year boundaries, over-limit values, and failed writes.
- Planner add/edit/delete flows and derived totals.
- Chart/subscription cleanup when components are destroyed or reloaded.

### Backend tests

Add a TypeScript-compatible test runner (recommended: Vitest) and HTTP integration testing (recommended: Supertest). Use an isolated disposable MongoDB instance or isolated test container; never connect tests to developer or production data.

Cover:

- Registration/login/session/logout and invalid credentials.
- Rejection of unauthenticated private requests.
- Cross-user read/update/delete isolation for every private resource.
- Validation boundaries, malformed payloads, duplicate limits, invalid IDs, and stable error shapes.
- Expense aggregation filters and response shape.
- Investment summary edge cases and contribution calculations across years.
- Planner row ownership, section validation, and CRUD behavior.
- Migration repeatability and preservation of legacy data.

### Playwright end-to-end tests

Use Playwright against a locally started frontend/backend with deterministic test data and a test-only database. Required journeys:

1. Register, restore session after reload, log out, and verify protected routes redirect.
2. Create, filter, edit, and delete an expense; verify totals and category summary.
3. Create/edit/delete an investment and verify the current account-type summary.
4. Set contribution limits and verify year-specific used/remaining/over-limit values.
5. Add/edit/delete planner rows and verify derived cash-flow figures.
6. Verify user A cannot access user B's API data or planner by changing identifiers or URLs.
7. Exercise key workflows at desktop and mobile viewport sizes and check basic keyboard navigation.

Tests shall use stable selectors, avoid real external services, and capture useful browser/server diagnostics on failure without recording secrets or financial fixture data in public artifacts.

## 7. Delivery phases and exit criteria

### Phase 0 — security foundation

Implement server-side authentication, ownership enforcement, user-scoped planner storage, removal of user enumeration, CORS restrictions, abuse controls, and a reviewed migration plan.

**Exit:** Backend integration tests prove unauthenticated and cross-user access is denied for every private resource. Production data migration has an approved owner mapping and backup/rollback procedure.

### Phase 1 — financial correctness

Fix expense contract, currency consistency, period/date semantics, year-aware contributions, chart claims, API failure states, lifecycle cleanup, validation, and pagination.

**Exit:** Calculation/contract tests cover edge cases and year boundaries; the UI never presents failed data loads as valid empty balances; financial labels match underlying data.

### Phase 2 — test automation and CI

Repair existing Angular test compilation; add focused frontend/backend tests and Playwright journeys; wire checks into the repository's CI.

**Exit:** A clean checkout can run documented builds and tests without production credentials or data; failures block merges.

### Phase 3 — accessibility, performance, and documentation

Improve responsive/accessibility behavior, resolve the stylesheet budget warning, review bundle budgets and SSR behavior, and update operational documentation.

**Exit:** Production build passes configured budgets; key UI workflows meet the agreed accessibility baseline; setup and test instructions match the implementation.

## 8. Release-level acceptance criteria

The improvement effort is complete only when:

1. All private API operations enforce identity and ownership server-side.
2. The global planner no longer leaks or shares one user's data with other users.
3. Expense summary types and runtime payloads agree, and all financial UI uses a consistent currency and documented calculation policy.
4. Contribution usage is year-specific and historical values are not fabricated during migration.
5. User-visible financial summaries distinguish current tracked assets from net worth and do not imply unrecorded performance history.
6. Unit, backend integration, and Playwright suites pass in CI with isolated fixtures.
7. API errors, empty results, and loading states are distinct and understandable.
8. Production build and documented setup work from a clean checkout using a supported Node LTS version.
9. Database migrations are backed up, reviewed, repeatable or safely guarded, and verified.
10. Documentation accurately describes implemented features, limitations, and security controls.

## 9. Decisions recorded and remaining gates

The following implementation decisions have been recorded:

1. Use cookie-backed server sessions with CSRF protection.
2. Keep the legacy global planner unassigned until its owner and migration are approved.
3. Exclude unverified `yearInvestedAmount` values from annual contribution totals; do not fabricate historical contribution records.
4. Show calendar-month averages as biweekly amounts multiplied by 26 and divided by 12.
5. Keep the current product CAD-only.
6. Store monetary values as integer cents and expose dollar-denominated API values.
7. Use GitHub Actions and isolated disposable MongoDB databases for CI and E2E tests.

Before release, configure the real frontend origin and production cookie/CORS settings, obtain approval for legacy planner ownership and any migration, and verify a production backup and rollback procedure. The included migration has not been run against production.

## 10. Non-goals

- No bank linking, account aggregation, market-price feeds, investment recommendations, tax advice, or financial transactions.
- No automated transfers or other real-money actions.
- No framework migration or broad UI redesign unless needed to meet a requirement above.
- No destructive migration, production database modification, or production credential use without explicit approval and a verified backup.
