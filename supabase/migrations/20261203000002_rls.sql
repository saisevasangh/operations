-- Row Level Security. The browser never gets more than the signed-in user's role allows.
-- (The legacy app let anyone pick "Admin" from a dropdown. Roles now live in public.profiles,
--  can only be changed by an admin through set_user_role(), and are enforced here.)

create function public.app_role() returns public.app_role language sql stable security definer
set search_path = public, pg_temp
as $$ select role from public.profiles where id = auth.uid() and active $$;

create function public.has_role(variadic r public.app_role[]) returns boolean language sql stable security definer
set search_path = public, pg_temp
as $$ select coalesce(public.app_role() = any (r), false) $$;

-- First account to sign up becomes admin; everyone after starts as front desk until an admin changes it.
create function public.handle_new_user() returns trigger language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, ''), '@', 1)),
          case when exists (select 1 from public.profiles) then 'frontdesk'::public.app_role else 'admin'::public.app_role end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────── grants: anon gets nothing; public forms go through server-side routes ─────────
revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon, public;
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.has_role(public.app_role[]), public.app_role(), public.ist_today(),
  public.norm_phone(text), public.fy_of(date) to authenticated;

-- Quantity is only ever changed through apply_stock_movement(); clients cannot write it.
revoke insert, update on public.inventory_items from authenticated;
grant insert (name, category, unit, reorder_at, expiry, price) on public.inventory_items to authenticated;
grant update (name, category, unit, reorder_at, expiry, price, active) on public.inventory_items to authenticated;
-- Nobody writes these tables directly; only the SECURITY DEFINER functions do.
revoke insert, update, delete on public.stock_movements, public.receipt_counters, public.goods_receipts,
  public.goods_receipt_lines, public.donations, public.audit_log, public.profiles, public.daily_digests
  from authenticated;
revoke all on public.receipt_counters from authenticated;
grant update (pan) on public.donations to authenticated;           -- tax-detail corrections only
revoke insert, update, delete on public.purchase_orders, public.po_lines from authenticated;
-- Records that are archived (active=false / status) rather than erased: no DELETE privilege at all.
revoke delete on public.inventory_items, public.hygiene_records, public.equipment, public.equipment_logs,
  public.visitors, public.donor_bookings, public.beneficiaries, public.volunteers, public.donors,
  public.monthly_sponsors, public.expenses, public.suppliers, public.staff, public.settings from authenticated;

-- ───────── policy factory ─────────
create function public._apply_rls(t regclass, readers public.app_role[], writers public.app_role[] default null,
                                  allow_delete boolean default true) returns void
language plpgsql as $$
declare tn text := (select relname from pg_class where oid = t);
begin
  execute format('alter table %s enable row level security', t);
  execute format('create policy %I on %s for select to authenticated using (public.has_role(variadic %L::public.app_role[]))',
                 tn || '_select', t, readers);
  if writers is not null then
    execute format('create policy %I on %s for insert to authenticated with check (public.has_role(variadic %L::public.app_role[]))',
                   tn || '_insert', t, writers);
    execute format('create policy %I on %s for update to authenticated using (public.has_role(variadic %L::public.app_role[])) with check (public.has_role(variadic %L::public.app_role[]))',
                   tn || '_update', t, writers, writers);
    if allow_delete then
      execute format('create policy %I on %s for delete to authenticated using (public.has_role(variadic %L::public.app_role[]))',
                     tn || '_delete', t, writers);
    end if;
  end if;
end $$;

do $$
declare
  boss   public.app_role[] := array['admin','director'];
  kit    public.app_role[] := array['admin','director','kitchen'];
  front  public.app_role[] := array['admin','director','frontdesk'];
  fin    public.app_role[] := array['admin','director','accountant'];
  buy    public.app_role[] := array['admin','director','kitchen','accountant'];
  allr   public.app_role[] := array['admin','director','kitchen','frontdesk','accountant'];
begin
  -- kitchen
  perform public._apply_rls('public.inventory_items',   buy,  kit, false);
  perform public._apply_rls('public.stock_movements',   buy);
  perform public._apply_rls('public.meal_logs',         kit,  kit);
  perform public._apply_rls('public.recipes',           kit,  kit);
  perform public._apply_rls('public.recipe_ingredients',kit,  kit);
  perform public._apply_rls('public.menu_plan',         kit,  kit);
  perform public._apply_rls('public.hygiene_records',   kit,  kit, false);
  perform public._apply_rls('public.equipment',         kit,  kit, false);
  perform public._apply_rls('public.equipment_logs',    kit,  kit, false);
  -- front desk
  perform public._apply_rls('public.visitors',          front, front, false);
  perform public._apply_rls('public.donor_bookings',    front, front, false);
  perform public._apply_rls('public.beneficiaries',     front, front, false);
  perform public._apply_rls('public.meal_attendance',   front, front);
  perform public._apply_rls('public.volunteers',        front, front, false);
  perform public._apply_rls('public.volunteer_shifts',  front, front);
  -- giving & finance
  perform public._apply_rls('public.donors',            fin,  fin, false);
  perform public._apply_rls('public.monthly_sponsors',  fin,  fin, false);
  perform public._apply_rls('public.donations',         fin);
  perform public._apply_rls('public.expenses',          fin,  fin, false);   -- soft delete only
  perform public._apply_rls('public.budget_lines',      fin,  fin);
  perform public._apply_rls('public.bank_rows',         fin,  fin);
  perform public._apply_rls('public.suppliers',         buy,  buy, false);
  perform public._apply_rls('public.supplier_prices',   buy,  buy);
  perform public._apply_rls('public.purchase_orders',   buy);
  perform public._apply_rls('public.po_lines',          buy);
  perform public._apply_rls('public.goods_receipts',    buy);
  perform public._apply_rls('public.goods_receipt_lines', buy);
  perform public._apply_rls('public.compliance_deadlines', fin, fin);
  perform public._apply_rls('public.documents',         fin,  fin);
  -- management only
  perform public._apply_rls('public.care_notes',        boss, boss);   -- children's & elders' health data
  perform public._apply_rls('public.staff',             boss, boss, false);
  perform public._apply_rls('public.staff_attendance',  boss, boss);
  perform public._apply_rls('public.campaigns',         boss, boss);
  perform public._apply_rls('public.audit_log',         fin);
  perform public._apply_rls('public.daily_digests',     boss);
  perform public._apply_rls('public.settings',          allr, boss, false);
  -- donations: allow the tax-detail (PAN) column update that the grant above permits
  create policy donations_update_pan on public.donations for update to authenticated
    using (public.has_role('admin','director','accountant')) with check (public.has_role('admin','director','accountant'));
  -- profiles: read-only from the client; admins list everyone, others see themselves
  alter table public.profiles enable row level security;
  create policy profiles_select on public.profiles for select to authenticated
    using (id = auth.uid() or public.has_role('admin','director'));
  alter table public.receipt_counters enable row level security;   -- no policies = no client access
end $$;

drop function public._apply_rls(regclass, public.app_role[], public.app_role[], boolean);
