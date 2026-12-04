-- Music accounts: one-time setup for the Supabase project named in shared/cloud-config.js.
-- Paste the whole file into the project's SQL Editor and run it. It is safe to run again.
-- Then add yourself at the bottom (step 4).

-- 1) One saved document per person per tool. School keeps its progress in the row app = 'school'; Play Along uses app = 'playalong'.
create table if not exists public.app_data (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  app        text        not null,
  data       jsonb       not null,
  saved_at   timestamptz not null default now(),
  primary key (user_id, app)
);
alter table public.app_data enable row level security;
drop policy if exists "own data" on public.app_data;
create policy "own data" on public.app_data
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 2) The members list: who may see the private files, and who may add to them.
--    A signed-in person can see only their own line.
create table if not exists public.members (
  email text primary key,
  owner boolean not null default false
);
alter table public.members enable row level security;
drop policy if exists "own membership" on public.members;
create policy "own membership" on public.members
  for select to authenticated
  using (lower(email) = lower(auth.jwt() ->> 'email'));

create or replace function public.is_member() returns boolean
  language sql stable security definer set search_path = public as
  $$ select exists (select 1 from public.members where lower(email) = lower(auth.jwt() ->> 'email')) $$;
create or replace function public.is_owner() returns boolean
  language sql stable security definer set search_path = public as
  $$ select exists (select 1 from public.members where lower(email) = lower(auth.jwt() ->> 'email') and owner) $$;

-- 3) The private bucket. Three kinds of file live in it:
--      - School's shared files (chord charts, album art, book scans, screenshots), at the top level
--        and in any folder other than the two below: members can read them; owners add, replace, remove.
--      - users/<person's id>/... : each person's own files (Transcribe's photos and recordings).
--        Only that person can see or change them, and only people on the members list get one.
--      - playalong/... : where Transcribe kept photos and recordings before each person had a folder.
--        Owners only; the app still reads what is there.
insert into storage.buckets (id, name, public) values ('school-files', 'school-files', false)
  on conflict (id) do update set public = false;

-- Which part of the bucket a file is in: its first folder ('' for a file at the top level).
create or replace function public.file_area(name text) returns text
  language sql immutable as
  $$ select case when position('/' in name) > 0 then split_part(name, '/', 1) else '' end $$;

drop policy if exists "members read school files"   on storage.objects;
drop policy if exists "owners add school files"     on storage.objects;
drop policy if exists "owners change school files"  on storage.objects;
drop policy if exists "owners remove school files"  on storage.objects;
drop policy if exists "owners keep old playalong"   on storage.objects;
drop policy if exists "own folder"                  on storage.objects;
create policy "members read school files"  on storage.objects for select to authenticated
  using (bucket_id = 'school-files' and public.is_member() and public.file_area(name) not in ('users', 'playalong'));
create policy "owners add school files"    on storage.objects for insert to authenticated
  with check (bucket_id = 'school-files' and public.is_owner() and public.file_area(name) <> 'users');
create policy "owners change school files" on storage.objects for update to authenticated
  using (bucket_id = 'school-files' and public.is_owner() and public.file_area(name) <> 'users');
create policy "owners remove school files" on storage.objects for delete to authenticated
  using (bucket_id = 'school-files' and public.is_owner() and public.file_area(name) <> 'users');
create policy "owners keep old playalong"  on storage.objects for select to authenticated
  using (bucket_id = 'school-files' and public.is_owner() and public.file_area(name) = 'playalong');
create policy "own folder"                 on storage.objects for all to authenticated
  using (bucket_id = 'school-files' and public.is_member() and public.file_area(name) = 'users'
         and split_part(name, '/', 2) = auth.uid()::text)
  with check (bucket_id = 'school-files' and public.is_member() and public.file_area(name) = 'users'
         and split_part(name, '/', 2) = auth.uid()::text);

-- 4) Put people on the list. `true` = owner (may add School's shared files); `false` = member (may see
--    them). Both get their own folder. Everything else anyone saves (progress, charts, originals, notes,
--    the practice log) is in app_data and is only ever theirs, list or no list.
--    Use the email each person signs in with. Run again later to add someone.
-- insert into public.members (email, owner) values ('you@example.com', true)   on conflict (email) do update set owner = excluded.owner;
-- insert into public.members (email, owner) values ('her@example.com', false)  on conflict (email) do nothing;
