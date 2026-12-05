-- Sai Seva Sangh · core schema
-- Single-organisation deployment. All "today" logic is Asia/Kolkata (IST), never server time.

create type public.app_role      as enum ('admin','director','kitchen','frontdesk','accountant');
create type public.donation_kind as enum ('cash','cheque','upi','bank_transfer','in_kind');
create type public.donor_kind    as enum ('individual','company_csr','foreign_fcra');

-- ───────── helpers ─────────
create function public.ist_today() returns date language sql stable
as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create function public.norm_phone(p text) returns text language sql immutable parallel safe
as $$ select case when length(d) >= 10 then right(d, 10) else d end
      from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) s $$;

-- Indian financial year, April–March, e.g. 2026-27
create function public.fy_of(d date) returns text language sql immutable parallel safe
as $$ select case when extract(month from d) >= 4
        then extract(year from d)::int || '-' || right((extract(year from d)::int + 1)::text, 2)
        else (extract(year from d)::int - 1) || '-' || right(extract(year from d)::int::text, 2) end $$;

create function public.touch_updated_at() returns trigger language plpgsql
as $$ begin new.updated_at := now(); return new; end $$;

-- ───────── people / access ─────────
create table public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text not null default '',
  role       public.app_role not null default 'frontdesk',
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.settings (
  id                smallint primary key default 1 check (id = 1),
  org_name          text not null default 'Sai Seva Sangh',
  upi_id            text not null default '',
  tax_wording       text not null default '',
  reg_80g           text not null default '',
  director_whatsapp text not null default '',
  approval_limit    numeric(12,2) not null default 10000 check (approval_limit >= 0),
  people_per_day    int not null default 150 check (people_per_day > 0),
  receipt_prefix    text not null default 'SSS',
  summary_hour      smallint not null default 19 check (summary_hour between 0 and 23),
  updated_at        timestamptz not null default now()
);
insert into public.settings default values;
create trigger settings_touch before update on public.settings for each row execute function public.touch_updated_at();

