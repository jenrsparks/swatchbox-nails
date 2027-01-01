# Swatchbox Specification

**Status:** Agreed requirements; ready for implementation planning
**Date:** 2026-12-28
**Planned repository slug:** `swatchbox-nails`

## Scope Baseline

Swatchbox is a shared inventory of nail polish and related products for a household of two people. Each person has a distinct login, personal ratings, and private polish notes. The first release is a responsive website; manicure logging, purchase details, and automatic image discovery are later features, not v1 requirements.

The requirements below were established through the household's requirements interview. Priorities identify v1 user journeys, not separate releases.

### V1 boundaries

- One shared catalog, without per-person polish ownership, individual-bottle records, or quantity tracking.
- No manicure logging, purchase details, or automatic image discovery yet.
- No wishlist, barcode scanning, label printing, spreadsheet import or export, shopping integrations, bulk editing, or dedicated catalog edit history.
- A network connection is required to view and edit data. Guaranteed installation as a PWA and HTTPS setup are deferred.
- Live data is kept in a Docker-managed persistent volume. The app creates scheduled backup archives on a separate mounted directory; off-site copying remains external.

## User Scenarios & Testing

### 1. Manage the shared inventory (P1)

Either person can create brands and polishes, organize them, and find them later.

**Acceptance scenarios:**

1. **Given** a brand exists, **when** a signed-in user creates a polish with its name and brand, **then** the polish appears in the shared inventory with a unique ID.
2. **Given** both people use the app, **when** either changes a shared brand or polish, **then** the other sees the updated record.
3. **Given** a matching brand and polish name already exist, **when** a user adds another matching polish, **then** the app warns about the possible duplicate but permits saving.
4. **Given** an inventory with tagged products, **when** a user searches and applies filters, **then** only matching products are shown.
5. **Given** two users have personal notes on the same polish, **when** either user views or edits the polish, **then** they can access only their own personal note; the shared note remains visible to both.
6. **Given** a word appears only in one person's personal note, **when** the other person searches for that word, **then** that note does not cause the polish to appear in the results.

### 2. Add photos and personal ratings (P1)

Both people can document the shared collection visually and rate each polish independently.

**Acceptance scenarios:**

1. **Given** a polish, **when** a user uploads supported photos and chooses a cover, **then** the photos are stored in compressed form and the chosen cover appears in the inventory.
2. **Given** the two people rate the same polish, **when** either views it, **then** both ratings are visible and attributed to their respective people.
3. **Given** an invalid or oversized image, or insufficient storage, **when** a user attempts an upload, **then** the app reports the failure and does not leave a broken photo record.

### 3. Manage access and recover data (P1)

The household can maintain its accounts and restore app data from a scheduled backup.

**Acceptance scenarios:**

1. **Given** an administrator is signed in with admin mode enabled, **when** they create the second active household account, **then** that person can sign in with their own identity.
2. **Given** an account is replaced by an administrator in admin mode, **when** the former account is deactivated, **then** its ratings remain visible under the former person's identity and do not transfer to the replacement.
3. **Given** a valid app-created backup, **when** an operator restores it using the documented offline command and explicitly confirms replacement of live data, **then** the saved accounts, inventory, ratings, settings, and images are available when the app starts.
4. **Given** admin mode is off, **when** an administrator enters their password and explicitly enables it, **then** administrator-only actions become available for that session.
5. **Given** admin mode is off, **when** anyone attempts an administrator-only action, **then** the app denies it while allowing ordinary catalog actions according to the user's permissions.
6. **Given** admin mode is on, **when** it is toggled off, the user logs out, or the session expires, **then** administrator-only actions are no longer available in that session.
7. **Given** a scheduled backup completes, **when** the operator inspects the backup directory, **then** it contains the three most recent successful backup archives at most.
8. **Given** a backup attempt fails, **when** the attempt ends, **then** the previous successful backups remain available and the failure is recorded in the operational log.

### 4. Inspect application events (P1)

The household can inspect operation outcomes and diagnose warnings and errors without exposing credentials.

**Acceptance scenarios:**

