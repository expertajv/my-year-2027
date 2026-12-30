-- Private pictures for the vision board. Each person's files live in a folder
-- named after their account id, and only they can see or change them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vision', 'vision', false, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Anyone can make an account, so one account can't fill the shared space.
create or replace function public.vision_has_room()
returns boolean language sql stable security definer set search_path = ''
as $$
  select count(*) < 150 from storage.objects
   where bucket_id = 'vision' and (storage.foldername(name))[1] = (select auth.uid())::text
$$;
revoke all on function public.vision_has_room() from public, anon;
grant execute on function public.vision_has_room() to authenticated;

drop policy if exists "see own vision pictures" on storage.objects;
create policy "see own vision pictures" on storage.objects for select to authenticated
  using (bucket_id = 'vision' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "add own vision pictures" on storage.objects;
create policy "add own vision pictures" on storage.objects for insert to authenticated
  with check (bucket_id = 'vision' and (storage.foldername(name))[1] = (select auth.uid())::text and public.vision_has_room());
drop policy if exists "remove own vision pictures" on storage.objects;
create policy "remove own vision pictures" on storage.objects for delete to authenticated
  using (bucket_id = 'vision' and (storage.foldername(name))[1] = (select auth.uid())::text);
