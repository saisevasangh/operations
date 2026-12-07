-- Role split:
--   frontdesk → visitor management only (visitors, check-in/out, passes, gate QR)
--   donor     → donor bookings + donations & donors (receipts, sponsors, Razorpay collect)
--   beneficiaries, volunteers, shifts and meal attendance → admin & director only

-- (the policy-factory helper from 002 is dropped after use, so it is recreated here and dropped again)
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

-- 1. Row-level security ---------------------------------------------------------------------
do $$
declare
  t text;
  boss   public.app_role[] := array['admin','director'];
  don    public.app_role[] := array['admin','director','donor'];
  giving public.app_role[] := array['admin','director','accountant','donor'];
  allr   public.app_role[] := array['admin','director','kitchen','frontdesk','accountant','donor'];
begin
  foreach t in array array['donor_bookings','beneficiaries','meal_attendance','volunteers','volunteer_shifts',
                           'donors','monthly_sponsors','donations','settings']
  loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
  end loop;
  drop policy if exists donations_update_pan on public.donations;

  perform public._apply_rls('public.donor_bookings',   don,    don,  false);
  perform public._apply_rls('public.beneficiaries',    boss,   boss, false);
  perform public._apply_rls('public.meal_attendance',  boss,   boss);
  perform public._apply_rls('public.volunteers',       boss,   boss, false);
  perform public._apply_rls('public.volunteer_shifts', boss,   boss);
  perform public._apply_rls('public.donors',           giving, giving, false);
  perform public._apply_rls('public.monthly_sponsors', giving, giving, false);
  perform public._apply_rls('public.donations',        giving);
  perform public._apply_rls('public.settings',         allr,   boss, false);
end $$;

drop function public._apply_rls(regclass, public.app_role[], public.app_role[], boolean);

create policy donations_update_pan on public.donations for update to authenticated
  using (public.has_role('admin','director','accountant','donor')) with check (public.has_role('admin','director','accountant','donor'));

-- The donor desk can see only the spending that is linked to a donation (for the donor impact page), nothing else.
create policy expenses_select_donor on public.expenses for select to authenticated
  using (public.has_role('donor') and fund_donation_id is not null and deleted_at is null);

-- 2. Issuing a receipt is allowed for the donor desk too (same function, one more role) ------
do $$
declare def text;
begin
  select pg_get_functiondef('public.record_donation(text,text,public.donation_kind,numeric,text,date,text,public.donor_kind,uuid,text,uuid)'::regprocedure) into def;
  def := replace(def, '_require(''admin'',''director'',''accountant'')', '_require(''admin'',''director'',''accountant'',''donor'')');
  if def not like '%''donor''%' then raise exception 'record_donation patch did not apply'; end if;
  execute def;
end $$;

-- 3. The server's service-role key (used to create users and for the public booking / check-in forms)
--    needs explicit access on projects that do not grant it automatically.
grant usage on schema public to service_role;
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables    to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
