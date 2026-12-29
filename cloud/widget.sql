-- The garden widget's way in (calendar/widget.js). Run cloud/setup.sql first; this is safe to run again.
--
-- An iPhone widget can't sign in, so an account can be given a feed: a random id that stands for it.
-- Whoever knows the id can read that account's "widget" document's days, that is, the names of what is on
-- the Calendar and whether each is done. They can read nothing else and change nothing. An account with no
-- feed is not reachable this way at all.
--
-- The id is a private address, so never commit one here.
--   Give a feed:  the insert at the bottom, with a new id (select gen_random_uuid();)
--   Take it away: delete from public.widget_feeds;

create table if not exists public.widget_feeds (
  feed    uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade
);
alter table public.widget_feeds enable row level security;     -- and no policy: only the function reads it
revoke all on public.widget_feeds from anon, authenticated;

create or replace function public.widget_days(id uuid) returns jsonb
  language sql stable security definer set search_path = public as
  $$ select d.data -> 'days' from public.widget_feeds f
     join public.app_data d on d.user_id = f.user_id and d.app = 'widget'
     where f.feed = widget_days.id $$;
revoke all on function public.widget_days(uuid) from public;
grant execute on function public.widget_days(uuid) to anon, authenticated;
notify pgrst, 'reload schema';

-- insert into public.widget_feeds (feed, user_id)
--   select 'the-new-id', u.id from auth.users u join public.members m on lower(m.email) = lower(u.email)
--   where m.owner limit 1 on conflict do nothing;
