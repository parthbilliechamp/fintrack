# FinTrack Improvement Plan

**Status:** Implementation in progress; see checked items and remaining release gates below  
**Source specification:** [SPEC.md](./SPEC.md)  
**Parent intent:** [INTENT.md](./INTENT.md)  
**Scope:** Work breakdown, implementation tracking, and verification status.

## Current verification and remaining work

Verified locally: backend TypeScript build and 6 backend integration tests; frontend build/prerender and 19 unit tests; 1 Playwright registration/contribution/session journey. The frontend build still reports the investment-list stylesheet over budget (20.18 KB vs 16 KB).

The plan is not complete. Remaining work includes bounded expense pagination; consistent visible loading/error/empty states and API validation across all screens; broader expense, investment, planner, and cross-user E2E coverage; accessibility/mobile checks; stylesheet-budget cleanup; dependency vulnerability review; and migration/release approvals. No production migration or deployment has been performed.

## Principles

- Deliver security and privacy controls before feature enhancements.
- Add or update focused tests with each behavior change; do not postpone all tests to the end.
- Keep frontend, backend, API contracts, and data migrations in sync.
- Do not run destructive or production data migrations without approval, verified backups, and a rollback procedure.
- Keep all automated test data isolated from developer and production databases.
- Treat the open decisions in the specification as gates, not assumptions.

## Phase 0 — decisions, baseline, and foundations

### 0.1 Resolve implementation-blocking decisions

- [ ] Confirm frontend/API deployment domains and session-cookie/CSRF requirements.
- [x] Defer ownership and migration of the current global financial plan until the owner is approved.
- [x] Exclude unverified legacy `yearInvestedAmount` from annual contribution totals; do not invent history.
- [x] Use biweekly × 26 ÷ 12 for calendar-month averages.
- [x] Confirm CAD-only scope.
- [x] Select integer cents for persistence and dollar values for API DTOs.
- [x] Select GitHub Actions and isolated MongoDB test environments.

**Depends on:** Product/maintainer input.  
**Exit:** Decisions are recorded in the spec or an associated ADR; ambiguous migrations and calculations have approved rules.

### 0.2 Establish a repeatable baseline

- [x] Record Node 20 LTS and npm requirements consistent with Angular 19.
- [x] Add clean-install commands for frontend and backend to CI.
- [x] Repair the stale Angular app spec so the frontend test command compiles.
- [x] Verify backend build, frontend build, frontend unit tests, and Playwright E2E locally.
- [x] Isolate test configuration from production data and guard E2E database names.

**Depends on:** None.  
**Exit:** Backend build and frontend build/test commands are reproducible from a clean checkout; no production secrets are needed.

### 0.3 Add backend test foundation

- [x] Add Vitest and Supertest backend tests.
- [x] Provision isolated MongoDB using `mongodb-memory-server` for backend tests and E2E.
- [x] Add test setup/teardown and safeguards against non-test database URIs.
- [ ] Add baseline tests for health, error response format, and one representative route.

**Depends on:** 0.1 CI/test database decision.  
**Exit:** Backend tests run locally and in CI without developer or production data.

## Phase 1 — secure identity and data ownership

### 1.1 Define and implement server-side authentication

- [x] Specify and implement session lifecycle, cookie settings, CSRF defense, and logout invalidation.
- [x] Implement registration/login/session/logout behavior and sanitized user responses.
- [x] Normalize email and handle duplicate-registration conflicts.
- [x] Add login/register abuse throttling and request-size limits.
- [x] Add frontend session restoration and server-side logout; do not trust local user data as authentication.
- [x] Clear user-scoped in-memory data on logout.

**Depends on:** 0.1 session/deployment decision; 0.3 test foundation.  
**Exit:** Unit/integration tests cover valid/invalid credentials, session restore, logout, duplicate registration, and throttling behavior.

### 1.2 Enforce authorization across private APIs

- [x] Add reusable backend authentication middleware.
- [x] Derive ownership from authenticated request context, not URL-supplied user IDs.
- [x] Update expense, investment, contribution, and planner endpoints for authenticated identity.
- [x] Remove the public user-list/debug endpoint.
- [x] Restrict CORS to configured frontend origins and configure credential handling.
- [x] Standardize core authentication, not-found, validation, and conflict responses.
- [x] Redact secrets and financial payloads from request/error logs.

**Depends on:** 1.1.  
**Exit:** For each resource, tests prove unauthenticated requests fail and user A cannot read, update, or delete user B's data. Attempts do not reveal another user's record contents.

### 1.3 Convert planner storage to user scope

