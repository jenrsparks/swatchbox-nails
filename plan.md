# Implementation Plan: Bulk Import Inventory

**Date**: 2027-01-01 | **Spec**: [spec.requirements.md](_specs/spec.requirements.md), user feature request

## Summary

Add an administrator-only bulk inventory import under `/admin`. The import page will explain the CSV format, accept a CSV through `FileUploader`, persist each product row independently, continue after row failures, expose live processing counts, and display final successes, warnings, and errors. Unknown collections are created automatically; unknown brands, nail-care types, and tags are treated as row errors.

## Technical Context

- **Language/Version**: SvelteKit 2, Svelte 5, TypeScript 5.7, Node.js 22
- **Primary Dependencies**: Skeleton Svelte, better-sqlite3, existing `FileUploader`; add a maintained CSV parser dependency if no parser is already present.
- **Storage**: SQLite tables for import jobs and row outcomes, plus existing brand, collection, polish, nail-care type, and tag tables.
- **Testing**: Vitest with focused server/database/component tests and SvelteKit check/build.
- **Target Platform**: Server-rendered SvelteKit application in Docker on ARM64.
- **Performance Goals**: Small households should be able to import hundreds of rows; UI status should remain responsive and database writes should remain one-record-at-a-time.
- **Constraints**: Admin Mode required; imports must survive browser and network interruptions; individual row failures must not cancel later rows; no CSV contents or personal data may be written to operational logs.

## Constitution Check

- No constitution document exists. The plan follows existing authentication, admin-mode, SQLite, mutation-barrier, and operational-logging conventions.

## Applied Guidelines

- No migration/transformation guideline matches this greenfield SvelteKit feature.
- Reuse existing SvelteKit server actions, `requireAdmin`, `withMutationBarrier`, and `writeCompletion` patterns.
- Keep task and implementation code in existing repository structure; do not introduce a separate import framework.

## Resolved Decisions

- Import fields match the product form: `name`, `brand`, `type`, `nail_care_type`, `inventory_id`, `product_url`, `collection`, `color`, `finish`, `effect`, and `notes`.
- Existing references are required for brands, nail-care types, and tags. Missing collections are created in the import transaction.
- Matching `brand` plus `name` is skipped with a warning.
- Duplicate supplied inventory IDs are row errors.
- Processing continues server-side after browser disconnects and resumes unfinished jobs after restart.

## Implementation Steps

### Phase 1: Setup and CSV contract

#### 1.1: CSV format and parser
- **Requirements**: REQ-012, REQ-018, REQ-019, REQ-064, REQ-074
- **Description**: Define a strict header contract and parser behavior for quoted fields, commas, quotes, multiline fields, blank optional values, and type/classification values. Required fields are `name`, `brand`, and `type`; `nail_care_type` is required only for `nail_care`. `color`, `finish`, and `effect` may contain pipe-separated tag names.

#### 1.2: Import instructions and page
- **Requirements**: REQ-035, REQ-036, REQ-052, REQ-053, REQ-054
- **Description**: Add the Bulk Import Inventory section to the admin page or a dedicated `/admin/inventory-import` route. Include the exact headers, required/optional fields, accepted values, tag separator, duplicate behavior, collection auto-create behavior, and a downloadable example CSV if practical.

### Phase 2: Persistence and processing

#### 2.1: Persistent import-job data
- **Requirements**: REQ-034, REQ-064
- **Description**: Add import job and row-result tables or equivalent persisted structures. Store job status, total/current counts, success/error/warning counts, filename, actor, timestamps, and row-numbered outcome records.

#### 2.2: Independent row transactions
- **Requirements**: REQ-012, REQ-013, REQ-015, REQ-018, REQ-019, REQ-020, REQ-064, REQ-074
- **Description**: Process each parsed row in its own database transaction. Validate required fields and references; find or create the named collection; skip brand/name duplicates with a warning; reject duplicate inventory IDs; create the product, collection membership, and tags on success.

