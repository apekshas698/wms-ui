# Design

## 1. Interpretation of the brief

- The floor is a fixed 5×5 grid. **A1** is a transient transfer point. It never holds stock and is
  never a valid load destination. The other 24 locations hold **at most one pallet each**.
- **Load** = palletise at A1, then shuttle the pallet to a chosen *free* storage location, in one
  instant operation.
- **Unload** = shuttle the pallet from its location back to A1. The pallet **leaves warehouse
  stock** right away, with no separate "clear A1" step. The record is kept, not deleted, so we
  have an audit trail and history.
- One shuttle. Its status and battery are stored values; nothing simulates them.
- "Occupancy" means the number of occupied storage locations out of 24. A1 never counts.

## 2. Architecture

```
React SPA (Vite, MUI)  ──HTTPS/JSON, Token auth──▶  Django REST API  ──▶  SQLite (local) / Postgres (hosted)
   polls /api/warehouse/map/ every 3 s               services.py holds all stock rules
```

- **UI**: `src/api/client.ts` (typed fetch wrapper and error shape) → TanStack Query (caching,
  polling, invalidation) → pages (`MapPage`, `DashboardPage`, `ShuttlePage`, `UsersPage`) and
  components (`WarehouseGrid`, `LoadDialog`, `PalletDetails`).
- **API**: two Django apps.
  - `accounts`: `Profile.role`, permission classes, auth and user-admin views.
  - `warehouse`: models; `services.py` holds every state-changing rule plus the history
    calculation; views are kept thin.
- **Auth**: DRF `TokenAuthentication`. The UI and API live on different origins when hosted, so a
  header token avoids the cross-site cookie and CSRF configuration a session cookie would need.
  Trade-off: the token sits in `localStorage`, so an XSS bug could read it. React escapes output
  and the app renders no HTML from users, which reduces that risk. An httpOnly cookie would be the
  stronger choice with more setup.

### Data model

```
User 1─1 Profile(role: admin|auditor|technician)

Location(code A1..E5, row, column, is_transfer_point)
   1
   │ 0..1 in-stock pallet (partial unique constraint)
   *
Pallet(pallet_number, barcode, product_name, quantity,
       status: in_stock|unloaded, location → Location (null once unloaded),
       last_location, loaded_at/by, unloaded_at/by)
   1
   *
StockMovement(type: load|unload, from_location, to_location, performed_by, created_at)   append-only

Shuttle(identifier, status, battery_percent, last_location, last_operation_at)
```

The database enforces the core rules itself, so a bug in the code can't break them:

- At most one `in_stock` pallet per location.
- A pallet number or barcode can't be in stock twice at once. Both can be reused after the pallet
  leaves stock.
- `status` must agree with `location` and `unloaded_at`.
- `quantity ≥ 1` and `0 ≤ battery ≤ 100`.
- Pallets referenced by movements can't be deleted (`PROTECT`).

## 3. Roles and permissions

| Capability | Admin | Auditor | Technician |
|---|:-:|:-:|:-:|
| Log in; view map, pallet details, shuttle | ✓ | ✓ | ✓ |
| Load / unload | ✓ | – | ✓ |
| Auditor dashboard | ✓ | ✓ | – |
| User administration | ✓ | – | – |

Each API view declares an explicit permission class (`accounts/permissions.py`). The UI mirrors
those rules (`can.*` in `AuthContext.tsx`) to hide controls, but the API is what enforces them. The
tests check the API directly.

User administration decisions:

- Admins create **auditors and technicians**, change between those two roles, reset passwords
  and remove or restore access.
- **Removing access** sets `is_active = false` and deletes the user's tokens. Their open session
  fails on its next request, and the UI returns them to login. The account is kept, not deleted,
  so the audit trail ("loaded by") stays intact.
- Admins **cannot change their own account or other admins** through the API, and can't create
  admins. This makes it impossible to lock every admin out. Admin accounts come from `seed_demo`
  or `createsuperuser`.
- Password policy: 12–128 characters, no whitespace, plus Django's common-password, numeric and
  similarity checks. A reset revokes existing tokens.

## 4. Workflows, validation and failure handling

**Load** — `POST /api/operations/load/`
1. Shape validation (`LoadSerializer`):
   - Pallet number: 1–32 characters `[A-Za-z0-9_-]`. Barcode: 4–64 characters `[A-Za-z0-9-]`.
     Both are trimmed and **upper-cased**, so `plt-1` and `PLT-1` count as the same pallet.
   - Product name: required, whitespace collapsed, at most 120 characters.
   - Quantity: a whole number from 1 to 100000.
   - Location: `A1`–`E5`, not `A1`.
