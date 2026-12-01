# AI usage

## Tools

- **Claude Code** (Anthropic, model Claude Opus 5.5), run in a terminal against the local project
  folders.

## What it was used for

AI was used heavily. It did the following:

- Turned the brief into a requirements checklist and an initial design: data model, roles,
  validation and conflict policy.
- Generated most of the code in both repositories:
  - Django models, services, views, serializers and the seed command.
  - React pages and components.
  - The Playwright suite and the Django tests.
- Drafted this documentation (README.md, DESIGN.md, API README).
- Ran the verification described below and fixed the problems it found.

## My own review and changes

- I did not write this code from scratch. AI generated most of it, as described above.
- I deployed it myself on free tiers: Neon (PostgreSQL), Render (API) and Vercel (UI), with
  step-by-step help from an AI chat assistant.
- Hosted runtime is Python 3.12.7 and Django 4.2 on Render. Local testing was on Python 3.9.
- Before pushing to GitHub I removed the generated `.venv` and `db.sqlite3`, so neither is in the
  repositories.
- I logged in to the hosted app as each role (technician, auditor, admin) to check it works.
- I have not yet reviewed every file line by line. I am studying `services.py`, `views.py`,
  `permissions.py`, `MapPage.tsx` and `client.ts` to be able to explain them in the interview.

## How the output was checked

Each layer was run and checked, not just generated:

1. **API smoke tests with curl** against a freshly migrated and seeded SQLite database:
   - wrong password -> 401, no token -> 401
   - auditor load -> 403, technician dashboard -> 403
   - load to A1 and quantity 0 -> 400
   - load into an occupied location -> 409; duplicate in-stock pallet number -> 409
   - unload of an empty location -> 409; unload with a stale `pallet_id` -> 409
   - admin creating an admin -> 400; self-deactivation -> 403
   - a deactivated user's token stops working right away
2. **Seed run twice** on a fresh database: no duplicate users or pallets. The computed 7-day
   history matched the planned values exactly.
3. **Concurrency test**: 8 parallel load requests into the same cell.
4. **Django tests** (`python manage.py test`): 12 passing.
5. **Playwright suite**: 16 passing, run three times in a row against the same database to confirm
   it is repeatable. The JSON report was checked (`expected 16, unexpected 0, flaky 0`).
6. **Visual check**: screenshots of the map and dashboard at desktop (1366 px) and phone
   (iPhone 13) widths, reviewed by eye.
7. **Chart colours** run through a colour-vision-deficiency checker.
8. Production build (`npm run build`) checked to embed the configured API URL. `tsc` and
   `eslint` are clean (3 harmless fast-refresh warnings remain).

## Concrete corrections made during verification

- **SQLite "database is locked" -> HTTP 500 under concurrent loads.** The race guard held (only one
  load succeeded), but the losing requests crashed instead of getting a 409. Cause: SQLite won't
  upgrade a read transaction to a write while another writer holds the lock. Fix: each operation
  now starts by *writing* the shuttle row, taking the write lock up front (a row lock on Postgres).
  Re-tested: one 201 and seven 409s.
- **Seed command crashed twice.**
  - Days where occupancy should *drop* by more than the fixed 2 daily unloads produced a negative
    sample size. Fix: unload at least `current - target` pallets that day.
  - Minute arithmetic overflowed past 59. Fix: use time-delta arithmetic.
- **Python 3.9 compatibility**: a `str | None` annotation (3.10+ syntax) was replaced with `Optional[str]`.
- **Password errors** were reported as a non-field error. Moved them to the `password` field so
  the UI can show them next to the input.
- **Simplification**: a custom exception class in the user views was replaced with DRF's
  `PermissionDenied`, and a too-clever URL-prefix loop was replaced with a plain `include()`.
- **Playwright helper** used a TypeScript parameter property, which Node's type-stripping loader
  rejects. Rewritten as a plain field.
- **One API test was written wrongly at first.** It tried to delete pallets that the audit log
  protects. The test was rewritten to set up real pre-existing data properly. The protection
  itself was correct.
- **Chart**: red vs. green failed the colour-blindness check (delta E 4.2 for deuteranopia). The chart
  now uses red vs. light neutral, plus a legend with readable text and a table view. The map keeps
  the red/green the brief requires, but every cell also shows an icon and text.
- Lint: removed an `any` type.

## Remaining uncertainty

- Only tested on Python 3.9.6 and Node 22 locally. Other versions in the documented ranges are
  expected to work but were not run.
- Hosted deployment behaviour (Render cold starts, Neon connection limits) must be checked after
  deploying; local tests don't cover it.
- Concurrency was tested on SQLite. On Postgres the design relies on the shuttle row lock and the
  partial unique constraints, which are standard but were not load-tested.