1. **Given** logging is available, **when** a user-initiated operation completes, **then** exactly one completion entry records its outcome and relevant context.
2. **Given** a failed operation with an exception, **when** its completion is logged, **then** the error entry includes its code, message, and exception name when applicable, but no stack trace. A separately correlated stack trace may be logged only at debug level.
3. **Given** a failed login attempt, **when** it is logged, **then** the entry identifies the attempt without recording the attempted password or a password-derived hash.
4. **Given** a completion entry cannot be written, **when** the operation completes, **then** the logging failure is surfaced to the operator.

### Edge cases

- Deleting a brand with associated polishes is blocked until those polishes are reassigned or deleted.
- Deleting a tag removes its associations; an in-use nail care type cannot be deleted until its products are reassigned.
- Deleting a polish requires confirmation and permanently removes its photos and ratings; recovery depends on backups.
- Removing the cover photo selects another remaining photo; if none remain, the polish has no cover.
- Restoring an older backup can lose subsequent changes and IDs. IDs assigned after that backup can be reused after the restore.
- A failed image upload must not leave a broken photo record, and a user must receive an explanation.
- A failed or interrupted backup must not replace a successful archive with a partial file or delete the previous successful backups.
- A scheduled backup cannot run while the app is stopped; off-site copying remains the operator's responsibility.

## Requirements

Unless explicitly marked **Later**, each requirement is in scope for v1.

### Accounts and access

- **REQ-001:** The app MUST require authentication to access inventory data and photos, and provide logout.
- **REQ-002:** The app MUST support at least two active accounts. Active accounts may be administrators. Fewer than two accounts may be active during setup or replacement. The last active administrator cannot be deactivated.
- **REQ-003:** The initial administrator MUST be established during deployment. An administrator in admin mode MUST be able to create the second account; public registration is not required.
- **REQ-004:** An administrator in admin mode MUST be able to reset another account's password. The deployment documentation MUST provide a command-line recovery procedure when neither account can be accessed, without requiring email.
- **REQ-005:** A signed-in session MUST survive browser restarts and expire after 30 days of inactivity; users MUST be able to log out.
- **REQ-006:** The app MUST provide protection against repeated failed login attempts as well as logging the failed event.
- **REQ-007:** Replacing or deactivating an account MUST preserve the former person's identity and attribution for their existing ratings and, when implemented, manicure history. Active users can view but cannot edit a former person's ratings. Administrators in admin mode can delete those ratings and manicures.
- **REQ-008:** Both active users MUST be able to view and edit shared catalog records. Attribution of individual ratings and future manicures is required; a dedicated catalog edit history is not. Operational logging is governed by REQ-056 through REQ-063.
- **REQ-052:** Admin mode MUST be off when a session begins. An administrator MUST explicitly enable it by re-entering their password and MUST be able to toggle it off. A failed password check MUST leave admin mode off and show an error.
- **REQ-053:** Admin mode MUST apply only to the current session and turn off on logout or session expiry. The app MUST visibly indicate when admin mode is on.
- **REQ-054:** Creating, deactivating, or replacing accounts, resetting another account's password, and deleting former users' ratings or manicures MUST require an administrator with admin mode enabled. These actions MUST be hidden or disabled when admin mode is off, and attempts to invoke them MUST be denied.
- **REQ-055:** Ordinary shared catalog editing and deletion MUST remain available according to the user's permissions without enabling admin mode. Command-line account recovery remains available as described in REQ-004.

### Brands and polish records

- **REQ-009:** Either user MUST be able to create and edit brands. A brand requires a name and may have a website.
- **REQ-010:** Brand names MUST be unique regardless of capitalization. A user attempting to add a duplicate MUST be warned and able to select the existing brand.
- **REQ-011:** A brand with associated polishes MUST NOT be deleted until those polishes are reassigned or deleted.
- **REQ-012:** Either user MUST be able to create and edit a product entry with a required name, brand, and type (Polish or Nail Care), and optional shared notes, tags, and photos. A Nail Care product MUST also have a nail care type; a polish MUST NOT have one. The name may contain a shade name or number.
- **REQ-074:** Polishes and Nail Care Products MUST have separate list, add, detail, and edit views under their own addresses. Changing a product's type on edit MUST move it to the other view while preserving its ID, inventory ID, tags, ratings, notes, photos, and collection memberships. Requirements below that mention a polish apply to both kinds unless stated otherwise.
- **REQ-013:** Each new polish MUST receive a permanent, automatically assigned sequential numeric ID starting at 1. IDs MUST NOT be reused during normal operation, including after deletion. Restoring an older backup can cause IDs assigned after that backup to be reused.
- **REQ-014:** The ID and inventory ID, when present, MUST be visible in polish details and searchable.
- **REQ-015:** When a new polish has the same brand and name as an existing polish, the app MUST warn of the possible duplicate but allow the user to save it.
- **REQ-016:** Either user MUST be able to permanently delete a polish after confirmation. Deletion removes that polish's photos and ratings.
- **REQ-017:** A polish is one shared inventory entry. V1 MUST NOT require ownership, individual-bottle records, or quantity tracking.
- **REQ-064:** A polish MAY have a user-entered inventory ID. Inventory IDs MUST be unique when provided, and users MUST be able to change or remove them.
- **REQ-071:** Each user MUST be able to create, edit, and clear their own optional personal note on each polish, separate from the shared note. The app MUST prevent other users, including administrators, from viewing or modifying that personal note through its interface or application endpoints. Deleting the polish also deletes its personal notes.