2. State rules (`services.load_pallet`), each giving a 409 with a machine-readable `code`:
   - The shuttle must be available (`error` or `offline` blocks all operations).
   - The location must be free.
   - The pallet number and barcode must not already be in stock.
3. Writes the pallet and a `StockMovement` A1 → location, and updates the shuttle's last position.
   Returns the fresh map, so the UI updates without waiting for the next poll.

**Unload** — `POST /api/operations/unload/ {location, pallet_id}`
- 409 `location_empty` if the location has no pallet.
- 409 `pallet_changed` if the pallet there is no longer the one the user selected. The UI always
  sends the `pallet_id` it displayed, so a stale screen can't unload the wrong pallet.
- The UI asks for confirmation before unloading, because the pallet leaves stock.

**Concurrency** (two users acting on the same location at once). There is only one shuttle, so
operations are serialised on it: the **first statement** of every operation's transaction is an
UPDATE of the shuttle row.
- On Postgres that is a row lock. On SQLite it takes the database write lock before anything is
  read. A competing request waits, then sees the committed state and gets a clean
  409 `location_occupied`.
- The partial unique constraints are the final guard (`IntegrityError` → 409 `concurrent_update`).
- Verified: 8 parallel loads into one cell give exactly one 201 and seven 409s. Before this fix,
  SQLite answered the losers with 500 "database is locked". See AI_USAGE.md.

**UI failure handling**
- Field errors from the API appear next to the field. Conflicts appear at the top of the dialog,
  which stays open so input isn't lost.
- The destination list contains only free cells. If polling shows the chosen cell was taken, the
  field is flagged before submit.
- A network failure keeps the last map visible with a "live updates paused" warning.
- A 401 on any call clears the session and shows "Your session has ended".

## 5. Live updates

The map polls `GET /api/warehouse/map/` every **3 s** (requirement: within 5 s). React Query pauses
polling while the tab is hidden and refetches when it regains focus. The map is one small JSON
document (25 cells), so polling is cheap. WebSockets/SSE would cut latency and requests, but they
would add infrastructure that free hosting doesn't support well.

## 6. Historical occupancy chart

**Definition.** For each of the last 7 calendar days in the warehouse time zone
(`WAREHOUSE_TIME_ZONE`, default Asia/Kolkata), the value is **the number of occupied storage
locations at the end of that day (23:59:59.999)**. For today it is the value **as of now**, so
today's bar always equals the live map. *Free* = 24 − occupied.

**How it's computed.** History is not stored separately. It is derived from the same pallet rows
that drive the live map: a pallet counts at instant *t* if `loaded_at ≤ t` and it was not yet
unloaded at *t* (`services.occupied_at`). Current state and history therefore can't disagree, and
every real load or unload automatically becomes history.

**Sample data.** `seed_demo` generates backdated pallets and movements with a fixed random seed,
only on an empty pallet table. 10 pallets exist before the window. The end-of-day values for days
−6 … −1 are **12, 15, 13, 17, 19, 15**, and today starts at 15 until users change it. The seed
pallets are ordinary records, so later real activity extends the same history. On a database
seeded *N* days ago, the sample days slide out of the 7-day window and real activity replaces
them.

## 7. Trade-offs and deferred work

| Decision | Why | Cost |
|---|---|---|
| Polling (3 s) | Simple, works on free hosting | Extra requests; up to 3 s latency |
| Token in localStorage | Simple cross-origin auth | Readable by XSS; no idle expiry |
| History derived from pallet timestamps | One source of truth | O(days) count queries; fine at this scale, would need daily snapshots at large scale |
| Shuttle row as the operation mutex | Matches the domain (one shuttle); fixes SQLite locking | All operations serialised (intended) |
| Admins not manageable in the UI | No lock-out | Admin changes need the CLI or Django admin |
| No pagination on pallet list (max 500) | 24 locations at most in stock | Large histories would need pagination |

Deferred:
- Token expiry and refresh.
- Rate limiting on login.
- Editing shuttle status from the UI (Django admin can do it).
- Pallet history page in the UI (the API endpoint `/api/pallets/<id>/` already returns movements).
- Moving a pallet between storage locations.
- CSV export for auditors.
- WebSocket push.
- Mobile-viewport e2e tests.