- [x] Implement an owner-keyed planner model with stable row IDs.
- [x] Scope default plan creation to the authenticated user.
- [ ] Implement and test migration dry-run/report behavior, backup, owner mapping, duplicate handling, and rollback.
- [ ] Migrate only after the legacy plan owner and treatment are explicitly approved.

**Depends on:** 0.1 planner ownership decision; 1.2 ownership enforcement.  
**Exit:** Planner operations are isolated per user; migration verification proves row counts and settings are preserved for the approved owner.

## Phase 2 — API contracts and financial correctness

### 2.1 Establish shared API contracts and validation

- [ ] Define request/response DTOs and one stable error envelope.
- [ ] Add runtime validation for bodies, query parameters, identifiers, enums, amounts, dates, and string lengths.
- [ ] Document API routes and response schemas.
- [ ] Add contract tests for valid, invalid, empty, and boundary cases.

**Depends on:** 1.2 route identity shape.  
**Exit:** Runtime payloads match frontend/backend types; malformed requests receive documented errors with no internal details.

### 2.2 Fix expenses and analytics

- [ ] Align `byCategory` response and frontend type; return a stable empty-summary shape.
- [x] Define date-only and timezone handling; test month/year boundary filters.
- [ ] Add bounded server-side pagination and filtering; update list/history UI and pagination state.
- [ ] Ensure outage, empty, loading, and not-found states are distinguishable.
- [x] Add API and frontend tests for ownership, summary, aggregates, and date handling.

**Depends on:** 2.1.  
**Exit:** Expense dashboard category summary renders correctly; filters and pagination are deterministic; failed loads never appear as valid empty data.

### 2.3 Make contribution usage year-aware

- [x] Add a contribution record model keyed by owner, account type, and calendar year, with explicit contribution date and amount.
- [x] Add validated create/query operations and indexes.
- [x] Update contribution-status calculation and UI to report limit, used, remaining, and over-limit state for the requested year.
- [x] Prevent duplicate writes from blur/Enter UI events; display pending and failed persistence states.
- [ ] Implement only the approved legacy-field mapping; report migrated, skipped, and unverified values.
- [x] Test year-specific, empty, and invalid contribution scenarios.

**Depends on:** 0.1 contribution migration decision; 2.1.  
**Exit:** Annual status is derived from records for the selected year; no historical totals are fabricated.

### 2.4 Standardize money, currency, and period calculations

- [x] Implement integer-cent persistence and a dry-run-by-default migration script.
- [x] Centralize CAD currency formatting and remove unintended USD formatting.
- [x] Implement calendar-month averages as biweekly × 26 ÷ 12.
- [x] Correct the misleading net-worth and time-series-growth labels.
- [x] Add tests for cent persistence and key contribution calculations.

**Depends on:** 0.1 currency, precision, and monthly-income decisions.  
**Exit:** Monetary displays and calculations are consistent; labels do not overstate what the stored data represents.

### 2.5 Correct investment presentation

- [x] Rename the account-type chart as a current comparison; do not claim time-series growth.
- [x] Type summary and account-type responses.
- [ ] Cover zero-invested, zero-value, loss, and allocation edge cases.
- [ ] Do not add “growth over time” claims without persisted dated valuations and corresponding tests.

**Depends on:** 2.1; can proceed in parallel with 2.2 and 2.3.  
**Exit:** Labels and chart data match the API's actual time granularity.

## Phase 3 — frontend reliability and usability

### 3.1 Make data states and form workflows reliable

- [ ] Remove success-shaped empty/zero/null fallbacks for API failures.
- [ ] Add explicit loading, retryable error, successful empty, and missing-record states.
- [ ] Make edit views load records reliably after refresh; surface missing IDs instead of silently leaving blank forms.
- [ ] Prevent duplicate submissions and preserve server validation messages.
- [ ] Replace native browser confirms/alerts with accessible application dialogs and notifications.
- [ ] Test all affected states with mocked HTTP responses.

**Depends on:** 2.1 shared error contract; individual feature endpoint changes.  
**Exit:** Users can distinguish saved data, empty data, and failed requests in each core workflow.

### 3.2 Fix lifecycle, SSR, and loading behavior

- [x] Dispose Chart.js instances when investment and expense chart components are destroyed or reloaded.
- [x] Remove the repeated expense-history data subscription on reload.
- [ ] Prevent stale/out-of-order requests from overwriting newer filter selections.
- [x] Guard browser-only APIs and chart setup from SSR execution.
- [ ] Enable SSR-compatible `HttpClient` fetch support or document a verified exception.
- [x] Verify frontend build and SSR prerender after chart/date changes.

**Depends on:** 3.1; may run alongside data-model work.  
**Exit:** No duplicate subscriptions/charts or stale data after repeated navigation/filtering; SSR remains successful.

### 3.3 Accessibility and responsive behavior

