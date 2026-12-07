# Sai Seva Sangh · Operations (production)

Next.js 16 (App Router) · Supabase (Postgres, Auth, Storage) · Upstash (Redis, Ratelimit, QStash)

This replaces the single-file `SaiSevaSangh_NGO_OS.html`, which kept everything in one browser's
localStorage with a self-selected "role" dropdown. Now: one shared database, real logins, roles enforced by
the database, and a tamper-resistant audit trail.

## 1. Set up (about 20 minutes)

1. **Supabase**: create a project. In *SQL editor* run, in order, **one file at a time** (not pasted together) every file in `supabase/migrations/`, then `supabase/seed.sql`
   (or `supabase db push` with the CLI). In *Authentication → Providers* keep Email on; turn **off** public sign-ups
   (users are created by an admin inside the app).
2. **Upstash**: create a Redis database (REST API tab) and a QStash project.
3. `cp .env.example .env.local` and fill it in (Supabase URL/anon/service-role keys, Upstash Redis URL/token, QStash keys, site URL).
4. `npm install && npm run dev`.
5. **Create the first user** in Supabase *Authentication → Users → Add user*. The first account becomes **admin**
   automatically. Sign in, then use *Settings → Users & roles* to add everyone else. Users who forget their password use *Forgot password?* on the login page: the emailed link opens a *Set a new password* page, then sends them back to sign in. Use *Settings → Menu access* to choose which menu items each role sees (it can only narrow a role's built-in access).
6. **Deploy** to Vercel (add the same env vars). Then once: `APP_URL=https://your-app QSTASH_TOKEN=… npx tsx scripts/setup-qstash.ts`
   to schedule the 7 pm IST daily summary.
7. **Move your old data** (optional): in the old app *Settings → Export backup*, then
   `npx tsx scripts/import-legacy.ts backup.json --dry-run`, check the counts, run again without `--dry-run`.
8. Point an uptime monitor at `/health` (checks Postgres + Redis).
9. Turn on **daily backups** in Supabase (Pro plan: PITR). Do this before going live; it replaces "Export backup often".

Optional but recommended: a free **Cloudflare Turnstile** key on the public forms (`NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`).

## 2. How it is protected

| Risk in the old app | Now |
|---|---|
| Anyone could pick "Admin" | Roles live in `profiles`; only an admin can change them (`set_user_role`); enforced by Row Level Security on every table |
| Data on one phone only | Shared Postgres; works on every device |
| Two people double-book a slot | `unique (visit_date, slot_hour) where status='confirmed'` in the database |
| Two people book the same stock / lose an update | Stock changes go through `apply_stock_movement()` with a row lock; clients cannot write `qty` |
| Receipt numbers could repeat or skip | Gap-free per-FY counter inside the same transaction as the receipt (tested with 30 concurrent writers) |
| Receipts could be edited/deleted | Amount/date/donor are locked by trigger; mistakes are **voided** with a reason, never deleted |
| A fund could be overspent | Row-locked trigger rejects spending more than the donation |
| Audit log could be erased | Written by DB triggers on every table; append-only (UPDATE/DELETE blocked) |
| Children's health data visible to all | `care_notes` readable by admin/director only |
| Bill/visitor photos as base64 in storage | Private Storage buckets, 10-minute signed URLs |
| Public pages open to spam | Upstash sliding-window rate limits per IP, honeypot, optional Turnstile, idempotency keys, service-role used only in two narrow routes |
| Dates wrong on a UTC server | All "today" logic is `Asia/Kolkata` (DB function + `lib/dates.ts`) |

### Roles
| | Stock/meals/hygiene/equipment | Visitors | Donor bookings | Donations & donors | Expenses/compliance/reports | Purchasing | People (beneficiaries, volunteers) | Care, staff, outreach | Users |
|---|---|---|---|---|---|---|---|---|---|
| admin | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| director | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | |
| kitchen | ✔ | | | | | ✔ | | | |
| frontdesk | | ✔ | | | | | | | |
| donor | | | ✔ | ✔ | | | | | |
| volunteer | | | | | | | ✔ | | |
| accountant | | | | ✔ | ✔ | ✔ | | | |

`frontdesk` is visitor management only. `volunteer` is the volunteer desk: the People page only (beneficiaries, volunteers, shifts, attendance, certificates). `donor` is the donor desk: bookings plus donations, donors and receipts (and it can see only the spending linked to a donation, for the donor impact page).

## 3. Where Upstash is used
- **Ratelimit** (`lib/ratelimit.ts`): login (per IP+email), public booking, public check-in, public slot lookups, exports, and all signed-in writes.
  Fails *open* if Redis is down, because the database constraints are the real guarantee.
- **Redis cache** (`lib/cache.ts`): dashboard aggregates cached 60 s per role; public slot availability cached 15 s and busted on every booking.
- **Idempotency**: public forms send a request id; a double-tap or retry cannot create two bookings.
- **QStash**: signed daily job → `/api/jobs/daily-digest` saves the evening summary.

## 4. Feature parity with the old app

Ported: home dashboard, stock (in/out, shopping list, movements), meals log, weekly menu + recipes + "can we cook this week",
visitors (check-in/out, photo, pre-register, passes, gate QR, public self check-in), donor bookings (calendar, public booking page, reminders),
donations & donors (receipts with numbering and amount in words, void, PAN, FCRA/in-kind wording, monthly sponsors, Razorpay payment QR/link, donor impact page),
expenses (approvals, budget vs actual, fund linking), purchasing (suppliers, POs, partial receive + bill photo, WhatsApp),
beneficiaries/volunteers/shifts/attendance/certificates, hygiene checklist, equipment & service log, care notes + consent, staff with daily attendance sheet and monthly grid, compliance, outreach,
**meal feedback from teachers and students** (1–5 stars + comment, shown as Teacher / Student columns in the meal log, with a Feedback tab and averages),
Excel exports (monthly, FY, 80G donor-wise), cash book, audit trail, daily summary, settings and user management.

**Not ported yet** (say the word and I will add them): the "Ask Seva" assistant, bank-statement import & matching,
festival-wish and donor-use broadcast tools, supplier price lists UI (the data model supports it), Telugu/Hindi labels,
offline-first use (the old app worked with no internet; this one needs a connection to save, and says so in the top bar).

## 5. Tests
- `npm test`: unit tests for dates (IST + financial year), phone/WhatsApp/PAN helpers, rupees-in-words, error translation.
- `supabase/tests/rls_and_rpc.sql`: runs against plain Postgres (`stub_supabase.sql` stands in for Supabase's auth schema):
  per-role access, blocked direct writes, stock safety, partial receipts, receipt numbering, void rules, fund overspend, audit, booking uniqueness, anon lockout.
- CI (`.github/workflows/ci.yml`) runs typecheck, tests, build and the database tests on every push.

## 6. Layout
```
supabase/migrations   schema → RLS → functions → storage → meal feedback → Razorpay link → menu access → donor role (008, 009) → volunteer role (010, 011); the enum files 008 and 010 must each be run on their own      supabase/tests   database tests
src/lib               env, dates (IST), supabase clients, redis, ratelimit, cache, action wrapper, resource registry
src/app/(app)         signed-in pages + server actions         src/app/api/public   rate-limited public routes
src/app/book|checkin  public pages                              scripts            legacy import, QStash schedule
```
Server actions all go through `run()` (auth → role → rate limit → friendly errors → revalidate + cache bust).
Simple records (suppliers, staff, deadlines…) are driven by one registry, `src/lib/resources.ts`: add a field there and the form, validation and table follow.
