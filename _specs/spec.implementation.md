# Swatchbox V1 Implementation Plan

**Date:** 2026-12-28
**Requirements:** [spec.requirements.md](./spec.requirements.md)
**Status:** Implementation present; release acceptance remains incomplete.

## Summary

Build the v1 shared inventory as a single SvelteKit application, with personal accounts, ratings and private notes, catalog management, images, operational logging, scheduled backups, and ARM64 Docker deployment. Manicures, purchase details, image discovery, HTTPS setup, and guaranteed PWA installation remain deferred.

## Technical Context

- **Application:** SvelteKit, TypeScript, Skeleton UI, and the SvelteKit Node adapter. Use the supported stable releases selected at implementation time; record exact versions in the lockfile.
- **Storage:** SQLite, processed photos, and JSON log files in a Docker-managed persistent volume. A separate mounted directory holds unencrypted backup archives for external off-site copying.
- **Deployment:** One Docker container on Raspberry Pi 5, Linux ARM64. Verify native dependencies and image codecs on the actual target architecture.
- **Validation:** SvelteKit type checking and production build; focused automated tests with Vitest and browser journeys with Playwright; a Pi 5 acceptance run for architecture, image handling, and performance.
- **Security:** Private network or VPN; v1 HTTP is permitted with the documented credential-exposure risk. Protect application data and photos on the server, not just in the UI.
- **Performance:** At least 95 of 100 measured inventory-filter attempts must render results within 3 seconds against 1,000 records on the Pi 5 over a normal private-network connection.

### Planning assumptions and decisions

- The user-approved stack and the requirements' entity descriptions are the available design inputs. This is a new application; no existing source, constitution, topology, or separate design artifacts were found.
- Use an optional, user-entered inventory ID distinct from the generated numeric ID. Treat blank input as absent and enforce uniqueness on non-empty values. Compare inventory IDs exactly; confirm any case-folding policy before changing that behavior.
- Log age and size limits are configurable, defaulting to 14 days and 20 MB. The requirements spec has been updated to reflect this and the inventory-ID clarification.
- Use a maintained SQLite driver and image-processing library that demonstrably work on the selected Node version and ARM64. HEIC support depends on actual codec availability: verify on the Pi; provide an explicit unsupported-format error where unavailable, as REQ-029 permits.
- Preserve SvelteKit's scaffolded TypeScript configuration rather than replacing it with a generic `tsc --init` configuration. Keep strict type checking and use the framework's build and check commands.
- A user-initiated server operation is the logging unit. Route loads and actions must each have one well-defined boundary; internal service calls must not each create another completion entry. Authenticated image reads are application operations; static asset requests are excluded.
- Run one app instance and coordinate all database and image-file mutations with the backup snapshot barrier. Store image blobs immutably, and stage a consistent SQLite snapshot and hard links to the referenced blobs on the data volume while writes are paused; resume writes before archiving. If hard links are unavailable, fail the backup visibly rather than silently extending the write pause. Scheduled backups cannot run while the app is stopped.
- Personal notes are private through app authorization, including admin-mode requests. Live data and unencrypted backups remain accessible to people with filesystem or backup access.
- Proposed file paths below are implementation targets, not claims that files already exist.

## Constitution Check

No constitution document exists in the workspace. Check the proposed choices against the current requirements before implementation; this is not a claim of a constitution gate having passed.

## Applied Guidelines

No listed migration or transformation guideline matches this greenfield SvelteKit project. The TypeScript setup guidance applies, with SvelteKit's generated configuration and build tooling taking precedence.

## Implementation Steps

Each plan item has one or more v1 requirements. All later requirements are explicitly mapped as deferred below.

### Phase 1: Setup and persistence