-- ───────── kitchen ─────────
create table public.inventory_items (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  category   text not null default 'Grains',
  unit       text not null check (unit in ('kg','L','pcs')),
  qty        numeric(12,2) not null default 0 check (qty >= 0),   -- changed ONLY via apply_stock_movement()
  reorder_at numeric(12,2) not null default 0 check (reorder_at >= 0),
  expiry     date,
  price      numeric(12,2) not null default 0 check (price >= 0),
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index inventory_items_name_uq on public.inventory_items (lower(name));
create trigger inventory_items_touch before update on public.inventory_items for each row execute function public.touch_updated_at();

create table public.stock_movements (
  id         uuid primary key default gen_random_uuid(),
  item_id    uuid not null references public.inventory_items(id) on delete restrict,
  kind       text not null check (kind in ('in','out')),
  qty        numeric(12,2) not null check (qty > 0),
  reason     text not null check (reason in ('buy','use','waste','other','adjust')),
  unit_price numeric(12,2) not null default 0,
  note       text,
  moved_on   date not null default public.ist_today(),
  grn_id     uuid,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index stock_movements_item_idx on public.stock_movements (item_id, moved_on desc);

create table public.meal_logs (
  id         uuid primary key default gen_random_uuid(),
  served_on  date not null default public.ist_today(),
  meal       text not null check (meal in ('Breakfast','Lunch','Dinner')),
  served     int  not null check (served > 0),
  note       text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index meal_logs_date_idx on public.meal_logs (served_on desc);

create table public.recipes (
  id   uuid primary key default gen_random_uuid(),
  name text not null unique
);
create table public.recipe_ingredients (
  recipe_id   uuid not null references public.recipes(id) on delete cascade,
  item_id     uuid not null references public.inventory_items(id) on delete restrict,
  qty_per_100 numeric(10,3) not null check (qty_per_100 > 0),   -- quantity needed per 100 people
  primary key (recipe_id, item_id)
);
create table public.menu_plan (
  weekday   smallint primary key check (weekday between 1 and 7),  -- 1 = Monday
  recipe_id uuid references public.recipes(id) on delete set null
);

-- ───────── front desk ─────────
create table public.visitors (
  id             uuid primary key default gen_random_uuid(),
  pass_no        bigint generated always as identity,
  name           text not null check (length(trim(name)) > 0),
  phone          text,
  phone_digits   text generated always as (public.norm_phone(phone)) stored,
  purpose        text not null,
  host           text not null default 'Front desk',
  people         smallint not null default 1 check (people between 1 and 500),
  source         text not null default 'desk' check (source in ('desk','qr','pre')),
  expected_at    timestamptz,
  checked_in_at  timestamptz,
  checked_out_at timestamptz,
  photo_path     text,
  created_by     uuid default auth.uid(),
  created_at     timestamptz not null default now(),
  check (checked_out_at is null or checked_in_at is not null),
  check (checked_out_at is null or checked_out_at >= checked_in_at)
);
create index visitors_in_idx on public.visitors (checked_in_at desc);
create index visitors_phone_idx on public.visitors (phone_digits);

create table public.donor_bookings (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(trim(name)) > 0),
  phone         text,
  donation_type text not null,
  guests        smallint not null default 1 check (guests between 1 and 500),
  visit_date    date not null,
  slot_hour     smallint not null check (slot_hour in (9,10,11,12,14,15,16,17)),
  status        text not null default 'confirmed' check (status in ('confirmed','cancelled','completed')),
  source        text not null default 'admin' check (source in ('admin','public')),
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now()
);
-- THE double-booking guarantee: one confirmed booking per slot, enforced by the database.
create unique index donor_bookings_slot_uq on public.donor_bookings (visit_date, slot_hour) where status = 'confirmed';
create index donor_bookings_date_idx on public.donor_bookings (visit_date);

-- ───────── giving ─────────
create table public.donors (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(trim(name)) > 0),
  phone        text,
  phone_digits text generated always as (public.norm_phone(phone)) stored,
  pan          text check (pan is null or pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'),
  address      text,
  kind         public.donor_kind not null default 'individual',
  birthday     date,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index donors_phone_uq on public.donors (phone_digits) where phone_digits <> '';
create trigger donors_touch before update on public.donors for each row execute function public.touch_updated_at();

create table public.monthly_sponsors (
  id         uuid primary key default gen_random_uuid(),
  donor_id   uuid not null references public.donors(id) on delete restrict,
  amount     numeric(12,2) not null check (amount > 0),
  due_day    smallint not null default 5 check (due_day between 1 and 28),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.receipt_counters (
  fy       text primary key,
  last_seq int not null default 0
);

create table public.donations (
  id            uuid primary key default gen_random_uuid(),
  receipt_no    text not null unique,
  fy            text not null,
  seq           int  not null,
  donor_id      uuid not null references public.donors(id) on delete restrict,
  kind          public.donation_kind not null,
  amount        numeric(12,2) not null check (amount > 0),
  description   text,
  received_on   date not null default public.ist_today(),
  donor_kind    public.donor_kind not null default 'individual',
  pan           text check (pan is null or pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'),
  sponsor_id    uuid references public.monthly_sponsors(id) on delete set null,
  sponsor_month text check (sponsor_month is null or sponsor_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  voided_at     timestamptz,
  void_reason   text,
  voided_by     uuid,
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  unique (fy, seq)
);
create index donations_date_idx on public.donations (received_on desc);
create index donations_donor_idx on public.donations (donor_id);
create unique index donations_sponsor_month_uq on public.donations (sponsor_id, sponsor_month)
  where sponsor_id is not null and voided_at is null;

-- ───────── purchasing & money out ─────────
create table public.suppliers (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) > 0),
  phone      text,
  supplies   text,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.supplier_prices (
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  item_id     uuid not null references public.inventory_items(id) on delete cascade,
  price       numeric(12,2) not null check (price > 0),
  primary key (supplier_id, item_id)
);

create table public.purchase_orders (
  id          uuid primary key default gen_random_uuid(),
  po_no       int generated always as identity unique,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  ordered_on  date not null default public.ist_today(),
  status      text not null default 'sent' check (status in ('sent','received','cancelled')),
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);
create table public.po_lines (
  id         uuid primary key default gen_random_uuid(),
  po_id      uuid not null references public.purchase_orders(id) on delete cascade,
  item_id    uuid not null references public.inventory_items(id) on delete restrict,
  qty        numeric(12,2) not null check (qty > 0),
  unit_price numeric(12,2) not null default 0 check (unit_price >= 0)
);
create index po_lines_po_idx on public.po_lines (po_id);

create table public.goods_receipts (
  id               uuid primary key default gen_random_uuid(),
  po_id            uuid not null references public.purchase_orders(id) on delete restrict,
  received_on      date not null default public.ist_today(),
  bill_no          text,
  bill_amount      numeric(12,2) not null default 0 check (bill_amount >= 0),
  bill_photo_path  text,
  fund_donation_id uuid references public.donations(id) on delete restrict,
  created_by       uuid default auth.uid(),
  created_at       timestamptz not null default now()
);
create table public.goods_receipt_lines (
  grn_id     uuid not null references public.goods_receipts(id) on delete cascade,
  po_line_id uuid not null references public.po_lines(id) on delete restrict,
  qty        numeric(12,2) not null check (qty >= 0),
  primary key (grn_id, po_line_id)
);

create table public.expenses (
  id               uuid primary key default gen_random_uuid(),
  spent_on         date not null default public.ist_today(),
  category         text not null,
  amount           numeric(12,2) not null check (amount > 0),
  vendor           text not null check (length(trim(vendor)) > 0),
  description      text,
  pay_mode         text check (pay_mode in ('cash','upi','bank','cheque')),
  fund_donation_id uuid references public.donations(id) on delete restrict,
  po_id            uuid references public.purchase_orders(id) on delete set null,
  grn_id           uuid references public.goods_receipts(id) on delete set null,
  bill_photo_path  text,
  approved_by      uuid,
  approved_at      timestamptz,
  approved_amount  numeric(12,2),
  deleted_at       timestamptz,          -- expenses are never hard-deleted
  deleted_by       uuid,
  created_by       uuid default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index expenses_date_idx on public.expenses (spent_on desc) where deleted_at is null;
create index expenses_fund_idx on public.expenses (fund_donation_id) where deleted_at is null;
create trigger expenses_touch before update on public.expenses for each row execute function public.touch_updated_at();

create table public.budget_lines (
  id             uuid primary key default gen_random_uuid(),
  category       text not null unique,
  monthly_amount numeric(12,2) not null check (monthly_amount >= 0)
);
create table public.bank_rows (
  id          uuid primary key default gen_random_uuid(),
  txn_date    date not null,
  description text,
  amount      numeric(12,2) not null,
  batch       uuid not null,
  created_by  uuid default auth.uid()
);

-- ───────── operations ─────────
create table public.hygiene_records (
  record_date date primary key,
  checks      boolean[] not null,
  completed_by uuid default auth.uid(),
  completed_name text,
  updated_at  timestamptz not null default now()
);
create table public.equipment (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  kind         text not null default 'Kitchen' check (kind in ('Kitchen','Vehicle','Other')),
  last_service date,
  next_service date not null,
  active       boolean not null default true
);
create table public.equipment_logs (
  id           uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment(id) on delete cascade,
  kind         text not null check (kind in ('service','repair')),
  logged_on    date not null default public.ist_today(),
  description  text not null,
  cost         numeric(12,2) not null default 0 check (cost >= 0),
  expense_id   uuid references public.expenses(id) on delete set null,
  created_by   uuid default auth.uid()
);

-- ───────── community ─────────
create table public.beneficiaries (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(trim(name)) > 0),
  age           smallint check (age between 0 and 120),
  category      text not null default 'Child' check (category in ('Child','Elderly','Family','Differently-abled','Other')),
  area          text,
  phone         text,
  meals_per_day smallint not null default 1 check (meals_per_day between 0 and 6),
  dob           date,
  since         date not null default public.ist_today(),
  consent_on    date,
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);
create table public.meal_attendance (
  beneficiary_id uuid not null references public.beneficiaries(id) on delete cascade,
  att_date       date not null,
  meal           text not null check (meal in ('Breakfast','Lunch','Dinner')),
  primary key (beneficiary_id, att_date, meal)
);
-- Sensitive: health, medicine, diet, school. Admin/director only (see RLS).
create table public.care_notes (
  id             uuid primary key default gen_random_uuid(),
  beneficiary_id uuid not null references public.beneficiaries(id) on delete cascade,
  kind           text not null check (kind in ('Medicine','Health','Diet','School')),
  detail         text not null,
  med_time       time,
  next_followup  date,
  created_by     uuid default auth.uid(),
  created_at     timestamptz not null default now()
);
create table public.volunteers (
  id    uuid primary key default gen_random_uuid(),
  name  text not null check (length(trim(name)) > 0),
  phone text,
  skill text,
  active boolean not null default true
);
create table public.volunteer_shifts (
  id           uuid primary key default gen_random_uuid(),
  volunteer_id uuid not null references public.volunteers(id) on delete cascade,
  shift_date   date not null,
  slot         text not null default 'Morning (7–11)',
  status       text not null default 'scheduled' check (status in ('scheduled','present','absent')),
  hours        numeric(4,1) check (hours is null or (hours > 0 and hours <= 24))
);
create index volunteer_shifts_date_idx on public.volunteer_shifts (shift_date);

create table public.staff (
  id       uuid primary key default gen_random_uuid(),
  name     text not null check (length(trim(name)) > 0),
  role     text,
  phone    text,
  salary   numeric(12,2) not null default 0 check (salary >= 0),
  id_check text not null default 'Pending' check (id_check in ('Pending','Verified')),
  active   boolean not null default true
);
create table public.staff_attendance (
  staff_id uuid not null references public.staff(id) on delete cascade,
  att_date date not null,
  primary key (staff_id, att_date)
);

-- ───────── governance / outreach ─────────
create table public.compliance_deadlines (
  id     uuid primary key default gen_random_uuid(),
  name   text not null,
  due_on date,
  owner  text,
  status text not null default 'Pending' check (status in ('Pending','Done')),
  note   text
);
create table public.documents (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  number      text,
  valid_until date,
  location    text
);
create table public.campaigns (
  id      uuid primary key default gen_random_uuid(),
  name    text not null,
  target  numeric(12,2) not null default 0 check (target >= 0),
  raised  numeric(12,2) not null default 0 check (raised >= 0),
  ends_on date
);
create table public.daily_digests (
  digest_date date primary key,
  body        text not null,
  created_at  timestamptz not null default now()
);

-- ───────── tamper-resistant audit trail ─────────
create table public.audit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor      uuid,
  actor_name text,
  action     text not null,
  table_name text not null,
  row_id     text,
  old_data   jsonb,
  new_data   jsonb
);
create index audit_log_at_idx on public.audit_log (at desc);
create index audit_log_table_idx on public.audit_log (table_name, at desc);

create function public.audit_row() returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
declare j jsonb := to_jsonb(coalesce(new, old)); uname text;
begin
  select full_name into uname from public.profiles where id = auth.uid();
  insert into public.audit_log(actor, actor_name, action, table_name, row_id, old_data, new_data)
  values (auth.uid(),
          coalesce(uname, case when auth.uid() is null then 'system / public form' else 'unknown' end),
          tg_op, tg_table_name,
          coalesce(j->>'id', j->>'record_date', j->>'weekday', j->>'category', j->>'fy'),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;

create function public.audit_immutable() returns trigger language plpgsql
as $$ begin raise exception 'audit_log is append-only'; end $$;
create trigger audit_log_no_change before update or delete on public.audit_log
  for each row execute function public.audit_immutable();

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','settings','inventory_items','meal_logs','recipes','recipe_ingredients','menu_plan',
    'visitors','donor_bookings','donors','monthly_sponsors','donations','suppliers','supplier_prices',
    'purchase_orders','po_lines','goods_receipts','expenses','budget_lines','hygiene_records',
    'equipment','equipment_logs','beneficiaries','care_notes','volunteers','volunteer_shifts',
    'staff','compliance_deadlines','documents','campaigns']
  loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row()', t || '_audit', t);
  end loop;
end $$;

-- ───────── integrity guards ─────────
-- Receipts are legal documents: no deletes, no edits to money fields. Corrections = void + re-issue.
create function public.donations_guard() returns trigger language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'donations cannot be deleted; void the receipt instead' using errcode = 'P0001';
  end if;
  if (new.receipt_no, new.fy, new.seq, new.donor_id, new.kind, new.amount, new.received_on)
     is distinct from (old.receipt_no, old.fy, old.seq, old.donor_id, old.kind, old.amount, old.received_on) then
    raise exception 'donation amount/date/donor are locked; void and re-issue' using errcode = 'P0001';
  end if;
  if old.voided_at is not null and new.voided_at is null then
    raise exception 'a voided receipt cannot be reinstated' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger donations_guard_t before update or delete on public.donations
  for each row execute function public.donations_guard();

-- A donation can never be spent beyond what was given (row lock serialises concurrent spends).
create function public.expenses_fund_guard() returns trigger language plpgsql
as $$
declare d public.donations; used numeric;
begin
  if new.fund_donation_id is null or new.deleted_at is not null then return new; end if;
  select * into d from public.donations where id = new.fund_donation_id for update;
  if d.voided_at is not null or d.kind = 'in_kind' then
    raise exception 'fund_invalid: choose a cash donation that is not voided' using errcode = 'P0001';
  end if;
  select coalesce(sum(amount), 0) into used from public.expenses
   where fund_donation_id = new.fund_donation_id and deleted_at is null and id <> new.id;
  if used + new.amount > d.amount then
    raise exception 'fund_exceeded: only % left from that donation', (d.amount - used) using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger expenses_fund_guard_t before insert or update on public.expenses
  for each row execute function public.expenses_fund_guard();

create function public.bookings_guard() returns trigger language plpgsql
as $$
begin
  if new.status = 'confirmed'
     and (new.visit_date + make_interval(hours => new.slot_hour)) < (now() at time zone 'Asia/Kolkata') then
    raise exception 'slot_in_past' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger bookings_guard_t before insert on public.donor_bookings
  for each row execute function public.bookings_guard();
