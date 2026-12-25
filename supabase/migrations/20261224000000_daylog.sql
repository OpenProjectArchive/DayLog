-- Daylog. Every table has row level security; nothing is readable without signing in.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- ───────────────────────────── Synced tables ─────────────────────────────
-- Rows are written on the device first, so ids come from the client, deletions are kept as
-- `deleted_at`, and there are no foreign keys between these tables: a step may arrive before its goal.

create table public.categories (
  user_id uuid not null references auth.users on delete cascade,
  id text not null check (length(id) between 1 and 100),
  name text not null check (length(name) <= 100),
  color text not null check (length(color) <= 20),
  position double precision not null default 0,
  visibility text not null default 'private' check (visibility in ('private', 'friends')),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table public.goals (
  user_id uuid not null references auth.users on delete cascade,
  id text not null check (length(id) between 1 and 100),
  title text not null check (length(title) <= 500),
  why text not null default '' check (length(why) <= 5000),
  color text not null check (length(color) <= 20),
  category_id text,
  start_date date not null,
  due_date date,
  position double precision not null default 0,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table public.milestones (
  user_id uuid not null references auth.users on delete cascade,
  id text not null check (length(id) between 1 and 100),
  goal_id text not null,
  title text not null check (length(title) <= 500),
  due_date date,
  done_at timestamptz,
  position double precision not null default 0,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table public.tasks (
  user_id uuid not null references auth.users on delete cascade,
  id text not null check (length(id) between 1 and 100),
  title text not null check (length(title) <= 500),
  note text not null default '' check (length(note) <= 20000),
  category_id text not null,
  goal_id text,
  date date,
  start integer check (start between 0 and 1440),
  duration integer not null check (duration between 0 and 1440),
  done_at timestamptz,
  recurrence jsonb,
  reminder integer check (reminder between 0 and 10080),
  position double precision not null default 0,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table public.occurrences (
  user_id uuid not null references auth.users on delete cascade,
  id text not null check (length(id) between 1 and 200),
  task_id text not null,
  date date not null,
  done_at timestamptz,
  skipped boolean not null default false,
  start integer check (start between 0 and 1440),
  duration integer check (duration between 0 and 1440),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table public.habits (
  user_id uuid not null references auth.users on delete cascade,
  id text not null check (length(id) between 1 and 100),
  title text not null check (length(title) <= 500),
  color text not null check (length(color) <= 20),
  weekdays smallint[] not null,
  target integer not null check (target between 1 and 1000),
  start_date date not null,
  position double precision not null default 0,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table public.habit_logs (
  user_id uuid not null references auth.users on delete cascade,
  id text not null check (length(id) between 1 and 200),
  habit_id text not null,
  date date not null,
  count integer not null check (count >= 0),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table public.focus_sessions (
  user_id uuid not null references auth.users on delete cascade,
  id text not null check (length(id) between 1 and 100),
  task_id text,
  label text not null default '' check (length(label) <= 500),
  date date not null,
  started_at timestamptz not null,
  seconds integer not null check (seconds between 0 and 86400),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table public.reflections (
  user_id uuid not null references auth.users on delete cascade,
  id text not null check (length(id) between 1 and 100),
  date date not null,
  mood smallint check (mood between 1 and 5),
  good text not null default '' check (length(good) <= 20000),
  hard text not null default '' check (length(hard) <= 20000),
  tomorrow text not null default '' check (length(tomorrow) <= 5000),
  tomorrow_task_id text,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

-- The newest edit wins, whichever device reaches the server first. `synced_at` is the server's own
-- clock, so devices can ask for "everything since" without trusting each other's time.
create function private.stamp_synced() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- A device whose clock runs ahead must not win every later conflict.
  new.updated_at := least(new.updated_at, clock_timestamp() + interval '5 minutes');
  if tg_op = 'UPDATE' and new.updated_at <= old.updated_at then
    return null;
  end if;
  new.synced_at := clock_timestamp();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'categories', 'goals', 'milestones', 'tasks', 'occurrences',
    'habits', 'habit_logs', 'focus_sessions', 'reflections'
  ] loop
    execute format('create index on public.%I (user_id, synced_at, id)', t);
    execute format(
      'create trigger stamp before insert or update on public.%I
         for each row execute function private.stamp_synced()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- ───────────────────────────── People ─────────────────────────────

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null default '' check (length(display_name) <= 60),
  avatar_color text not null default 'periwinkle' check (length(avatar_color) <= 20),
  created_at timestamptz not null default now()
);

create table public.friendships (
  requester uuid not null references public.profiles on delete cascade,
  addressee uuid not null references public.profiles on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
-- One link per pair, whoever asked first.
create unique index friendships_pair on public.friendships
  (least(requester, addressee), greatest(requester, addressee));
create index on public.friendships (addressee);

create function private.new_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  loop
    begin
      insert into public.profiles (id, handle)
      values (new.id, 'user_' || substr(md5(gen_random_uuid()::text), 1, 8));
      return new;
    exception when unique_violation then
      -- The random handle was taken: draw again.
    end;
  end loop;
end $$;
create trigger daylog_new_profile after insert on auth.users
  for each row execute function private.new_profile();

-- Accounts that existed before Daylog was installed in this project.
insert into public.profiles (id, handle)
  select id, 'user_' || substr(md5(gen_random_uuid()::text), 1, 8) from auth.users;

create function private.are_friends(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester = auth.uid() and f.addressee = other)
        or (f.addressee = auth.uid() and f.requester = other))
  )
$$;

create function private.is_linked(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships f
    where (f.requester = auth.uid() and f.addressee = other)
       or (f.addressee = auth.uid() and f.requester = other)
  )
$$;

-- People are found by their exact handle only, so nobody can page through everyone.
create function public.find_profile(wanted text)
returns table (id uuid, handle text, display_name text, avatar_color text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.handle, p.display_name, p.avatar_color
  from public.profiles p where p.handle = lower(wanted)
$$;

create table public.day_shares (
  user_id uuid not null references public.profiles on delete cascade,
  date date not null,
  done integer not null check (done >= 0),
  total integer not null check (total >= done),
  strip jsonb not null check (length(strip::text) <= 20000),
  items jsonb not null check (length(items::text) <= 40000),
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

-- Friends see how today is going, not an archive.
create function private.trim_day_shares() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  delete from public.day_shares d where d.user_id = new.user_id and d.date < new.date - 7;
  return new;
end $$;
create trigger trim_old before insert on public.day_shares
  for each row execute function private.trim_day_shares();

create table public.cheers (
  from_user uuid not null references public.profiles on delete cascade,
  to_user uuid not null references public.profiles on delete cascade,
  date date not null,
  kind text not null check (kind in ('cheer', 'heart', 'flame')),
  created_at timestamptz not null default now(),
  primary key (from_user, to_user, date, kind)
);
create index on public.cheers (to_user, date);

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('milestone', 'goal')),
  title text not null check (length(title) <= 500),
  detail text not null default '' check (length(detail) <= 500),
  created_at timestamptz not null default now()
);
create index on public.activities (user_id, created_at desc);

create table public.push_tokens (
  token text primary key check (length(token) <= 200),
  user_id uuid not null references public.profiles on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  language text not null default 'ko' check (language in ('ko', 'en')),
  updated_at timestamptz not null default now()
);
create index on public.push_tokens (user_id);

do $$
declare t text;
begin
  foreach t in array array['profiles', 'friendships', 'day_shares', 'cheers', 'activities', 'push_tokens'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

grant select, update (handle, display_name, avatar_color) on public.profiles to authenticated;
create policy "self and linked people" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.is_linked(id));
create policy "edit self" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

grant select, delete, insert (requester, addressee), update (status) on public.friendships to authenticated;
create policy "own links" on public.friendships for select to authenticated
  using ((select auth.uid()) in (requester, addressee));
create policy "ask" on public.friendships for insert to authenticated
  with check (requester = (select auth.uid()) and status = 'pending');
create policy "answer" on public.friendships for update to authenticated
  using (addressee = (select auth.uid())) with check (addressee = (select auth.uid()) and status = 'accepted');
create policy "leave" on public.friendships for delete to authenticated
  using ((select auth.uid()) in (requester, addressee));

grant select, insert, update, delete on public.day_shares to authenticated;
create policy "own day" on public.day_shares for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "friends look" on public.day_shares for select to authenticated
  using (private.are_friends(user_id));

grant select, delete, insert (from_user, to_user, date, kind) on public.cheers to authenticated;
create policy "sent, received, or on a friend's day" on public.cheers for select to authenticated
  using ((select auth.uid()) in (from_user, to_user) or private.are_friends(to_user));
create policy "cheer a friend" on public.cheers for insert to authenticated
  with check (
    from_user = (select auth.uid()) and private.are_friends(to_user)
    and date between current_date - 1 and current_date + 1
  );
create policy "take back" on public.cheers for delete to authenticated
  using (from_user = (select auth.uid()));

grant select, delete, insert (user_id, kind, title, detail) on public.activities to authenticated;
create policy "own and friends" on public.activities for select to authenticated
  using (user_id = (select auth.uid()) or private.are_friends(user_id));
create policy "post own" on public.activities for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "remove own" on public.activities for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, delete on public.push_tokens to authenticated;
create policy "own phones" on public.push_tokens for all to authenticated
  using (user_id = (select auth.uid()));

-- A phone keeps its token when someone else signs in on it, so the row has to change hands.
create function public.save_push_token(new_token text, new_platform text, new_language text)
returns void language sql security definer set search_path = '' as $$
  insert into public.push_tokens (token, user_id, platform, language)
  select new_token, auth.uid(), new_platform, new_language where auth.uid() is not null
  on conflict (token) do update
    set user_id = excluded.user_id, platform = excluded.platform,
        language = excluded.language, updated_at = now()
$$;

-- ───────────────────────────── Limits ─────────────────────────────

create table private.ai_usage (
  user_id uuid not null references auth.users on delete cascade,
  day date not null default current_date,
  count integer not null default 1,
  primary key (user_id, day)
);

-- Counts one AI request; false once today's allowance is used up.
create function public.use_ai_request() returns boolean
language plpgsql security definer set search_path = '' as $$
declare used integer;
begin
  if auth.uid() is null then return false; end if;
  insert into private.ai_usage as u (user_id) values (auth.uid())
  on conflict (user_id, day) do update set count = u.count + 1
  returning count into used;
  return used <= 40;
end $$;

create table private.notices (
  from_user uuid not null references auth.users on delete cascade,
  to_user uuid not null references auth.users on delete cascade,
  kind text not null,
  sent_at timestamptz not null default now(),
  primary key (from_user, to_user, kind)
);

-- True when this person may notify `recipient` now: the thing they announce really happened, and
-- the same kind of message was not sent in the last ten minutes.
create function public.claim_notice(recipient uuid, notice text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  happened boolean;
begin
  happened := case notice
    when 'request' then exists (
      select 1 from public.friendships f
      where f.requester = me and f.addressee = recipient and f.status = 'pending')
    when 'accepted' then exists (
      select 1 from public.friendships f
      where f.requester = recipient and f.addressee = me and f.status = 'accepted')
    when 'cheer' then private.are_friends(recipient) and exists (
      select 1 from public.cheers c
      where c.from_user = me and c.to_user = recipient and c.created_at > now() - interval '5 minutes')
    else false
  end;
  if not happened then return false; end if;
  insert into private.notices as n (from_user, to_user, kind) values (me, recipient, notice)
  on conflict (from_user, to_user, kind) do update set sent_at = now()
    where n.sent_at < now() - interval '10 minutes';
  return found;
end $$;

-- Functions are callable by everyone unless told otherwise.
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.are_friends, private.is_linked to authenticated;
revoke all on function
  public.find_profile, public.save_push_token, public.use_ai_request, public.claim_notice
  from public, anon;
grant execute on function
  public.find_profile, public.save_push_token, public.use_ai_request, public.claim_notice
  to authenticated;

-- Edge functions work as the service role; newer projects no longer grant it access by default.
grant select, delete on public.push_tokens to service_role;
grant select on public.profiles to service_role;

-- ───────────────────────────── Live updates ─────────────────────────────

alter publication supabase_realtime add table
  public.tasks, public.occurrences, public.habit_logs, public.reflections, public.goals,
  public.milestones, public.friendships, public.day_shares, public.cheers;
