-- Teacher and student feedback on meals (1–5 stars + optional comment), linked to a day and meal.
create table public.meal_feedback (
  id         uuid primary key default gen_random_uuid(),
  served_on  date not null default public.ist_today(),
  meal       text not null check (meal in ('Breakfast','Lunch','Dinner')),
  respondent text not null check (respondent in ('teacher','student')),
  rating     smallint not null check (rating between 1 and 5),
  name       text check (name is null or length(name) <= 80),
  comment    text check (comment is null or length(comment) <= 500),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index meal_feedback_day_idx on public.meal_feedback (served_on desc, meal);

revoke all on public.meal_feedback from anon;
grant select, insert, update, delete on public.meal_feedback to authenticated;
alter table public.meal_feedback enable row level security;
create policy meal_feedback_select on public.meal_feedback for select to authenticated using (public.has_role('admin','director','kitchen'));
create policy meal_feedback_insert on public.meal_feedback for insert to authenticated with check (public.has_role('admin','director','kitchen'));
create policy meal_feedback_update on public.meal_feedback for update to authenticated using (public.has_role('admin','director','kitchen')) with check (public.has_role('admin','director','kitchen'));
create policy meal_feedback_delete on public.meal_feedback for delete to authenticated using (public.has_role('admin','director','kitchen'));
create trigger meal_feedback_audit after insert or update or delete on public.meal_feedback for each row execute function public.audit_row();