### Types, tags, and ratings

- **REQ-018:** The product type is fixed: Polish or Nail Care. Nail care types MUST initially include top coat, base coat, strengthener, and ridge filler. Either user MUST be able to add and rename nail care types; a nail care type in use cannot be deleted until its products are reassigned.
- **REQ-019:** Either user MUST be able to manage reusable color tags. Polishes have a magnetic boolean, multiple inclusion types, optional single opacity, and multiple effects. Administrators in admin mode manage the designation choices; either user may assign them. Choices in use cannot be deleted.
- **REQ-020:** Nail care type names and designation choice names MUST be unique regardless of capitalization. Designation names are unique across categories and `magnetic` is reserved.
- **REQ-021:** The initial tags MUST include:
  - Colors: black, white, gray, red, orange, yellow, green, blue, purple, pink, brown, nude, and clear.
  - Inclusion types: flaky, glitter, shimmer.
  - Opacity: opaque, semi-opaque, translucent, transparent.
  - Effects: thermal, solar, glow in the dark.
  - Existing finish/effect names are preserved for review. Existing polishes are flagged for review; obvious matches are prepopulated and conflicting opacities left unspecified. Users explicitly mark a polish reviewed or reopen it.
- **REQ-022:** Each active user MUST be able to set, change, or clear their own optional rating for a polish, from one half star to 5 stars in half-star increments. Both users MUST be able to see the attributed ratings.

### Inventory discovery

- **REQ-023:** The inventory MUST support case-insensitive partial-text search across polish names, brand names, and shared notes, as well as an inventory ID lookup.
- **REQ-024:** The inventory MUST support combinable filters for brand and colors, polish designation and review filters in the Polish view, and nail care type in the Nail Care Products view. Designation filters include empty values. Options reflect products in the current view. Multiple selections within one category match any selected value; different categories must all match.
- **REQ-025:** The inventory overview MUST show each polish's cover image when available, name, brand, nail care type (Nail Care Products view only), and attributed ratings.
- **REQ-026:** Users MUST be able to sort the inventory by name, brand, date added, or either active person's rating.
- **REQ-072:** Inventory search MUST also match the signed-in user's own personal notes, using case-insensitive partial text. Another user's personal notes MUST NOT affect search results or result counts and MUST NOT be included in responses.

### Images

- **REQ-027:** A polish MUST support multiple user-uploaded images, a user-selected cover, and image removal. There is no fixed per-polish image-count limit; available storage still applies.
- **REQ-028:** Users MUST be able to select photos from an iPhone's camera or photo library and image files on desktop using the device's normal picker.
- **REQ-029:** Uploads MUST support common phone image formats, including iPhone HEIC where available, and accept images up to 25 MB each.
- **REQ-030:** Before persistent storage, uploaded images MUST be compressed and limited to 2,048 pixels on their longest edge. Correct orientation MUST be retained, unnecessary embedded metadata including location MUST be removed, and the original file MUST NOT be kept.
- **REQ-031:** If the cover is removed, another remaining image MUST become the cover; if no images remain, the polish has no cover.
- **REQ-032:** Unsupported or oversized images, insufficient storage, and other upload failures MUST produce a clear error without saving a broken photo record.

### Deployment, usability, and persistence