#### 2.3: Interrupt-safe server processing
- **Requirements**: REQ-034, REQ-056, REQ-062
- **Description**: Record a pending job before processing. Run row work server-side, independent of the browser request, and recover unfinished jobs after restart. Coordinate writes with `withMutationBarrier`; retain all already committed rows when interrupted.

#### 2.4: Operational result logging
- **Requirements**: REQ-056, REQ-057, REQ-058, REQ-059, REQ-060, REQ-062, REQ-063, REQ-073
- **Description**: Emit one completion entry for job completion or failure, including stable counts and codes but not CSV contents or personal-note text. Surface logging failures separately from processing results.

### Phase 3: Status and user experience

#### 3.1: Live progress and counters
- **Requirements**: REQ-035, REQ-036, REQ-056
- **Description**: Add a status view showing record position, total records, successes, warnings, and errors. Poll persisted job status, and allow a returning user to resume viewing an in-progress or completed job.

#### 3.2: Completion summary
- **Requirements**: REQ-058, REQ-062
- **Description**: Display final success, warning, and error counts. List row-numbered warning and error details, including field and reason. Keep parsing and database failures visible without exposing credentials or raw records in logs.

### Phase 4: Authorization and validation

#### 4.1: Admin authorization
- **Requirements**: REQ-052, REQ-053, REQ-054
- **Description**: Require an authenticated administrator with Admin Mode enabled for upload and status/result endpoints. Hide or disable controls when Admin Mode is off and deny direct server requests.

#### 4.2: Focused tests
- **Requirements**: REQ-012, REQ-015, REQ-064, REQ-074, REQ-052, REQ-054, REQ-056
- **Description**: Cover valid imports, malformed headers and values, unknown and existing references, collection creation, duplicate products, duplicate inventory IDs, partial failures, browser disconnect simulation, restart recovery, and Admin Mode authorization.

## Project Structure

```text
src/routes/(app)/admin/
  +page.server.ts
  +page.svelte
  inventory-import/
    +page.server.ts
    +page.svelte
src/lib/components/
  FileUploader.svelte
src/lib/server/
  bulk-import/
    csv.ts
    importer.ts
    jobs.ts
  db/index.ts
tests/
  bulk-import.test.ts
```

## Task Breakdown

### Phase 1 — Setup

- [ ] T001 [Plan:1.1] Inspect existing package dependencies and add a maintained CSV parser if needed in `package.json` and `package-lock.json`.
- [ ] T002 [Plan:1.1] Implement CSV header parsing and row validation helpers in `src/lib/server/bulk-import/csv.ts`.
- [ ] T003 [Plan:1.2] Add Bulk Import Inventory navigation and instructions to `src/routes/(app)/admin/+page.svelte` or `src/routes/(app)/admin/inventory-import/+page.svelte`.

### Phase 2 — Foundational persistence

- [ ] T004 [Plan:2.1] Add import job and row-outcome tables with indexes and migration behavior in `src/lib/server/db/index.ts`.
- [ ] T005 [Plan:2.1] Implement job creation, status updates, count updates, and row-result insertion in `src/lib/server/bulk-import/jobs.ts`.
- [ ] T006 [Plan:2.2] Implement existing brand, type, tag, and collection reference resolution in `src/lib/server/bulk-import/importer.ts`.
- [ ] T007 [Plan:2.2] Implement collection lookup and on-demand creation in `src/lib/server/bulk-import/importer.ts`.
- [ ] T008 [Plan:2.2] Implement independent row transactions for product, collection, and tag persistence in `src/lib/server/bulk-import/importer.ts`.
- [ ] T009 [Plan:2.2] Implement duplicate brand/name skips and inventory-ID duplicate errors in `src/lib/server/bulk-import/importer.ts`.
- [ ] T010 [Plan:2.3] Start processing outside the browser request lifecycle and retain progress in SQLite in `src/lib/server/bulk-import/importer.ts`.
- [ ] T011 [Plan:2.3] Resume unfinished import jobs on server startup in `src/lib/server/bulk-import/importer.ts`.
- [ ] T012 [Plan:2.3] Wrap each row transaction with `withMutationBarrier` in `src/lib/server/bulk-import/importer.ts`.
- [ ] T013 [Plan:2.4] Add batch completion and redacted operational logging in `src/lib/server/bulk-import/importer.ts`.

