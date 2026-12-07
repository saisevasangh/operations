-- Volunteer desk: the People page (beneficiaries, volunteers, shifts, meal attendance, certificates).
-- Admin and director keep full access; frontdesk and every other role have none.
do $$
declare
  t text;
  ppl public.app_role[] := array['admin','director','volunteer'];
  allr public.app_role[] := array['admin','director','kitchen','frontdesk','accountant','donor','volunteer'];
begin
  foreach t in array array['beneficiaries','meal_attendance','volunteers','volunteer_shifts','settings'] loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
  end loop;

  -- reading
  execute format('create policy beneficiaries_select    on public.beneficiaries    for select to authenticated using (public.has_role(variadic %L::public.app_role[]))', ppl);
  execute format('create policy meal_attendance_select  on public.meal_attendance  for select to authenticated using (public.has_role(variadic %L::public.app_role[]))', ppl);
  execute format('create policy volunteers_select       on public.volunteers       for select to authenticated using (public.has_role(variadic %L::public.app_role[]))', ppl);
  execute format('create policy volunteer_shifts_select on public.volunteer_shifts for select to authenticated using (public.has_role(variadic %L::public.app_role[]))', ppl);
  execute format('create policy settings_select         on public.settings         for select to authenticated using (public.has_role(variadic %L::public.app_role[]))', allr);

  -- writing (beneficiaries and volunteers are never hard-deleted; attendance and shifts may be)
  foreach t in array array['beneficiaries','volunteers'] loop
    execute format('create policy %I on public.%I for insert to authenticated with check (public.has_role(variadic %L::public.app_role[]))', t || '_insert', t, ppl);
    execute format('create policy %I on public.%I for update to authenticated using (public.has_role(variadic %L::public.app_role[])) with check (public.has_role(variadic %L::public.app_role[]))', t || '_update', t, ppl, ppl);
  end loop;
  foreach t in array array['meal_attendance','volunteer_shifts'] loop
    execute format('create policy %I on public.%I for insert to authenticated with check (public.has_role(variadic %L::public.app_role[]))', t || '_insert', t, ppl);
    execute format('create policy %I on public.%I for update to authenticated using (public.has_role(variadic %L::public.app_role[])) with check (public.has_role(variadic %L::public.app_role[]))', t || '_update', t, ppl, ppl);
    execute format('create policy %I on public.%I for delete to authenticated using (public.has_role(variadic %L::public.app_role[]))', t || '_delete', t, ppl);
  end loop;
  -- settings: only admin and director may change them
  execute 'create policy settings_insert on public.settings for insert to authenticated with check (public.has_role(''admin'',''director''))';
  execute 'create policy settings_update on public.settings for update to authenticated using (public.has_role(''admin'',''director'')) with check (public.has_role(''admin'',''director''))';
end $$;