- **REQ-033:** The app MUST run in Docker on the household's Raspberry Pi 5 using 64-bit ARM, alongside other containerized services.
- **REQ-034:** Live persistent app data, including accounts, inventory, ratings, settings, images, and operational logs, MUST be stored in a Docker-managed persistent volume that survives container replacement. Backup archives MUST be written to a separate mounted directory for the household's off-site backup process.
- **REQ-035:** The app MUST be usable on mobile, desktop, and laptop browsers and adapt its layout to the screen size.
- **REQ-036:** V1 MUST provide keyboard navigation, readable text and contrast, and controls labeled for screen readers.
- **REQ-037:** A new installation MUST contain the starter types and tags, but no example brands or polishes.
- **REQ-040:** Deployment documentation MUST state that HTTP exposes passwords and data to parties able to observe network traffic. V1 is intended for a trusted home network or secured VPN; trusted HTTPS and guaranteed PWA installation are deferred.
- **REQ-041:** A network connection to the app MUST be required for viewing and editing data in v1; offline data access and synchronization are not required.

### Backup and restore

- **REQ-065:** While the app is running, it MUST schedule one backup daily at a configurable time, defaulting to 2:00 a.m. in the server's local time zone.
- **REQ-066:** Each successful backup MUST be a single self-contained archive containing a consistent snapshot of the data needed to restore accounts, settings, inventory, personal notes, ratings, and images. Operational logs and previous backup archives MUST be excluded. The app MAY briefly pause changes to capture a consistent database-and-image snapshot; reads SHOULD remain available where practical.
- **REQ-067:** Backup archives MUST be saved as separate files in the backup mount. The app MUST retain the three most recent successful backups, including when a later attempt fails. It MUST publish a completed archive atomically and MUST NOT delete an earlier successful backup until the new archive is complete and verified.
- **REQ-068:** The app MUST provide a documented offline command-line restore from a selected archive. Restore MUST validate the archive and require explicit confirmation before replacing live data.
- **REQ-069:** Each scheduled backup attempt MUST record its success or failure in the operational logs, including a clear failure reason where applicable. Log-write failures MUST be surfaced as described in REQ-062.
- **REQ-070:** Backup archives MUST be unencrypted. Deployment documentation MUST warn that they contain sensitive household data and that access control and off-site protection are the operator's responsibility.

### Operational logging

- **REQ-056:** For every completed user-initiated application operation, including reads, writes, login attempts, and failures, the app MUST emit exactly one completion log entry when logging is available. Individual interface clicks and static-file requests are not separate operations for this requirement.
- **REQ-057:** Each completion entry MUST include a timestamp, outcome, action, actor identity when authenticated, and relevant available identifiers. For unauthenticated operations, it MUST identify the actor as unauthenticated and include any safely available identifier, such as the account identifier supplied for a login attempt.
- **REQ-058:** Successful operations without warnings MUST log at info level, successful operations with warnings at warning level, and failed operations at error level even if they also have warnings. Warning and error entries MUST include relevant readable messages and stable application-defined codes. An error involving an exception MUST include the exception name when applicable.
- **REQ-059:** Stack traces MUST appear only in debug-level messages, never in completion entries at info, warning, or error level. An operation MAY produce one additional debug entry with a stack trace when applicable; that entry MUST be correlated with its completion entry. Debug logging MUST be configurable and off by default.
- **REQ-060:** Logs, including debug entries, MUST NOT contain passwords, attempted passwords, password-derived hashes, session secrets, or other sensitive data. This applies to messages and stack traces.
- **REQ-061:** Logs MUST be stored in the app's persistent data volume. They MUST rotate automatically according to configurable age and total-size limits, defaulting to 14 days and 20 MB; whichever configured limit is reached first applies, and the oldest entries are removed first.
- **REQ-062:** If a completion entry cannot be written, the app MUST surface the logging failure to the operator rather than silently claiming logging succeeded. It MUST report the operation's actual outcome separately from the logging failure.
- **REQ-063:** Completion entries and optional debug entries for the same operation MUST share an identifier so they can be correlated.
- **REQ-073:** Operational logs, including debug entries, MUST NOT contain personal-note text or raw inventory search terms.

### Later: purchase details

- **REQ-042:** A shared polish entry SHOULD support one optional set of purchase details: purchase date, source vendor, price, and whether it was gifted. Individual purchases or bottles are not tracked.
- **REQ-043:** Purchase prices SHOULD use a configurable default currency, initially USD. Changing that default affects new entries only; existing amounts and currencies remain unchanged, with no automatic conversion.