- **1.1 — Scaffold and deploy:** Initialize SvelteKit/TypeScript and Skeleton, establish build/check/test scripts, and create an ARM64-compatible container with a Docker-managed live-data volume and a separate backup-directory mount. Address REQ-033, REQ-034, REQ-035, REQ-040, REQ-041.
- **1.2 — Data and migrations:** Define SQLite migrations, constraints, persistent IDs, starter data, and typed access for accounts, sessions, catalog, personal notes, classifications, ratings, and image metadata. Address REQ-002, REQ-013, REQ-017, REQ-020, REQ-021, REQ-034, REQ-037, REQ-064, REQ-071.

### Phase 2: Authentication and operational foundations

- **2.1 — Sessions and authorization:** Implement authenticated access, session lifetime and logout, login throttling, and server-side authorization. Address REQ-001, REQ-005, REQ-006.
- **2.2 — Administration and recovery:** Implement bootstrap/recovery commands, account administration, session-specific admin mode, and preservation of inactive identities and ratings. Address REQ-002, REQ-003, REQ-004, REQ-007, REQ-052, REQ-053, REQ-054, REQ-055.
- **2.3 — Operation logging:** Define operation boundaries and structured, redacted completion/debug entries, severity and codes, configurable bounded rotation, and an independent operator-visible failure path. Address REQ-006, REQ-008, REQ-056, REQ-057, REQ-058, REQ-059, REQ-060, REQ-061, REQ-062, REQ-063, REQ-073.

### Phase 3: Shared inventory

- **3.1 — Catalog and taxonomy:** Implement shared brand/polish CRUD, owner-scoped personal notes, unique names and IDs, duplicate warning, tag/type management and referential rules. Address REQ-008, REQ-009, REQ-010, REQ-011, REQ-012, REQ-013, REQ-014, REQ-015, REQ-016, REQ-017, REQ-018, REQ-019, REQ-020, REQ-021, REQ-055, REQ-064, REQ-071.
- **3.2 — Personal ratings:** Implement individual half-star ratings, visibility, editing, and inactive-user rules. Address REQ-007, REQ-022.
- **3.3 — Search and inventory overview:** Implement search, combined filters, overview details, and sorting, including both identifiers and only the signed-in user's personal notes. Address REQ-014, REQ-023, REQ-024, REQ-025, REQ-026, REQ-064, REQ-072.

### Phase 4: Photos and user journeys

- **4.1 — Photo lifecycle:** Implement authenticated image upload and delivery, processing and metadata removal, cover selection, deletion, and failure handling. Address REQ-001, REQ-016, REQ-025, REQ-027, REQ-028, REQ-029, REQ-030, REQ-031, REQ-032, REQ-034.
- **4.2 — Responsive interfaces:** Complete accessible mobile/desktop catalog, personal-note, rating, photo, account, and admin-mode flows with Skeleton. Address REQ-008, REQ-025, REQ-028, REQ-035, REQ-036, REQ-052, REQ-053, REQ-054, REQ-055, REQ-071.
- **4.3 — Scheduled backup and restore:** Coordinate consistent snapshots, publish and rotate three unencrypted archives, log outcomes, and provide offline restore with confirmation. Address REQ-034, REQ-065, REQ-066, REQ-067, REQ-068, REQ-069, REQ-070.

### Phase 5: Acceptance and release

- **5.1 — Validation and operator guidance:** Exercise acceptance scenarios, deployment, backup and offline restore, personal-note privacy, logging, accessibility, and measured Pi performance; document configuration, recovery, backup security, and HTTP risk. Address REQ-001, REQ-004, REQ-006, REQ-033, REQ-034, REQ-035, REQ-036, REQ-040, REQ-041, REQ-056, REQ-057, REQ-058, REQ-059, REQ-060, REQ-061, REQ-062, REQ-063, REQ-065, REQ-066, REQ-067, REQ-068, REQ-069, REQ-070, REQ-071, REQ-072, REQ-073.

## Task Breakdown

Tasks are ordered by prerequisites; do not treat different files as automatically parallel when they depend on earlier contracts or data.

