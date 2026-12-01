# Warehouse Management System

A small warehouse management app for a 5×5 floor (columns A–E, rows 1–5). **A1 is the transfer
point**; the other 24 locations each store one pallet. Technicians load and unload pallets through a
shuttle, auditors inspect occupancy and history, admins manage users.

- **UI** (this repo): React 18 + TypeScript + Vite + MUI, TanStack Query, Recharts, Playwright
- **API**: Django 4.2 + Django REST Framework — `https://github.com/apekshas698/wms-api` ([setup README](https://github.com/apekshas698/wms-api#readme))

| | URL |
|---|---|
| UI repository | `https://github.com/apekshas698/wms-ui` |
| API repository | `https://github.com/apekshas698/wms-api` |
| Hosted UI / login | `https://wms-ui-apeksha.vercel.app/login` |
| Hosted API | `https://wms-api-eh76.onrender.com` (health: `https://wms-api-eh76.onrender.com/health/`) |

Demo usernames: `demo_admin`, `demo_auditor`, `demo_technician` (passwords are supplied separately,
never stored in the repositories).

More detail: **[DESIGN.md](DESIGN.md)** (interpretation, architecture, decisions, trade-offs) ·
**[AI_USAGE.md](AI_USAGE.md)** (how AI was used and how the output was verified).

## Features

- **Warehouse map** — all 25 locations with labels and a legend; green = free, red = occupied, A1
  blue with a dashed border. Each cell also shows an icon and text (pallet number / "Free" /
  "Transfer"), so colour is never the only cue. Selecting a cell shows pallet details. Polls every
  **3 s** so changes from other sessions show within 5 s.
- **Load** (technician, admin) — dialog with pallet number, barcode, product, quantity and a
  destination picker that only lists free locations. Clear success/error feedback.
- **Unload** (technician, admin) — from the selected cell, with confirmation; the pallet goes to A1
  and leaves stock.
- **Shuttle status** (all roles) — identifier, status and battery from the database.
- **Auditor dashboard** (auditor, admin) — live counts, 7-day occupancy chart (+ table view),
  stock by product, occupancy by row, searchable pallet list, recent movements.
- **User administration** (admin) — create auditors/technicians, change role, reset password,
  remove/restore access (takes effect immediately).
- Responsive from phone width up; permissions enforced by the API, mirrored in the UI.

## Runtimes

| | Version |
|---|---|
| Node.js | **20.11+ or 22** (developed on 22.23; `.nvmrc` = 22) |
| Python (API) | 3.9 – 3.12 (developed on 3.9.6) |
| Browser for tests | Chromium via Playwright 1.48 |

## Running locally

### 1. API (see the API README for details)

```bash
cd wms-api
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
export EVAL_ADMIN_USERNAME=demo_admin EVAL_ADMIN_PASSWORD='<pick-one>'
export EVAL_AUDITOR_USERNAME=demo_auditor EVAL_AUDITOR_PASSWORD='<pick-one>'
export EVAL_TECHNICIAN_USERNAME=demo_technician EVAL_TECHNICIAN_PASSWORD='<pick-one>'
python manage.py migrate --noinput
python manage.py seed_demo            # idempotent: locations, shuttle, demo users, 7-day history
python manage.py runserver 127.0.0.1:8000 --noreload
```

### 2. UI

```bash
cd wms-ui
npm install
VITE_API_BASE_URL=http://127.0.0.1:8000 npm start      # honours HOST and PORT (default 127.0.0.1:5173)
```

Open http://127.0.0.1:5173 and sign in with one of the demo accounts.

## Environment variables (UI)

| Variable | Used by | Default |
|---|---|---|
| `HOST`, `PORT` | `npm start` (Vite dev server) | `127.0.0.1`, `5173` |
| `VITE_API_BASE_URL` → `REACT_APP_API_BASE_URL` → `API_BASE_URL` | app (first one set wins; read at start/build) | `http://127.0.0.1:8000` |
| `UI_BASE_URL` / `BASE_URL` | Playwright target | `http://127.0.0.1:5173` |
| `API_BASE_URL` | Playwright setup/verification calls | `http://127.0.0.1:8000` |
| `EVAL_{ADMIN,AUDITOR,TECHNICIAN}_{USERNAME,PASSWORD}` | Playwright logins | required |
| `PLAYWRIGHT_JSON_OUTPUT_FILE` | full JSON report path | `test-results/results.json` |

See `.env.example` (placeholders only).

## Tests

### Playwright end-to-end (this repo)

Prerequisites: the API is running and seeded, and the UI is running (Playwright does **not** start
servers — there is no `webServer` block).

```bash
npx playwright install chromium          # once
export UI_BASE_URL=http://127.0.0.1:5173 API_BASE_URL=http://127.0.0.1:8000
export EVAL_ADMIN_USERNAME=... EVAL_ADMIN_PASSWORD=...   # same values given to seed_demo
export EVAL_AUDITOR_USERNAME=... EVAL_AUDITOR_PASSWORD=...
export EVAL_TECHNICIAN_USERNAME=... EVAL_TECHNICIAN_PASSWORD=...
npm test
```

Reporters: `list` on the console plus the **full JSON report** at `$PLAYWRIGHT_JSON_OUTPUT_FILE`.
Chromium only, one worker (tests share one warehouse), no retries.

**Approach.** Tests discover free locations from the API at run time instead of assuming a seeded
layout, create pallets with unique `E2E-…` numbers, and unload them in cleanup, so the suite can
run repeatedly against the same database. UI actions are verified against the API, and the API's
own permission checks are exercised directly.

| Spec | What it proves |
|---|---|
| `auth-and-roles` | wrong password rejected; logout; each role sees only its features; auditor blocked from `/users`; **API returns 401/403 for out-of-role calls** and a rejected load changes nothing |
| `stock-operations` | full load → details → unload cycle via the UI, checked against the API (incl. normalised pallet number); A1 is distinct and not selectable; invalid input rejected by UI *and* API; location taken by another session while the dialog is open → clear error, first pallet untouched; duplicate in-stock pallet number rejected |
| `live-updates` | a change made in another session appears on an open map within **5 s** (load and unload) |
| `dashboard-and-shuttle` | dashboard counts equal the live map; chart renders; 7 history rows with today = live state; pallet table complete; shuttle page shows DB values |
| `user-admin` | admin creates a technician (weak password rejected first), the new user can operate, admin removes access → the open session is ended and login is refused |

**Recorded result** (2026-12-01, macOS, Node 22.23, Playwright 1.48.2, Chromium; API on SQLite seeded
by `seed_demo`):

```
Running 16 tests using 1 worker
  16 passed (30.8s)
```

The suite was run three times in a row against the same database with the same result (no flaky,
skipped or failing tests). Known gaps: no mobile-viewport e2e test (mobile layout was checked
manually via screenshots), and the concurrency race itself is tested in the API tests rather than
in the browser.

### API tests (API repo)

`python manage.py test` → 12 tests, all passing (operations, conflict codes, shuttle-unavailable
block, role matrix, immediate access removal, seed idempotency, history values).

## Known limitations

- Free hosting: the API on Render's free tier sleeps after ~15 min idle; the first request after
  that can take 30–60 s (the UI shows a loading state). The database (Neon free Postgres) is persistent.
- Live updates use polling (3 s), not WebSockets.
- Auth tokens do not expire on a timer; they are revoked on logout, password reset and access
  removal. The token is kept in `localStorage` (see DESIGN.md for the trade-off).
- One shuttle, operations are instantaneous; no hardware integration (as per the brief).
- Admin accounts cannot be created or changed from the UI by design (prevents lock-out); use
  `seed_demo` or Django's `createsuperuser`.