### Later: manicure logging

- **REQ-044:** A manicure MUST belong to one person. Both active users can view it, but only its owner can edit it. Former users' manicure history remains visible and attributed to them; its deletion by an administrator is governed by REQ-007 and REQ-054.
- **REQ-045:** A manicure MUST have an application date and may have a removal date, optional notes, an optional 1-to-5-star half-step rating, and multiple photos. A removal date cannot precede the application date.
- **REQ-046:** A manicure MUST be associated with at least one polish and MAY record the order in which polishes were applied.
- **REQ-047:** Linked manicures MUST display a polish's current name and brand while it exists. If it is deleted, the manicure MUST retain its last name and brand without retaining that polish's own photos or ratings; the manicure and its photos remain.
- **REQ-048:** Users MUST be able to browse manicures by date and filter them by person and polish.
- **REQ-049:** Manicure photos MUST follow the same upload, compression, size, metadata-removal, and storage rules as polish photos.

### Later: image discovery and installation

- **REQ-050:** Automatic image discovery SHOULD use a suitable free external provider when available. It MUST present candidates for user review and download and store only selected images, subject to the image rules above. Manual upload remains available if lookup fails or no suitable free provider is available.
- **REQ-051:** Trusted HTTPS and guaranteed PWA installation are deferred. V1 is a responsive website and does not promise home-screen installation.

### Key Entities

- **Account:** An active or inactive household identity; active accounts may have administrator privileges.
- **Brand:** A uniquely named brand with an optional website and associated polishes.
- **Polish:** A shared product entry with a sequential ID, an inventory ID, name, brand, type (Polish or Nail Care), a nail care type for Nail Care only, optional shared notes, tags, photos, and personal ratings. Nail care products share this entity.
- **Personal note:** An optional note belonging to one user and one polish, private from other users through the app.
- **Nail care type and tag:** Reusable user-managed classifications; color tags are separate from administrator-managed polish designations.
- **Rating:** One person's optional rating of a polish, attributed to that person.
- **Photo:** A compressed, stored image associated with a polish or, later, a manicure; a polish may designate one as its cover.
- **Manicure (later):** A person's dated record with one or more polish associations, optional notes, rating, and photos.
- **Purchase details (later):** An optional set of purchase information attached to a shared polish entry.

## Success Criteria

- **SC-001:** Two distinct active users can sign in, access the same inventory, and give the same polish independently visible ratings.
- **SC-002:** With 1,000 polish records on the Pi 5 over a normal private-network connection, at least 95% of tested inventory-filter attempts display results within 3 seconds.
- **SC-003:** A user can create a polish, find it by ID, inventory ID, and filters, upload multiple photos, select a cover, and retrieve the same data after signing out and back in.
- **SC-004:** An app-created backup can be restored using the documented offline command, recovering the saved accounts, inventory, personal notes, ratings, settings, and images.
- **SC-005:** The principal inventory and photo workflows are usable on an iPhone and a desktop or laptop browser, including keyboard navigation and labeled controls.
- **SC-006:** Tests of a successful operation, an operation with a warning, a failed operation, and a failed login each produce one completion entry with the required level and context. Exception traces appear only in correlated debug entries, and logs contain no credentials.
- **SC-007:** Log rotation enforces a configurable period and size, defaulting to 14-day and 20 MB limits, and a simulated log-write failure is surfaced to the operator.
- **SC-008:** Logs follow a structured JSON data format, including timestamps and severity levels. Fields should be consistent and machine-readable. Log error codes should be static; only messages should have event-specific text.
- **SC-009:** A daily backup produces one complete archive on the backup mount; after four successful runs, only the three most recent successful archives remain. A failed run preserves those archives and is logged.
- **SC-010:** Two users can maintain separate personal notes on the same polish; neither can read, modify, or search for the other's note through the app, even in admin mode.

## Planning Notes

- Skeleton is a preferred UI framework, not a requirement; the implementation plan should select an appropriate modern responsive front end.
- Free image-discovery providers may impose limits or be unavailable. No unlimited free service is assumed.
- The 1,000-polish and several-thousand-photo figures are planning targets, not hard data limits.
- Personal-note privacy applies within the app. Live storage and unencrypted backup archives remain accessible to people with the relevant filesystem or off-site backup access.
