-- Optional. Run once after migrations. Creates the 7 empty weekday slots for the menu planner.
insert into public.menu_plan (weekday) select generate_series(1, 7) on conflict do nothing;
git@github.com:saisevasangh/operations.git