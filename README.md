# Swatchbox

Swatchbox is a responsive shared nail-polish inventory for a household. It stores a shared catalog, individual half-star ratings, private per-user notes, processed photos, and structured operational logs in SQLite and a Docker-managed data volume.

The interface uses Skeleton UI's stock Vintage theme, including multi-select filter popovers and keyboard-accessible tag chips and ratings.

## Run locally

Requires Node.js 22.22.2 or newer and npm.

```sh
npm ci
npm run dev
```

The app starts with no sample accounts, brands, or polishes. Create the first administrator from a terminal:

```sh
ADMIN_PASSWORD='a-long-unique-password' npm run admin -- bootstrap jen
```

Create a second account from **Admin & Users** after enabling Admin Mode. Passwords must be at least 12 characters. If no account can sign in, reset an account from the host:

```sh
ADMIN_PASSWORD='a-new-long-unique-password' npm run admin -- reset jen
```

The CLI invalidates the reset account's active sessions. Keep these environment values out of shell history and deployment logs. Set `DATA_DIR` to the persistent application-data directory before running a production server.

## Docker deployment

The Compose file builds a 64-bit ARM-compatible Node image, exposes the app on port 3000 by default, uses a Docker-managed `swatchbox-data` volume for the database, processed photos, and logs, and mounts `./backups` separately at `/backups`.

```sh
mkdir -p backups
docker compose up -d --build
```

Open `http://localhost:3000`. To access the app from other devices or through HTTPS, set `ORIGIN` in a `.env` file to the exact public URL (for example, `ORIGIN=http://swatchbox.local:3000`) and use that same URL on every device. Include the port when it is not the default for the protocol. After changing it, run `docker compose up -d`. If `PORT` is changed without setting `ORIGIN`, the localhost default uses that port.

Create the initial account within the running image:

```sh
printf 'Password: '
read -rs ADMIN_PASSWORD
printf '\n'
export ADMIN_PASSWORD
docker compose exec -e ADMIN_PASSWORD swatchbox npm run admin -- bootstrap jen
unset ADMIN_PASSWORD
```

The password is not echoed; use at least 12 characters. If already inside the container, set `ADMIN_PASSWORD` there and run `npm run admin -- bootstrap jen`.

The server must be reachable over the household network or a secured VPN. **HTTP exposes passwords and inventory data to anyone able to observe network traffic.** Put the service behind trusted HTTPS if it will be used outside a protected network. The app requires a network connection; guaranteed PWA installation is not provided.

## Data and operations

- `DATA_DIR` defaults to `./data`; the SQLite database, processed images, and logs are stored there.
- `BACKUP_DIR` defaults to `./backups`. Verified backups run daily at `BACKUP_TIME` (24-hour server-local `HH:MM`, default `02:00`) and the admin screen can start one manually. The app keeps the three most recent verified archives.
- Backups contain the SQLite snapshot and processed photos, are unencrypted, and are written to the separate backup mount. Protect that directory and arrange off-site copying yourself.
- Stop the app before an offline restore. Review the selected archive, then explicitly confirm replacement:

  ```sh
  RESTORE_CONFIRM=YES npm run restore -- ./backups/swatchbox-backup-....tar.gz
  ```
- Logs are newline-delimited structured JSON, with 14-day / 20 MB default age and size limits (`LOG_MAX_AGE_DAYS`, `LOG_MAX_SIZE_MB`). `LOG_DEBUG` defaults to `false`.
- Admin Mode starts off for every session and requires the signed-in administrator's password. Account operations remain server-authorized.
- Administrators can bulk-import inventory from **Admin & Users → Bulk Import Inventory**. CSV headers are `name`, `brand`, `type`, `nail_care_type`, `inventory_id`, `product_url`, `collection`, `product_line`, `color`, `inclusion_types`, `opacity`, `effects`, and `notes`. Separate multiple colors, inclusions, or effects with `|`; opacity accepts one choice. Leave designation fields blank for nail care. `name`, `brand`, and `type` are required. Rows are saved independently, matching brand/name products are skipped with warnings, duplicate inventory IDs are errors, unknown collection and product-line names are created, and unknown brands, types, tags, or designation choices are errors.
- Polishes have inclusion types, optional opacity, and effects. `magnetic` is an effect choice alongside thermal, solar, glow in the dark, holographic, pearlescent, and iridescent. Administrators in admin mode manage the designation choices under **Tags & Types**. Existing polishes are flagged for review after migration; the edit screen shows preserved legacy finish/effect values and allows users to save and mark a polish reviewed. Take or verify a backup before upgrading.
- Personal notes and their search are scoped to the signed-in account, including for administrators.
- Uploaded photos are stored as WebP, resized to at most 2,048 px, and rewritten without carrying forward source metadata. HEIC support depends on the image codec available to Sharp on the target machine.

## Validation

```sh
npm run check
npm test
npm run build
```

The Raspberry Pi 5 / ARM64 runtime, HEIC codec support, an actual scheduled-backup run, and the 1,000-record performance target still require deployment verification. Manual backup and offline restore are covered by automated tests.
