-- Admin-controlled menu access. A row means: this role must NOT see this menu item.
-- It can only narrow what a role's built-in permissions already allow; it never grants extra access.
create table public.menu_hidden (
  role public.app_role not null,
  href text not null check (href ~ '^/[a-z]*$'),
  primary key (role, href)
);

revoke all on public.menu_hidden from anon;
grant select, insert, update, delete on public.menu_hidden to authenticated;
alter table public.menu_hidden enable row level security;
-- every signed-in user may read the rules (needed to draw their own sidebar); only an admin may change them
create policy menu_hidden_select on public.menu_hidden for select to authenticated using (true);
create policy menu_hidden_insert on public.menu_hidden for insert to authenticated with check (public.has_role('admin') and role <> 'admin');
create policy menu_hidden_update on public.menu_hidden for update to authenticated using (public.has_role('admin')) with check (public.has_role('admin') and role <> 'admin');
create policy menu_hidden_delete on public.menu_hidden for delete to authenticated using (public.has_role('admin'));
create trigger menu_hidden_audit after insert or update or delete on public.menu_hidden for each row execute function public.audit_row();

-- Replace the whole rule set in one transaction. Runs as the caller, so the admin-only policies above apply.
create function public.save_menu_access(hidden jsonb) returns void language plpgsql
set search_path = public, pg_temp
as $$
begin
  if not public.has_role('admin') then raise exception 'forbidden'; end if;
  delete from public.menu_hidden where true;
  insert into public.menu_hidden(role, href)
    select distinct (x->>'role')::public.app_role, x->>'href' from jsonb_array_elements(coalesce(hidden, '[]'::jsonb)) x;
end $$;
revoke all on function public.save_menu_access(jsonb) from public, anon;
grant execute on function public.save_menu_access(jsonb) to authenticated;
