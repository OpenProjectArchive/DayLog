-- Steps, routines, a photo a day, focusing together and habits kept with friends.

alter table public.tasks
  add column steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array' and length(steps::text) <= 200000),
  add column steps_done jsonb not null default '[]' check (jsonb_typeof(steps_done) = 'array' and length(steps_done::text) <= 20000);
alter table public.occurrences
  add column steps_done jsonb not null default '[]' check (jsonb_typeof(steps_done) = 'array' and length(steps_done::text) <= 20000);
alter table public.habits add column shared_id uuid;
alter table public.reflections add column photo text check (photo ~ '^[A-Za-z0-9-]{1,100}$');

create table public.routines (
  user_id uuid not null references auth.users on delete cascade,
  id text not null check (length(id) between 1 and 100),
  title text not null check (length(title) <= 500),
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array' and length(items::text) <= 400000),
  position double precision not null default 0,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);
create index on public.routines (user_id, synced_at, id);
create trigger stamp before insert or update on public.routines
  for each row execute function private.stamp_synced();
alter table public.routines enable row level security;
revoke all on public.routines from public, anon, authenticated;
grant select, insert, update on public.routines to authenticated;
create policy "own rows" on public.routines for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ───────────────────────────── Photos ─────────────────────────────
-- Kept as `<user id>/<photo id>.jpg` in a private bucket. Friends never see them.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('photos', 'photos', false, 3145728, array['image/jpeg']);
create policy "own photos" on storage.objects for all to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ───────────────────────────── Focusing together ─────────────────────────────
-- One row while someone's timer runs. It says when it ends, never what they work on.

create table public.focus_now (
  user_id uuid primary key references public.profiles on delete cascade,
  -- People who joined each other share a room.
  room uuid not null,
  ends_at timestamptz not null
);
alter table public.focus_now enable row level security;
revoke all on public.focus_now from public, anon, authenticated;
grant select, insert, update, delete on public.focus_now to authenticated;
create policy "own timer" on public.focus_now for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and ends_at < now() + interval '1 day');
create policy "friends look" on public.focus_now for select to authenticated
  using (private.are_friends(user_id));

-- ───────────────────────────── Habits kept together ─────────────────────────────

create table public.shared_habits (
  id uuid primary key,
  owner uuid not null references public.profiles on delete cascade,
  title text not null check (length(title) <= 500),
  color text not null check (length(color) <= 20),
  weekdays smallint[] not null,
  target integer not null check (target between 1 and 1000),
  created_at timestamptz not null default now()
);
create index on public.shared_habits (owner);

create table public.shared_habit_members (
  habit_id uuid not null references public.shared_habits on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  joined boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (habit_id, user_id)
);
create index on public.shared_habit_members (user_id);

create table public.shared_habit_days (
  habit_id uuid not null,
  user_id uuid not null,
  date date not null,
  done boolean not null,
  primary key (habit_id, user_id, date),
  foreign key (habit_id, user_id) references public.shared_habit_members on delete cascade
);

create function private.owns_habit(habit uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shared_habits h where h.id = habit and h.owner = auth.uid())
$$;
create function private.in_habit(habit uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shared_habit_members m where m.habit_id = habit and m.user_id = auth.uid())
$$;
create function private.joined_habit(habit uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.shared_habit_members m where m.habit_id = habit and m.user_id = auth.uid() and m.joined)
$$;
create function private.shares_habit(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.shared_habit_members mine
    join public.shared_habit_members theirs using (habit_id)
    where mine.user_id = auth.uid() and theirs.user_id = other)
$$;

-- The last weeks are enough to cheer each other on.
create function private.trim_shared_days() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.shared_habit_days d
    where d.habit_id = new.habit_id and d.user_id = new.user_id and d.date < new.date - 31;
  return new;
end $$;
create trigger trim_old before insert on public.shared_habit_days
  for each row execute function private.trim_shared_days();

-- Two people who stop being friends also leave each other's habits.
create function private.part_ways() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.shared_habit_members m using public.shared_habits h
    where h.id = m.habit_id
      and ((h.owner = old.requester and m.user_id = old.addressee)
        or (h.owner = old.addressee and m.user_id = old.requester));
  return old;
end $$;
create trigger part_ways after delete on public.friendships
  for each row execute function private.part_ways();

do $$
declare t text;
begin
  foreach t in array array['shared_habits', 'shared_habit_members', 'shared_habit_days'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

grant select, delete, insert (id, owner, title, color, weekdays, target) on public.shared_habits to authenticated;
create policy "members" on public.shared_habits for select to authenticated
  using (owner = (select auth.uid()) or private.in_habit(id));
create policy "start" on public.shared_habits for insert to authenticated
  with check (owner = (select auth.uid()));
create policy "end" on public.shared_habits for delete to authenticated
  using (owner = (select auth.uid()));

grant select, delete, insert (habit_id, user_id, joined), update (joined) on public.shared_habit_members to authenticated;
create policy "members" on public.shared_habit_members for select to authenticated
  using (user_id = (select auth.uid()) or private.owns_habit(habit_id) or private.in_habit(habit_id));
create policy "invite" on public.shared_habit_members for insert to authenticated
  with check (
    private.owns_habit(habit_id)
    and ((user_id = (select auth.uid()) and joined) or (private.are_friends(user_id) and not joined))
  );
create policy "join" on public.shared_habit_members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and joined);
create policy "leave" on public.shared_habit_members for delete to authenticated
  using (user_id = (select auth.uid()) or private.owns_habit(habit_id));

grant select, insert, update, delete on public.shared_habit_days to authenticated;
create policy "own days" on public.shared_habit_days for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and private.joined_habit(habit_id));
create policy "members look" on public.shared_habit_days for select to authenticated
  using (private.joined_habit(habit_id));

-- Someone invited by a friend can meet people they are not friends with.
create policy "people in the same habit" on public.profiles for select to authenticated
  using (private.shares_habit(id));

-- ───────────────────────────── Notices ─────────────────────────────

create or replace function public.claim_notice(recipient uuid, notice text) returns boolean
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
    when 'focus' then private.are_friends(recipient) and exists (
      select 1 from public.focus_now n where n.user_id = me and n.ends_at > now())
    when 'habit' then exists (
      select 1 from public.shared_habit_members m join public.shared_habits h on h.id = m.habit_id
      where h.owner = me and m.user_id = recipient and not m.joined)
    else false
  end;
  if not happened then return false; end if;
  insert into private.notices as n (from_user, to_user, kind) values (me, recipient, notice)
  on conflict (from_user, to_user, kind) do update set sent_at = now()
    where n.sent_at < now() - interval '10 minutes';
  return found;
end $$;

revoke all on function
  private.owns_habit, private.in_habit, private.joined_habit, private.shares_habit,
  private.trim_shared_days, private.part_ways
  from public, anon, authenticated;
grant execute on function
  private.owns_habit, private.in_habit, private.joined_habit, private.shares_habit
  to authenticated;

alter publication supabase_realtime add table
  public.routines, public.focus_now, public.shared_habits, public.shared_habit_members, public.shared_habit_days;
