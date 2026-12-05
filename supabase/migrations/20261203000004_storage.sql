-- Private buckets. Files are shown through short-lived signed URLs generated on the server.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('visitor-photos', 'visitor-photos', false, 2097152, array['image/jpeg','image/png','image/webp']),
  ('bills',          'bills',          false, 5242880, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do nothing;

create policy visitor_photos_rw on storage.objects for all to authenticated
  using (bucket_id = 'visitor-photos' and public.has_role('admin','director','frontdesk'))
  with check (bucket_id = 'visitor-photos' and public.has_role('admin','director','frontdesk'));

create policy bills_rw on storage.objects for all to authenticated
  using (bucket_id = 'bills' and public.has_role('admin','director','kitchen','accountant'))
  with check (bucket_id = 'bills' and public.has_role('admin','director','kitchen','accountant'));