- [ ] Review all core workflows at mobile widths.
- [ ] Provide keyboard access, visible focus, form labels/errors, and accessible dialog behavior.
- [ ] Provide text/table alternatives or summaries for charts.
- [ ] Check contrast and screen-reader names for icon-only controls.
- [ ] Add Playwright checks for desktop/mobile layout and keyboard navigation.

**Depends on:** Core UI changes in 3.1–3.2.  
**Exit:** Critical workflows are operable without a pointer and remain usable at narrow viewport sizes.

## Phase 4 — automated end-to-end coverage and CI

### 4.1 Add Playwright journeys

- [x] Configure Playwright to start frontend/backend against an isolated test database.
- [x] Add isolated test data and teardown.
- [x] Cover registration, contribution entry, session restore, and logout.
- [ ] Cover expense CRUD/filter/summary, investment CRUD/summary, contribution limits/status, and planner row CRUD.
- [ ] Add cross-user authorization checks that attempt identifier substitution and direct API access.
- [ ] Capture useful browser/server logs and traces on failure without leaking secrets or real financial data.

**Depends on:** 1.1–1.3 for auth and ownership; 2.2–2.5 for stable financial contracts; 3.1 for reliable UI behavior.  
**Exit:** Required user journeys pass repeatedly against isolated state without external services.

### 4.2 Wire CI quality gates

- [x] Add frontend/backend build and unit/integration test jobs.
- [x] Add Playwright job with isolated MongoDB service and test-only configuration.
- [ ] Add formatting/lint/type checks and dependency/security review appropriate to the selected CI provider.
- [ ] Ensure pull-request checks fail on test, build, or budget regression.
- [ ] Document local equivalents of CI commands.

**Depends on:** 0.1 CI decision; 0.2; 0.3; 4.1.  
**Exit:** Clean checkout passes all required checks; CI never connects to production or developer data.

## Phase 5 — performance, migration release, and documentation

### 5.1 Resolve performance/build warnings

- [ ] Reduce `investment-list.component.scss` below its configured style budget or revise the budget with measured justification. Current build exceeds the 16 KB budget by 4.18 KB.
- [ ] Review production initial/lazy bundle composition and keep configured budgets actionable.
- [ ] Verify Angular SSR/prerender output and supported Node LTS in CI.

**Depends on:** 3.2; 4.2.  
**Exit:** Production build passes configured budgets and supported-runtime checks without unexplained warnings.

### 5.2 Update operational and product documentation

- [ ] Correct root README's storage, structure, API-security, and feature descriptions.
- [x] Document environment variables, supported Node LTS, MongoDB setup, authentication, and migration procedure.
- [x] Document unit, integration, E2E, and CI commands.
- [ ] Document product limitations: no live market data, bank linking, transaction ledger, or advice unless subsequently implemented.

**Depends on:** Feature and operational behavior being implemented.  
**Exit:** Documentation reflects shipped behavior and clean-checkout setup.

### 5.3 Production migration and release

- [ ] Take and verify a production backup.
- [ ] Run migration dry-run and review ownership mapping and contribution-value treatment.
- [ ] Obtain explicit approval for the production migration window.
- [ ] Apply migration with rollback plan and verify counts, ownership boundaries, and representative calculations.
- [ ] Run smoke tests and monitor safe operational logs after deployment.

**Depends on:** All security/data phases; approved decisions; migration rehearsal; release approval.  
**Exit:** No cross-user exposure; migrated records are verified; rollback path remains available until release acceptance.

## Dependency summary

```text
Decision gates + baseline
  ├── Backend test foundation
  └── Authentication/session
        └── API ownership enforcement
              ├── User-scoped planner + approved migration
              ├── API contracts/validation
              │     ├── Expenses and analytics
              │     ├── Year-aware contributions + approved mapping
              │     └── Investment presentation
              └── Frontend session/data services
                    └── UI states, lifecycle, accessibility
                          └── Playwright journeys
                                └── CI and release gates
                                      └── Production migration/release
```

Work on test scaffolding, documentation corrections, and component lifecycle fixes may proceed independently where they do not depend on unfinished API behavior. Do not start production migrations or deploy new private routes before authorization tests pass.

## Cross-cutting definition of done

- [ ] Relevant unit and integration tests are added and pass.
- [ ] API and frontend types/validation/documentation agree.
- [ ] Authentication and ownership are verified server-side for private data.
- [ ] Loading, empty, missing, and error states are tested distinctly.
- [ ] Migration changes have backup, dry-run/report, verification, and rollback plans.
- [ ] No secrets, real user records, or production endpoints are used in automated tests.
- [ ] Production build, supported Node runtime, and configured budgets pass.
- [ ] README and operational instructions describe the delivered behavior.

