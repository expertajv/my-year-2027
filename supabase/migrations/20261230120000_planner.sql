-- One row per piece of the planner (settings, goals, day:2027-01-01, ...).
-- Small rows mean an edit uploads only what changed, and two devices editing
-- different days never touch the same row.
create table if not exists public.planner_parts (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  part       text        not null check (part ~ '^[a-zA-Z]{1,40}(:[0-9]{4}-[0-9]{2}-[0-9]{2})?$'),
  value      jsonb       check (value is null or octet_length(value::text) < 1000000),
  rev        bigint      not null default 1,
  updated_at timestamptz not null default now(),
  primary key (user_id, part)
);

alter table public.planner_parts enable row level security;

drop policy if exists "read own planner" on public.planner_parts;
create policy "read own planner" on public.planner_parts
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "add to own planner" on public.planner_parts;
create policy "add to own planner" on public.planner_parts
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "change own planner" on public.planner_parts;
create policy "change own planner" on public.planner_parts
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.planner_parts from anon, authenticated;
grant select, insert, update on public.planner_parts to authenticated;

-- Saves parts, but only over the revision the device last saw. If another
-- device got there first, that part comes back with saved = false and the
-- current value, so the app can merge and try again.
create or replace function public.save_parts(changes jsonb)
returns table (part text, rev bigint, value jsonb, saved boolean)
language plpgsql security invoker set search_path = ''
as $$
#variable_conflict use_column
declare
  c jsonb;
  new_value jsonb;
  new_rev bigint;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  for c in select e from jsonb_array_elements(changes) e order by e ->> 'part' loop
    new_value := nullif(c -> 'value', 'null'::jsonb);
    new_rev := null;
    if (c ->> 'base_rev')::bigint = 0 then
      insert into public.planner_parts as p (user_id, part, value)
      values (auth.uid(), c ->> 'part', new_value)
      on conflict do nothing
      returning p.rev into new_rev;
    else
      update public.planner_parts p
         set value = new_value, rev = p.rev + 1, updated_at = now()
       where p.user_id = auth.uid() and p.part = c ->> 'part' and p.rev = (c ->> 'base_rev')::bigint
      returning p.rev into new_rev;
    end if;
    if new_rev is not null then
      return query select c ->> 'part', new_rev, null::jsonb, true;
    else
      return query select p.part, p.rev, p.value, false
        from public.planner_parts p where p.user_id = auth.uid() and p.part = c ->> 'part';
    end if;
  end loop;
end;
$$;
revoke all on function public.save_parts(jsonb) from public, anon;
grant execute on function public.save_parts(jsonb) to authenticated;

-- Live updates to other open devices.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'planner_parts') then
    alter publication supabase_realtime add table public.planner_parts;
  end if;
end $$;