### Phase 1 — Setup and persistence

The checkboxes below preserve the original implementation breakdown and are not a live progress ledger. See [Validation Status](#validation-status) for implemented scope, verified checks, and outstanding acceptance work.

- [ ] T001 [Plan:1.1] Scaffold SvelteKit, TypeScript, Skeleton, Node adapter, and build/check/test scripts in `package.json`, `svelte.config.js`, and `tsconfig.json`; preserve generated SvelteKit conventions.
- [ ] T002 [Plan:1.1] Define the ARM64-compatible image, Docker-managed persistent data volume, separate backup-directory mount, and runtime configuration in `Dockerfile`, `.dockerignore`, and `compose.yaml`.
- [ ] T003 [Plan:1.2] Create migrations in `src/lib/server/db/migrations/` for identities, sessions, brands, types, tags, polishes, personal notes, ratings, and photo metadata; enforce one note per user/polish, referential integrity, unique inventory IDs, and non-reused numeric polish IDs.
- [ ] T004 [Plan:1.2] Implement SQLite initialization, migration execution, transactions, and idempotent starter-type/tag seeding in `src/lib/server/db/index.ts` and `src/lib/server/db/seed.ts`; keep the database in the persistent data volume.
- [ ] T005 [Plan:1.2] Test fresh and repeat initialization, uniqueness, referential constraints, and deletion followed by new numeric ID assignment in `tests/db.test.ts`.

### Phase 2 — Authentication and operational foundations

- [ ] T006 [Plan:2.1] Implement password verification using a maintained authentication library, persistent 30-day idle sessions, logout, failed-login throttling, and session invalidation in `src/lib/server/auth/` and `src/routes/login/+page.server.ts`.
- [ ] T007 [Plan:2.1] Protect application routes and photo endpoints through `src/hooks.server.ts` and `src/routes/(app)/+layout.server.ts`; configure HTTP-compatible session cookies and request protections without assuming HTTPS is present.
- [ ] T008 [Plan:2.2] Implement first-admin bootstrap and command-line recovery in `src/lib/server/auth/bootstrap.ts`, `src/lib/server/auth/recover.ts`, and `scripts/admin.ts`; package a runnable CLI in the production image without requiring an active admin-mode session.
- [ ] T009 [Plan:2.2] Implement account creation, deactivation/replacement, password resets, last-admin protection, and inactive-identity preservation in `src/lib/server/accounts.ts` and `src/routes/(app)/admin/accounts/+page.server.ts`.
- [ ] T010 [Plan:2.2] Implement per-session admin-mode reauthentication, explicit enable/disable, expiry, server-side privilege checks, and state indication in `src/lib/server/auth/admin-mode.ts` and `src/routes/(app)/admin/+page.server.ts`.
- [ ] T011 [Plan:2.2] Test session expiration, account limits as specified, last-admin protection, recovery, failed reauthentication, cross-session isolation, and denied admin actions in `tests/auth.test.ts` and `tests/admin.test.ts`.
- [ ] T012 [Plan:2.3] Define a stable JSON completion-entry schema, action identifiers, levels, application codes, safe exception names, and exclusion of secrets, personal-note text, and raw inventory search terms in `src/lib/server/logging/schema.ts` and `src/lib/server/logging/redact.ts`.
- [ ] T013 [Plan:2.3] Implement a single completion boundary per operation and optional correlated, sanitized debug traces in `src/lib/server/logging/operation.ts`; integrate it into authentication and all subsequent user-initiated handlers, including protected photo reads, without duplicate nested-service entries.
- [ ] T014 [Plan:2.3] Implement file writing, configurable 14-day/20-MB defaults, age/size rotation, and an operator-visible fallback independent of the failing log destination in `src/lib/server/logging/storage.ts`.
- [ ] T015 [Plan:2.3] Test success, warning, error, failed login, debug correlation/redaction including personal notes and raw search terms, rotation, and simulated write failure in `tests/logging.test.ts`.

### Phase 3 — Shared inventory

- [ ] T016 [US1] [Plan:3.1] Implement brand CRUD and case-insensitive uniqueness, deletion restrictions, and selectable duplicate handling in `src/lib/server/catalog/brands.ts` and `src/routes/(app)/brands/+page.server.ts`.
- [ ] T017 [US1] [Plan:3.1] Implement polish creation/edit/deletion, required fields, stable generated ID, optional editable unique inventory ID, duplicate warning with explicit save-anyway, and owner-authorized personal-note operations in `src/lib/server/catalog/polishes.ts`, `src/lib/server/catalog/personal-notes.ts`, and `src/routes/(app)/polishes/`.
- [ ] T018 [US1] [Plan:3.1] Implement product-type and categorized-tag management, uniqueness, deletion/reassignment rules, and polish associations in `src/lib/server/catalog/classifications.ts` and `src/routes/(app)/settings/classifications/+page.server.ts`.
- [ ] T019 [US1] [Plan:3.1] Test duplicate brand/polish handling, optional inventory-ID uniqueness and edits, reference restrictions, ordinary catalog access with admin mode off, and personal-note isolation for both users and administrators in `tests/catalog.test.ts`.
- [ ] T020 [US2] [Plan:3.2] Implement per-person optional ratings from 0.5 through 5 in half-star steps, visibility, owner-only edits, and inactive-user retention/deletion rules in `src/lib/server/catalog/ratings.ts` and `src/routes/(app)/polishes/[id]/+page.server.ts`.
- [ ] T021 [US2] [Plan:3.2] Test independent ratings, clear/update, valid boundaries, and inactive-user/admin restrictions in `tests/ratings.test.ts`.
- [ ] T022 [US1] [Plan:3.3] Implement case-insensitive search of shared fields and only the authenticated user's personal notes, both ID lookups, OR-within/AND-across filtering, overview data, and specified sorts in `src/lib/server/catalog/search.ts` and `src/routes/(app)/+page.server.ts`.
- [ ] T023 [US1] [Plan:3.3] Test search, combined filters, ID lookups, empty results, sorting, and isolation of other users' personal notes from results, counts, and responses in `tests/search.test.ts`.

### Phase 4 — Photos and user journeys

- [ ] T024 [US2] [Plan:4.1] Implement image validation and processing in `src/lib/server/images/process.ts`: per-image 25 MB limit, supported formats, orientation, maximum dimensions, compression, and metadata removal; verify ARM64 HEIC capability rather than assuming it.
- [ ] T025 [US2] [Plan:4.1] Implement authenticated upload and image delivery, immutable image files and persistent metadata, cover replacement, removal, and cleanup/error handling in `src/lib/server/images/store.ts` and `src/routes/(app)/images/[id]/+server.ts`; never expose the image directory as public static files.
- [ ] T026 [US2] [Plan:4.1] Test multi-image upload, unsupported/oversized inputs, metadata/orientation, permissions, cover deletion, and storage-failure consistency in `tests/images.test.ts`.
- [ ] T027 [US1] [Plan:4.2] Build responsive, keyboard-accessible catalog, distinct shared/personal note controls, filter, brand, and classification interfaces in `src/routes/(app)/` and reusable components in `src/lib/components/`.
- [ ] T028 [US2] [Plan:4.2] Build personal rating, mobile camera/library selection, multi-photo, and cover controls in `src/routes/(app)/polishes/[id]/` and `src/lib/components/`.
- [ ] T029 [US3] [Plan:4.2] Build sign-in, account administration, admin-mode toggle/status, and clear denial/error feedback in `src/routes/login/` and `src/routes/(app)/admin/`.
- [ ] T030 [Plan:4.3] Implement a configurable daily scheduler in `src/lib/server/backup/scheduler.ts`, defaulting to 2:00 a.m. server-local time; prevent overlapping runs and record each outcome through the operational logger.
- [ ] T031 [Plan:4.3] Implement a shared mutation barrier and consistent SQLite snapshot plus hard-linked immutable image staging in `src/lib/server/backup/snapshot.ts`; coordinate all database and image writes and resume writes after staging, before archive creation. Report unsupported hard links as a backup failure.
- [ ] T032 [Plan:4.3] Implement unencrypted archive creation, validation, atomic publication, cleanup of incomplete files, and retention of the three most recent successful archives in `src/lib/server/backup/archive.ts`; exclude logs and existing backups.
- [ ] T033 [Plan:4.3] Implement a production-runnable offline restore CLI in `scripts/restore.ts` and `src/lib/server/backup/restore.ts`; validate the archive, reject unsafe paths, and require explicit confirmation before replacing live data.
- [ ] T034 [Plan:4.3] Test consistent concurrent writes, daily scheduling, four successful runs, failed/interrupted publication, retention, archive contents including personal notes, excluded logs, offline restore, and backup logging in `tests/backup.test.ts`.

### Phase 5 — Acceptance and release

- [ ] T035 [Plan:5.1] Add browser journeys for two-user inventory, private-note editing and search isolation including admin mode, ratings, photos, admin-mode authorization, keyboard use, and logging outcomes in `tests/e2e/`.
- [ ] T036 [Plan:5.1] Document build/start, volume and backup-mount permissions, scheduling, archive retention, unencrypted-backup risks, offline restore, initial admin, CLI recovery, logging, ARM64/HEIC checks, and HTTP risk in `README.md`; off-site copying remains external.
- [ ] T037 [Plan:5.1] Run checks, focused tests, production build, and the container on ARM64; record results in `spec.implementation.md`, including HEIC capability and a complete backup/restore test.
- [ ] T038 [Plan:5.1] On the Pi 5, run 100 measured filter attempts against 1,000 records, measure through rendered results over the normal private network, and record the 95th-percentile outcome in `spec.implementation.md`.

## Project Structure

```text
src/
  hooks.server.ts
  lib/components/
  lib/server/{auth,backup,catalog,db,images,logging}/
  routes/login/
  routes/(app)/{admin,brands,images,polishes,settings}/
tests/
  e2e/
Dockerfile
compose.yaml
README.md
```

The Docker-managed data volume contains the SQLite database and associated files, processed photos, and logs; it is not publicly served. A separate mounted directory contains the backup archives.

## Testing Strategy

- **Unit/integration:** Use temporary isolated data roots and SQLite databases; cover constraints, session and admin authorization, personal-note isolation, logging/redaction/rotation, filtering, rating boundaries, and photo failures.
- **Browser:** Exercise both users, responsive layouts, keyboard navigation, uploads, sorting/filtering, and admin-mode transitions. Playwright WebKit is useful coverage but does not replace an iPhone check.
- **Target deployment:** Build and run the actual image on Linux ARM64, verify codecs with real fixtures and iPhone uploads, restart using persistent data, and create and restore a backup using the documented offline command.
- **Backup:** Verify database/photo consistency during concurrent activity, rotation after four successful runs, preservation after failed or interrupted runs, excluded logs, archive validation, and restored data.
- **Performance:** Run T038 on the Pi 5; do not infer acceptance from a development machine. Record sample count, network conditions, timings, and pass/fail.
- **Fallbacks and gaps:** If Docker, ARM64 hardware, a supported HEIC fixture, Playwright, or an iPhone is unavailable, run the applicable local checks and explicitly record each unverified target; do not claim full acceptance.

## Requirement Mapping

The table maps v1 requirements to plan items and expected implementation evidence. REQ-042 through REQ-051 are deferred and do not generate v1 implementation tasks.

| Requirement | Plan items | Planned evidence |
| --- | --- | --- |
| REQ-001 | 2.1, 4.1, 5.1 | `src/hooks.server.ts`, protected image route, `tests/e2e/` |
| REQ-002 | 1.2, 2.2 | Account migration, `src/lib/server/accounts.ts`, `tests/admin.test.ts` |
| REQ-003 | 2.2 | Bootstrap and account administration |
| REQ-004 | 2.2, 5.1 | Recovery command, account administration, `README.md` |
| REQ-005 | 2.1 | Session implementation and `tests/auth.test.ts` |
| REQ-006 | 2.1, 2.3, 5.1 | Login throttling and failed-login completion entry |
| REQ-007 | 2.2, 3.2 | Account and rating services, `tests/ratings.test.ts` |
| REQ-008 | 2.3, 3.1, 4.2 | Catalog authorization, interfaces, operational logs |
| REQ-009 | 3.1 | Brand service and brand routes |
| REQ-010 | 3.1 | Brand uniqueness and `tests/catalog.test.ts` |
| REQ-011 | 3.1 | Brand deletion checks and `tests/catalog.test.ts` |
| REQ-012 | 3.1 | Polish service and routes |
| REQ-013 | 1.2, 3.1 | Polish migration and `tests/db.test.ts` |
| REQ-014 | 3.1, 3.3 | Polish detail and search |
| REQ-015 | 3.1 | Polish duplicate warning and `tests/catalog.test.ts` |
| REQ-016 | 3.1, 4.1 | Polish deletion and photo cleanup |
| REQ-017 | 1.2, 3.1 | Polish schema and catalog service |
| REQ-018 | 3.1 | Classification service and settings routes |
| REQ-019 | 3.1 | Classification service and settings routes |
| REQ-020 | 1.2, 3.1 | Classification schema and service |
| REQ-021 | 1.2, 3.1 | `src/lib/server/db/seed.ts`, `tests/db.test.ts` |
| REQ-022 | 3.2 | Rating service and `tests/ratings.test.ts` |
| REQ-023 | 3.3 | `src/lib/server/catalog/search.ts`, `tests/search.test.ts` |
| REQ-024 | 3.3 | Search filters and `tests/search.test.ts` |
| REQ-025 | 3.3, 4.1, 4.2 | Overview query, image delivery, inventory interface |
| REQ-026 | 3.3 | Search sorting and `tests/search.test.ts` |
| REQ-027 | 4.1 | Image storage and `tests/images.test.ts` |
| REQ-028 | 4.1, 4.2 | Upload processing and photo controls |
| REQ-029 | 4.1 | Image processing and ARM64 codec verification |
| REQ-030 | 4.1 | Image processing and `tests/images.test.ts` |
| REQ-031 | 4.1 | Image storage and `tests/images.test.ts` |
| REQ-032 | 4.1 | Upload failure handling and `tests/images.test.ts` |
| REQ-033 | 1.1, 5.1 | `Dockerfile`, `compose.yaml`, ARM64 verification |
| REQ-034 | 1.1, 1.2, 4.1, 4.3, 5.1 | Docker data volume, backup mount, database, image storage, deployment check |
| REQ-035 | 1.1, 4.2, 5.1 | SvelteKit setup, responsive UI, browser checks |
| REQ-036 | 4.2, 5.1 | Accessible components and keyboard checks |
| REQ-037 | 1.2 | Idempotent seeding and `tests/db.test.ts` |
| REQ-040 | 1.1, 5.1 | `README.md` deployment and HTTP warning |
| REQ-041 | 1.1, 5.1 | Network-dependent app and deployment verification |
| REQ-042 | Deferred | Purchase details excluded from v1 |
| REQ-043 | Deferred | Purchase currency excluded from v1 |
| REQ-044 | Deferred | Manicure ownership excluded from v1 |
| REQ-045 | Deferred | Manicure fields excluded from v1 |
| REQ-046 | Deferred | Manicure polish associations excluded from v1 |
| REQ-047 | Deferred | Manicure history snapshots excluded from v1 |
| REQ-048 | Deferred | Manicure browsing excluded from v1 |
| REQ-049 | Deferred | Manicure photos excluded from v1 |
| REQ-050 | Deferred | Automatic image discovery excluded from v1 |
| REQ-051 | Deferred | HTTPS setup and guaranteed PWA installation excluded from v1 |
| REQ-052 | 2.2, 4.2 | Admin-mode service, toggle, `tests/admin.test.ts` |
| REQ-053 | 2.2, 4.2 | Session-scoped admin mode and status |
| REQ-054 | 2.2, 4.2 | Server authorization, account UI, `tests/admin.test.ts` |
| REQ-055 | 2.2, 3.1, 4.2 | Catalog authorization and `tests/catalog.test.ts` |
| REQ-056 | 2.3, 5.1 | Operation boundary and `tests/logging.test.ts` |
| REQ-057 | 2.3, 5.1 | Log schema and `tests/logging.test.ts` |
| REQ-058 | 2.3, 5.1 | Log levels/codes and `tests/logging.test.ts` |
| REQ-059 | 2.3, 5.1 | Debug trace handling and `tests/logging.test.ts` |
| REQ-060 | 2.3, 5.1 | Log redaction and `tests/logging.test.ts` |
| REQ-061 | 2.3, 5.1 | Log rotation/configuration and `tests/logging.test.ts` |
| REQ-062 | 2.3, 5.1 | Logging failure fallback and `tests/logging.test.ts` |
| REQ-063 | 2.3, 5.1 | Log correlation and `tests/logging.test.ts` |
| REQ-064 | 1.2, 3.1, 3.3 | Polish schema, edit flow, and ID lookup |
| REQ-065 | 4.3, 5.1 | Scheduler, `tests/backup.test.ts`, `README.md` |
| REQ-066 | 4.3, 5.1 | Snapshot/archive services and backup tests |
| REQ-067 | 4.3, 5.1 | Archive publication, retention, and backup tests |
| REQ-068 | 4.3, 5.1 | Restore CLI, backup tests, and `README.md` |
| REQ-069 | 4.3, 5.1 | Backup scheduler, operational logs, and backup tests |
| REQ-070 | 4.3, 5.1 | Archive service and `README.md` security warning |
| REQ-071 | 1.2, 3.1, 4.2, 5.1 | Personal-note schema, owner-scoped service, controls, and privacy tests |
| REQ-072 | 3.3, 5.1 | Owner-scoped search and search-isolation tests |
| REQ-073 | 2.3, 5.1 | Log redaction and privacy tests |

## Validation Status

### Verified locally

- Implemented the SvelteKit application, SQLite persistence, authentication and authorization, shared catalog, owner-scoped ratings and private notes, photo handling, logging, administration, manual backup/restore, and daily backup scheduling with request/backup write coordination.
- `npm run check` passed with zero errors and warnings under Node 22.22.2.
- `npm test` passed: 6 test files, 11 tests, including scheduler-time calculation, request-barrier serialization, and backup/restore.
- `npm run build` succeeded. The generated SvelteKit root emits deprecation notices during build.
- Authenticated HTTP smoke check passed with a disposable temporary administrator: sign-in, inventory rendering, Admin Mode, and a manual verified backup through the reentrant request barrier. Temporary credentials and data were removed.

### Outstanding acceptance work

- Authenticated browser journeys were not run because the Playwright Chromium binary is unavailable.
- Docker and Raspberry Pi 5 / ARM64 runtime verification, including HEIC codec capability, remain outstanding.
- The 1,000-record, 100-attempt Pi performance measurement remains outstanding.
- Actual scheduled execution timing, backup failures, retention under production load, and backup/restore on the target deployment still need acceptance testing.
