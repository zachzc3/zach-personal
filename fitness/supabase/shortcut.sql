-- Lets an iPhone Shortcut add steps, weight and blood pressure without opening the app.
-- Paste all of this into the SQL Editor of the SETLOG project and press Run. Run schema.sql first.
-- The first run shows your private key ONCE. Running this again keeps that key.
-- Lost the key? Run this line by itself, then run all of this again:  delete from public.fit_key;
-- That key can only add steps, weight and blood pressure. It can't read, change or remove anything else.

create table if not exists public.fit_key (
  key_hash   text primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.fit_key enable row level security;
revoke all on public.fit_key from public, anon, authenticated, service_role;

-- Reads the date and time out of what the Shortcuts app sends, such as "Dec 23, 2026 at 1:15 AM" or "2026-12-23T01:15:00-05:00"
create or replace function public.fit_when(t text, other_day date) returns timestamp
language plpgsql stable set search_path = '' as $$
declare d date := other_day; m text[]; h int;
begin
  t := btrim(t, E' \n\r\t');
  if t ~ '^\d{4}-\d{2}-\d{2}' then d := left(t, 10)::date;
  elsif t ~ '^[A-Za-z]{3,9} \d{1,2}, \d{4}' then d := substring(t from '^[A-Za-z]{3,9} \d{1,2}, \d{4}')::date;
  end if;
  m := regexp_match(t, '(\d{1,2}):(\d{2})(?::\d{2})?[^0-9A-Za-z]*([AaPp][Mm])?');
  h := coalesce(m[1]::int, 0);
  if m[3] is not null then h := h % 12 + case when lower(m[3]) = 'pm' then 12 else 0 end; end if;
  return d + make_time(h, coalesce(m[2]::int, 0), 0);
exception when others then return null;
end $$;
revoke all on function public.fit_when(text, date) from public, anon, authenticated, service_role;

-- Pairs each start time with its count. A list arrives as lines of text, or as a JSON list.
create or replace function public.fit_pieces(sent jsonb, other_day date) returns table (at timestamp, n numeric)
language sql stable set search_path = '' as $$
  with lines as (
    select name, array_remove(regexp_split_to_array(btrim(case jsonb_typeof(sent->name) when 'array'
      then (select string_agg(x, E'\n') from jsonb_array_elements_text(sent->name) x) else coalesce(sent->>name, '') end, E' \n\r\t'), '\s*\n\s*'), '') as list
    from unnest(array['times', 'counts']) name)
  select case when t.v ~ '\d:\d\d' then public.fit_when(t.v, other_day) end,
         replace(substring(c.v from '^(\d[\d,]{0,8}(?:\.\d+)?)(?:\s*(?:count|steps))?$'), ',', '')::numeric
  from (select u.v, u.i from lines, unnest(list) with ordinality u(v, i) where name = 'times') t
  full join (select u.v, u.i from lines, unnest(list) with ordinality u(v, i) where name = 'counts') c on c.i = t.i
$$;
revoke all on function public.fit_pieces(jsonb, date) from public, anon, authenticated, service_role;

-- Pairs blood pressure readings with their times. The three lists must be in the same order.
create or replace function public.fit_readings(sent jsonb, other_day date) returns table (at timestamp, sys int, dia int)
language sql stable set search_path = '' as $$
  with lines as (
    select name, array_remove(regexp_split_to_array(btrim(case jsonb_typeof(sent->name) when 'array'
      then (select string_agg(x, E'\n') from jsonb_array_elements_text(sent->name) x) else coalesce(sent->>name, '') end, E' \n\r\t'), '\s*\n\s*'), '') as list
    from unnest(array['bptimes', 'sys', 'dia']) name),
  each_line as (select name, u.v, u.i from lines, unnest(list) with ordinality u(v, i))
  select max(case when name = 'bptimes' and v ~ '\d:\d\d' then public.fit_when(v, other_day) end),
         max(case when name = 'sys' then round(substring(v from '^(\d{2,3}(?:\.\d+)?)(?:\s*mm\s?Hg)?$')::numeric) end)::int,
         max(case when name = 'dia' then round(substring(v from '^(\d{2,3}(?:\.\d+)?)(?:\s*mm\s?Hg)?$')::numeric) end)::int
  from each_line group by i
$$;
revoke all on function public.fit_readings(jsonb, date) from public, anon, authenticated, service_role;

-- Receives { key, date, steps, weight, weighed, times, counts, sys, dia, bptimes }. Only key and date are required.
-- weighed: when you weighed in. times and counts: one line for each piece of yesterday's steps.
-- sys, dia and bptimes: one line for each blood pressure reading (top number, bottom number, when).
-- Steps are yesterday's total; weight is today's, in pounds unless it says kg.
-- It always answers with a sentence, because the Shortcut shows it on the phone.
create or replace function public.fit_send(jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid; day date; raw text; part text[]; num numeric; quarters jsonb; pieces int; matched int; total numeric; seen timestamp; kg numeric; last_kg numeric;
  readings int; fine int; latest record;
  item text; old jsonb; fresh jsonb; done text[] := '{}'; bad text[] := '{}';
begin
  select k.user_id into owner_id from public.fit_key k
    where k.key_hash = encode(sha256(convert_to(btrim(coalesce($1->>'key', ''), E' \n\r\t'), 'UTF8')), 'hex');
  if owner_id is null then return 'Fitness: wrong key. Nothing was saved.'; end if;

  -- The phone's own date, because the server runs on another time zone
  raw := btrim(coalesce($1->>'date', ''), E' \n\r\t');
  day := public.fit_when(raw, null)::date;
  if day is null or abs(day - (now() at time zone 'utc')::date) > 1 then
    return 'Fitness: the date is missing or wrong. Set "date" to Current Date. Nothing was saved.';
  end if;

  raw := btrim(coalesce($1->>'steps', ''), E' \n\r\t');
  if raw <> '' then
    part := regexp_match(raw, '^(\d{1,3}(?:,\d{3})+|\d{1,9})(\.\d+)?\s*(?:count|steps)?$', 'i');
    num := round((replace(part[1], ',', '') || coalesce(part[2], ''))::numeric);
    if num is null or num > 200000 then bad := bad || 'Steps didn''t look right.'::text;
    elsif num > 0 then -- Shortcuts adds up "no samples" as 0
      -- Steps through the day, as 96 quarter hours. Used only if the pieces add up to the total.
      select count(*), count(n) filter (where at::date = day - 1), sum(n) into pieces, matched, total from public.fit_pieces($1, day - 1);
      if pieces > 0 then
        if pieces = matched and pieces <= 3000 and abs(total - num) <= greatest(2, num * 0.01) then
          select jsonb_agg(coalesce(p.n, 0) order by i) into quarters from generate_series(0, 95) i left join (
            select (extract(hour from at) * 4 + floor(extract(minute from at) / 15))::int as slot, round(sum(n)) as n
            from public.fit_pieces($1, day - 1) group by 1) p on p.slot = i;
        else bad := bad || 'The steps through the day didn''t match the total, so they were left out.'::text;
        end if;
      end if;
      item := 'body/activity/' || (day - 1);
      select value into old from public.fit_items where user_id = owner_id and id = item and not deleted;
      -- A day from a Garmin file has calories too, and is the better source
      if coalesce(old->>'kcal', '') <> '' and coalesce(old->>'steps', '') <> '' then
        done := done || ('steps for ' || to_char(day - 1, 'FMMon FMDD') || ' were already there from Garmin')::text;
        fresh := old;
      else
        fresh := '{"kcal":null,"active":null,"rhr":null}'::jsonb || coalesce(old, '{}') || jsonb_build_object('steps', num);
        done := done || (to_char(num, 'FM999,999') || ' steps for ' || to_char(day - 1, 'FMMon FMDD'))::text;
      end if;
      if quarters is not null then fresh := fresh || jsonb_build_object('quarters', quarters); end if;
      insert into public.fit_items as f (user_id, id, value) values (owner_id, item, fresh)
        on conflict (user_id, id) do update set value = excluded.value, deleted = false
        where f.deleted or f.value is distinct from excluded.value;
    end if;
  end if;

  raw := btrim(coalesce($1->>'weight', ''), E' \n\r\t');
  if raw <> '' then
    part := regexp_match(raw, '^(\d{1,4})(\.\d+)?\s*(lb|lbs|kg)?$', 'i');
    num := (part[1] || coalesce(part[2], ''))::numeric;
    kg := round(case when lower(part[3]) = 'kg' then num else num / 2.2046226 end, 4);
    -- Kilograms sent as pounds could still be a possible weight, so compare it with the last one
    select case when jsonb_typeof(value) = 'number' then value::text::numeric else (value->>'kg')::numeric end into last_kg
      from public.fit_items
      where user_id = owner_id and not deleted and (id like 'body/body/%' or id like 'food/weights/%')
        and right(id, 10) <= day::text and coalesce(value->>'kg', case when jsonb_typeof(value) = 'number' then 'x' end) is not null
      order by right(id, 10) desc, id limit 1;
    if num = 0 then null;
    elsif kg is null or kg < 20 or kg > 350 then bad := bad || 'Weight didn''t look right.'::text;
    elsif abs(kg / nullif(last_kg, 0) - 1) > 0.2 then
      bad := bad || 'Weight was left out: it''s more than 20% away from your last one. Check that it''s in pounds.'::text;
    else
      item := 'body/body/' || day; old := null;
      select value into old from public.fit_items where user_id = owner_id and id = item and not deleted;
      -- The same weight, allowing for rounding, keeps the body fat from the scale file
      fresh := case when abs((old->>'kg')::numeric - kg) < 0.06 then old
        else jsonb_build_object('kg', kg, 'fat', null, 'muscleKg', null, 'bmi', null) end;
      -- The time is kept with the weight it belongs to, in case the weight is changed by hand later
      raw := btrim(coalesce($1->>'weighed', ''), E' \n\r\t');
      seen := case when raw ~ '\d:\d\d' then public.fit_when(raw, day) end;
      if seen::date = day then fresh := fresh || jsonb_build_object('weighed', jsonb_build_object('at', to_char(seen, 'HH24:MI'), 'kg', fresh->'kg')); end if;
      insert into public.fit_items as f (user_id, id, value) values (owner_id, item, fresh)
        on conflict (user_id, id) do update set value = excluded.value, deleted = false
        where f.deleted or f.value is distinct from excluded.value;
      done := done || (case when lower(part[3]) = 'kg' then round(num, 1) || ' kg' else round(num, 1) || ' lb' end || ' for ' || to_char(day, 'FMMon FMDD')
        || case when seen::date = day then to_char(seen, ' "at" FMHH12:MI AM') else '' end)::text;
    end if;
  end if;

  if concat($1->>'sys', $1->>'dia') ~ '\S' then
    -- The same limits as the app. Every line has to make sense, because one missing line would mix up the pairs.
    select count(*), count(*) filter (where b.sys between 50 and 300 and b.dia between 30 and 200 and b.sys > b.dia and b.at::date between day - 31 and day)
      into readings, fine from public.fit_readings($1, day) b;
    if readings <> fine or readings > 500 then
      -- Show what arrived, so a wrong box in the Shortcut is easy to spot
      select bad || ('Blood pressure was left out: the top numbers, bottom numbers and times didn''t line up. Your phone sent '
        || string_agg(f || ' = ' || coalesce(nullif(left(regexp_replace(btrim($1->>f, E' \n\r\t'), '\s*\n\s*', ' / ', 'g'), 45), ''), 'nothing'), ', ' order by i) || '.')::text
        into bad from unnest(array['sys', 'dia', 'bptimes']) with ordinality u(f, i);
    else
      -- A reading that's already there is left alone, so one deleted in the app stays deleted
      insert into public.fit_items (user_id, id, value)
        select owner_id, 'body/bp/' || concat_ws('_', b.at::date, b.minutes, b.sys, b.dia),
          jsonb_build_object('date', b.at::date, 'minutes', b.minutes, 'sys', b.sys, 'dia', b.dia, 'pulse', null)
        from (select distinct r.at::date as at, (extract(hour from r.at) * 60 + extract(minute from r.at))::int as minutes, r.sys, r.dia from public.fit_readings($1, day) r) b
        on conflict (user_id, id) do nothing;
      select * into latest from public.fit_readings($1, day) b order by b.at desc limit 1;
      done := done || ('blood pressure ' || latest.sys || '/' || latest.dia || ' for ' || to_char(latest.at, 'FMMon FMDD "at" FMHH12:MI AM')
        || case when readings > 1 then ' (' || readings || ' readings)' else '' end)::text;
    end if;
  end if;

  return case
    when cardinality(done) > 0 then 'Fitness: ' || array_to_string(done, ', ') || '.'
    when cardinality(bad) > 0 then 'Fitness: nothing was saved.'
    else 'Fitness: no numbers arrived. Unlock the phone and check that Shortcuts can read Health.' end
    || case when cardinality(bad) > 0 then ' ' || array_to_string(bad, ' ') else '' end;
end $$;
revoke all on function public.fit_send(jsonb) from public, authenticated, service_role;
grant execute on function public.fit_send(jsonb) to anon;

-- Only a scrambled copy of the key is stored, so it can't be looked up later
create or replace function pg_temp.fit_new_key() returns text language plpgsql as $$
declare
  owner_id uuid; key text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if (select count(distinct user_id) from public.fit_items) <> 1 then
    raise exception 'Expected exactly one account with fitness data. Sign in to the Fitness app first, then run this again.';
  end if;
  if exists (select 1 from public.fit_key) then return 'Updated. The key you already have still works.'; end if;
  select user_id into owner_id from public.fit_items limit 1;
  insert into public.fit_key (key_hash, user_id) values (encode(sha256(convert_to(key, 'UTF8')), 'hex'), owner_id);
  return key;
end $$;
select pg_temp.fit_new_key() as "your private key (don't share it)";
