# Swatchbox UX Specification

**Status:** Finalized from interactive wireframe (`swatchbox-wireframe.html`)
**Date:** 2026-12-28
**Repository slug:** `swatchbox-nails`
**UI Direction:** Skeleton CSS–inspired, high-density, low-sprawl responsive web app

---

## 1. Design Principles

- **Compact, low-sprawl density:** Prioritize scannable grids, single-row filter bars, and inline controls over wide stacked lists or spread-out filter chips.
- **Progressive disclosure:** Keep the inventory overview focused on discovery (cover swatch, name, brand, type, `#ID`, and **only the active user's rating**). Defer secondary details—other household members' ratings, full photo galleries, and private notes—to the Polish Detail view.
- **Predictable Skeleton-style chrome:** Hairline `1px` borders, compact `4px` corner radii, crisp uppercase micro-labels (`0.62rem–0.68rem`), full-width form inputs, and restrained accent color usage.
- **System-aware theming:** Default to `prefers-color-scheme: dark` / `light`, with an explicit persistent toggle in the header (and on the login screen).
- **Clear safety boundaries:** High-visibility session banner and locked controls when **Admin Mode** is off; explicit confirmation modals for destructive actions; non-blocking warnings for duplicate polishes.

---

## 2. Visual System & Tokens

### 2.1 Color Tokens (`data-theme="light"` / `data-theme="dark"`)

| Token | Light | Dark | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#E9EEF1` | `#0A0E12` | Outer viewport backdrop |
| `--bg-surface` | `#F6F8F9` | `#0F1419` | App body surface |
| `--bg-card` | `#FFFFFF` | `#182028` | Header, tiles, panels, modals, inputs |
| `--bg-subtle` | `#EEF2F5` | `#1D2731` | Table headers, secondary panels, drawer head/foot |
| `--ink-primary` | `#1E293B` | `#E6EDF3` | Headings, primary text |
| `--ink-secondary` | `#475569` | `#A9B7C6` | Labels, metadata, buttons |
| `--ink-muted` | `#64748B` | `#7C8B9B` | Brand micro-labels, helper text |
| `--border-hairline` | `#CBD5E1` | `#2B3946` | Cards, inputs, table dividers |
| `--border-strong` | `#94A3B8` | `#465869` | Buttons, active frame, modals |
| `--accent` | `#2A6F7F` | `#4DA8BA` | Primary buttons, active links, focus rings, input chips |
| `--accent-soft` | `#E6F2F5` | `#163038` | Active nav item, input chip fill, personal note box |
| `--danger` / `--danger-bg` | `#B42318` / `#FEF3F2` | `#F97066` / `#2E1514` | Errors, destructive actions |
| `--warn` / `--warn-bg` | `#B54708` / `#FFFAEB` | `#FEC84B` / `#2B2110` | Duplicate warnings, locked Admin Mode banner |
| `--ok` / `--ok-bg` | `#067647` / `#ECFDF3` | `#47CD89` / `#10261B` | Success banners, active Admin Mode |
| `--admin-on` / `--admin-bg` | `#93370D` / `#FFF4E5` | `#FDBA74` / `#2E1D0E` | Admin Mode badge & session banner |

### 2.2 Per-Person Rating Colors (Inline SVG Stars)

- **Active user (interactive):** Warm amber `#D97706`
- **Mike (read-only when Jen is active):** Muted teal `#2A6F7F`
- **Jen (read-only when Mike is active):** Muted rose `#B56576`
- **Former / inactive users (read-only):** Slate `#6B7280`

### 2.3 Typography & Layout Grid

- **Base font:** System sans-serif stack (`-apple-system, BlinkMacSystemFont, "Raleway", "Segoe UI", Roboto, sans-serif`) at `13.5px` base size.
- **Monospace:** `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` for `#ID`, inventory IDs, star numeric readouts, and structured JSON logs.
- **Grid:** 12-column flexbox grid (`.row` / `.col-*`) collapsing to 100% single-column below `720px` (and inside the `390px` mobile viewport).

---

## 3. Global Navigation & Shell

### 3.1 In-App Header Bar

Hidden on the **Login** view. Contains:
- **Left:** Hamburger menu button (`☰`, `aria-label="Open Navigation Menu"`, `aria-expanded`) + Swatchbox bottle-mark logo (navigates to Inventory).
- **Right:**
  - **Theme Toggle pill:** Sun/Moon icon + `Light` / `Dark` label, persisted in `localStorage`.
  - **User Indicator / Switcher:** Active user identity pill.
  - **Admin Mode badge:** `Admin: OFF` (neutral) / `Admin: ON` (amber-bordered). Clicking when off opens the Admin Mode password modal; clicking when on immediately disables Admin Mode.

### 3.2 Admin Mode Banner

Rendered immediately below the header **only** when `adminMode === true`. States that account actions and former-user rating deletion are unlocked for the current session, with an inline **Turn Off** button (`REQ-052`, `REQ-053`).

### 3.3 Scoped Slide-Out Hamburger Drawer

Positioned `absolute` inside the app container (never escaping the rendered app frame):
- **Desktop (`> 390px`):** `260px` left slide-over panel with dimmed backdrop.
- **Mobile (`≤ 390px`):** Full-screen takeover (`width: 100%`, `border-right: none`) with a crisp **`×`** close button at the top right.
- **Links:** Inventory (polishes), Nail Care Products, a section-aware `+ Add Polish` / `+ Add Nail Care Product`, Brands, Tags & Types, divider, Admin & Users, Operational Logs, divider, `Sign Out` (danger-colored).
- **Footer:** Displays `Signed in as <Username>`.
- **Dismissal:** Backdrop click, `×` button, link selection, or `Escape` key.

---

## 4. Screen Specifications

### 4.1 Login View (`REQ-001`, `REQ-005`, `REQ-006`)

- Centered card (`max-width: 390px`) with Swatchbox logo and standalone **Light/Dark theme toggle** in the card header.
- Fields: `Username`, `Password` (required), full-width primary **Sign in** button.
- Error banner on failed login; logs `ERR_INVALID_CREDENTIALS` with `actor: "unauthenticated"` and **no password or hash**.
- Displays helper note about 30-day inactivity session expiry.

### 4.2 Shared Inventory (`REQ-023` – `REQ-026`, `REQ-074`)

The inventory has two views built from the same screens: **Polishes** (`/polishes`) and **Nail Care Products** (`/nail-care`), each with its own `new`, `{id}`, and `{id}/edit` routes. Opening an item under the wrong view redirects to the correct one. The layout below applies to both, with view-appropriate titles and button labels.

- **Header row:** Title (`Shared Inventory`), live count (`X of Y polishes • Showing <User>'s rating`), primary **`+ Add Polish`** button.
- **Compact single-row filter bar:**
  - Case-insensitive search input (name, brand, notes, `#ID`, inventory ID).
  - Multi-choice dropdown popovers: **Brand**, **Color**, plus **Magnetic**, **Inclusion**, **Opacity**, **Effect**, and **Review** for polishes, or **Nail Care Type** for nail care. Options are limited to the current view's products.
    - Multiple selections within a category match **ANY** selected value; different categories match **ALL**.
    - Trigger buttons show an accent count badge when selections are active and a `Clear` footer button inside the popover.
  - **Sort dropdown:**
    - `Name A–Z`
    - `Brand A–Z`
    - `Date Added (Newest)`
    - **`My Rating (High → Low)`** (scoped strictly to the active user)
    - **`My Rating (Low → High)`** (scoped strictly to the active user)
  - `Reset` button to clear all search and filter state.
- **Responsive Tiled Grid:**
  - Desktop: `repeat(auto-fill, minmax(210px, 1fr))` with `10px` gap.
  - Mobile (`390px`): 2-column grid (`repeat(2, 1fr)`) with `8px` gap.
- **Polish Tile contents:**
  - Cover swatch preview (`86px` height) with optional photo-count badge in top-right corner; clicking opens Polish Detail.
  - Polish name (truncated single line with `title` tooltip), uppercase brand subtitle.
  - Compact badges: nail care type (Nail Care view only), `#ID`, and optional inventory ID.
  - Bottom row: **only the current user's interactive SVG half-star rating** (`size: sm`). Other users' ratings are intentionally omitted from tiles and displayed inside Polish Detail.

### 4.3 Polish Detail (`REQ-014`, `REQ-016`, `REQ-022`, `REQ-027` – `REQ-032`)

- Back button (`← Back to Inventory`) above a 2-column split (`col-5` Photos / `col-7` Metadata & Ratings).
- **Left column — Photos:**
  - Main preview (`190px` height) showing active photo label and `(COVER)` indicator.
  - Thumbnail strip with active border highlight.
  - Actions: `Set as Cover`, `Remove Photo` (if cover is removed, auto-reassigns to the first remaining photo; if none remain, polish has no cover), and `+ Add Photo`.
  - Helper text: max `25 MB`, compressed to `2,048px` longest edge, EXIF/location stripped.
- **Right column — Details, Ratings & Personal Note:**
  - Badges (`#ID`, inventory ID if present, and nail care type for nail care products), title, uppercase brand, and `Edit` / `Delete` buttons.
  - `Delete` opens a confirmation modal warning that deletion is permanent and the sequential ID will not be reused.
  - Color tags, polish designations, review indicator when needed, and **Shared Notes**.
  - **Attributed Ratings:**
    - Active user row highlighted in subtle panel with **large interactive SVG half-star rating** (`size: lg`) and `Clear` button.
    - All other users' ratings (including former/inactive accounts) rendered as read-only SVG stars with `Read-only` or `Inactive` badge.
    - Former/inactive user rows expose **`Delete Rating`** **only** when `adminMode === true`.
  - **Personal Note (New Requirement):**
    - Visually distinct dashed accent-bordered box labeled `Personal Note (Only visible to <User>)`.
    - Editable textarea with `Save Note` button, completely isolated per user account and never visible to other household members.

### 4.4 Add / Edit Polish Form (`REQ-012`, `REQ-015`, `REQ-019`, `REQ-020`, `REQ-064`)

- Centered single-panel form (`max-width: 720px`).
- Fields: `Brand *`, `Type *` (Polish or Nail Care, preselected by view), `Nail Care Type *` (shown only for Nail Care, no default), name *, `Inventory ID` (optional, unique when provided). Changing `Type` on edit moves the product to the other view.
- **Live duplicate warning banner:** Displays non-blocking amber warning if matching `Brand + Name` already exists; user may still save.
- **Skeleton UI–style Input Chips (Colors):**
  - Replaces toggled pill grids with a bordered chip container holding **removable pills** (each with an accessible right-side **`×`** button) and an inline typeahead text input.
  - Dropdown filters existing tags in that category (excluding already-selected ones) and offers inline **`Create "<term>"`** with a `New` badge when no exact case-insensitive match exists.
  - Keyboard support: `ArrowDown`/`ArrowUp` highlight options, `Enter`/`Tab` add selected or new tag, `Backspace` on empty input removes the last pill, `Escape` closes dropdown.
- `Shared Notes` textarea, `Cancel`, and primary `Save Polish` / `Save Changes` button.
- Polish forms also show magnetic, inclusion, opacity, and effect choices. While review is needed, show the preserved legacy values and an explicit save-and-mark-reviewed action; reviewed products may be marked for review again.

### 4.5 Brands (`REQ-009` – `REQ-011`)

- Inline creation panel (`Brand name`, optional `Website`, `Add Brand` button) with case-insensitive uniqueness warning banner.
- Table displaying Brand, Website link, Polish count, and `Delete` button (`disabled` whenever associated polishes > 0).

### 4.6 Tags & Types (`REQ-018` – `REQ-021`)

- **Nail Care Types** panel: inline add input + table showing usage count and `Delete` button (`disabled` when in use).
- **Color tags:** inline add inputs and removable tag chips. Inclusion, opacity, and effect choices are managed here only by administrators in admin mode.

### 4.7 Admin & Users (`REQ-002`, `REQ-004`, `REQ-007`, `REQ-052` – `REQ-055`, `REQ-065` – `REQ-068`)

- Top status banner indicating whether Admin Mode is locked (with inline `Enable Admin Mode` CTA) or active.
- **Household Accounts table:** User, Role, Status, `Reset PW`, and `Deactivate` (both disabled when Admin Mode is off; `Deactivate` also disabled for the last active administrator).
- **Daily Backups table:** Documents 2:00 AM daily schedule and 3-archive retention policy, with Archive filename, Size, Status, and `Run Test Backup` action.

### 4.8 Operational Logs (`REQ-056` – `REQ-063`)

- Chronological list of structured JSON completion entries rendered in monospace cards.
- Left accent border color-coded by severity: `info` (teal), `warn` (amber), `error` (red).
- Excludes passwords, attempted passwords, password-derived hashes, and stack traces at `info`/`warn`/`error` levels.

---

## 5. Interactive Component Specifications

### 5.1 Inline SVG Half-Star Rating Widget (`REQ-022`)

- Renders 5 inline SVG stars using `<linearGradient>` for exact half-star fills (`0.5` increments from `0.5` to `5.0`).
- **Interactive mode:** Each star exposes two absolute-positioned hit zones (`.star-hit-left` = `i - 0.5`, `.star-hit-right` = `i`) supporting click-to-set and live hover preview.
- **Keyboard support:** `role="slider"`, `tabindex="0"`, `aria-valuemin="0"`, `aria-valuemax="5"`, `aria-valuenow`. `ArrowRight`/`ArrowUp` increments by `0.5`, `ArrowLeft`/`ArrowDown` decrements by `0.5`, `Backspace`/`Delete` clears the rating.
- **Numeric readout:** Monospace decimal (`4.5`) or `—` when unrated.

### 5.2 Modals

- **Admin Mode Password Gate (`REQ-052`):** Prompts for current user password; failed check keeps Admin Mode off, displays inline error, and logs `ERR_ADMIN_PASSWORD`.
- **Delete Polish Confirmation (`REQ-016`):** Displays target `#ID` and name, warns of permanent deletion and non-reusable ID, and offers `Cancel` / `Delete Permanently`.

---

## 6. Accessibility & Keyboard Requirements (`REQ-036`)

- All icon-only controls (`☰`, drawer `×`, chip `×`, theme toggle) include explicit `aria-label` attributes.
- Hamburger button maintains `aria-expanded` state; drawer maintains `aria-hidden`.
- Focus rings (`2px solid var(--accent)`) are preserved on interactive star sliders, inputs, and buttons.
- High-contrast text/background pairings are defined independently for both light and dark themes.