### Phase 3 — User flow

- [ ] T014 [P] [US1] [Plan:1.2,4.1] Adapt `src/lib/components/FileUploader.svelte` for CSV file selection and CSV-specific rejection messages.
- [ ] T015 [US1] [Plan:1.2,4.1] Implement upload/start-job server action in `src/routes/(app)/admin/inventory-import/+page.server.ts`.
- [ ] T016 [US1] [Plan:3.1] Implement persisted status load/polling in `src/routes/(app)/admin/inventory-import/+page.server.ts`.
- [ ] T017 [US1] [Plan:3.1,3.2] Render instructions, live counters, and completion results in `src/routes/(app)/admin/inventory-import/+page.svelte`.
- [ ] T018 [US1] [Plan:4.1] Enforce and test Admin Mode checks for upload and status endpoints.

### Phase 4 — Validation

- [ ] T019 [P] [Plan:4.2] Add parser and row-validation tests in `tests/bulk-import.test.ts`.
- [ ] T020 [P] [Plan:4.2] Add database transaction tests for success, duplicate, collection creation, and mixed failures in `tests/bulk-import.test.ts`.
- [ ] T021 [P] [Plan:4.2] Add interruption/restart recovery tests in `tests/bulk-import.test.ts`.
- [ ] T022 [P] [Plan:4.1,4.2] Add Admin Mode authorization tests in `tests/bulk-import.test.ts`.
- [ ] T023 [Plan:1.1,4.2] Run `npm run check`, `npm test`, and `npm run build`.

## Requirement Mapping

| REQ ID | Description | Plan Items | Implementation Evidence |
|--------|-------------|------------|--------------------------|
| REQ-001 | Authentication required | 4.1 | import route actions and server loads |
| REQ-012 | Product fields and required/optional values | 1.1,2.2 | CSV contract and importer transaction |
| REQ-013 | Permanent numeric product IDs | 2.2 | existing AUTOINCREMENT insert |
| REQ-015 | Duplicate brand/name warning, save allowed | 2.2 | duplicate skip warning policy |
| REQ-018 | Product and nail-care type rules | 1.1,2.2 | type and nail-care reference validation |
| REQ-019 | Reusable tags | 1.1,2.2 | existing tag reference resolution |
| REQ-020 | Case-insensitive names | 2.2 | existing/case-insensitive reference lookups |
| REQ-034 | Persistent live data | 2.1,2.3 | import job tables in SQLite |
| REQ-035 | Responsive UI | 1.2,3.1,3.2 | import page and status UI |
| REQ-036 | Accessible controls | 1.2,3.1,3.2 | labeled file upload, progress, and summary |
| REQ-052 | Admin Mode session gating | 1.2,4.1 | server authorization checks |
| REQ-053 | Admin Mode session scope | 4.1 | existing session/admin-mode behavior |
| REQ-054 | Administrator actions require Admin Mode | 1.2,4.1 | upload/status action guards |
| REQ-056 | One completion entry per operation | 2.4 | batch completion logging |
| REQ-057 | Completion entry context | 2.4 | actor, counts, job/action fields |
| REQ-058 | Success/warning/error outcomes and codes | 2.4,3.2 | outcomes, stable codes, readable messages |
| REQ-059 | Stack traces only in debug | 2.4 | no stack traces in completion entries |
| REQ-060 | Secrets excluded from logs | 2.4 | no CSV contents or secrets logged |
| REQ-062 | Logging failure surfaced | 2.4,3.2 | separate result/logging failure handling |
| REQ-063 | Correlated completion/debug entries | 2.4 | existing correlation ID mechanism |
| REQ-064 | Inventory ID uniqueness and editing | 1.1,2.2 | inventory-ID validation and persisted product field |
| REQ-073 | No personal-note or search text in logs | 2.4 | row/result logging excludes such text |
| REQ-074 | Separate polish/nail-care behavior | 1.1,2.2 | existing product type and route behavior |
