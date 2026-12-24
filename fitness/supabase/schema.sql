-- Fitness sync: paste all of this into the SQL Editor of the SETLOG project and press Run.
-- Safe to run again. It doesn't change or remove anything SETLOG already saved there.

create table if not exists public.fit_items (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id         text not null check (char_length(id) <= 300),
  value      jsonb,
  deleted    boolean not null default false,
  rev        bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- Every save gets the next number, so a device can ask for "everything since number N"
create sequence if not exists public.fit_items_rev;
revoke all on sequence public.fit_items_rev from anon, authenticated;

create or replace function public.fit_items_stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.rev := nextval('public.fit_items_rev');
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.fit_items_stamp() from public, anon, authenticated;

drop trigger if exists fit_items_stamp on public.fit_items;
create trigger fit_items_stamp before insert or update on public.fit_items
  for each row execute function public.fit_items_stamp();

create index if not exists fit_items_user_rev on public.fit_items (user_id, rev);

-- Each account can only see and change its own rows. Signed-out visitors get nothing.
alter table public.fit_items enable row level security;
revoke all on public.fit_items from anon, authenticated;
grant select, insert, update on public.fit_items to authenticated;

drop policy if exists "own fitness: read" on public.fit_items;
drop policy if exists "own fitness: add" on public.fit_items;
drop policy if exists "own fitness: change" on public.fit_items;
create policy "own fitness: read" on public.fit_items for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own fitness: add" on public.fit_items for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own fitness: change" on public.fit_items for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Shows whether both tables are locked down. This only looks; it changes nothing.
select c.relname as table_name, c.relrowsecurity as protected,
       (select string_agg(p.policyname || ': ' || coalesce(p.qual, p.with_check), ' | ')
          from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as rules
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('kv_store', 'fit_items');
