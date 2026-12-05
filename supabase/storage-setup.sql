-- Cutting Clean Data: storage bucket "cutouts"
-- Run in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again after changes.

-- 1. The bucket, with a size cap (2MB) and allowed file types.
--    Anything too big or of another type is refused, so the bucket only ever holds cutouts.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cutouts', 'cutouts', true, 2097152, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 2. Who may upload, replace and delete files (any signed-in user).
drop policy if exists "ccd cutouts: upload" on storage.objects;
create policy "ccd cutouts: upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'cutouts');

drop policy if exists "ccd cutouts: replace" on storage.objects;
create policy "ccd cutouts: replace" on storage.objects
  for update to authenticated
  using (bucket_id = 'cutouts');

drop policy if exists "ccd cutouts: delete" on storage.objects;
create policy "ccd cutouts: delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'cutouts');

-- 3. Who may list and download through the API (public URLs work for everyone anyway).
drop policy if exists "ccd cutouts: read" on storage.objects;
create policy "ccd cutouts: read" on storage.objects
  for select to authenticated
  using (bucket_id = 'cutouts');
