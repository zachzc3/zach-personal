-- Lets an iPhone Shortcut add health numbers (steps, weight, blood pressure, sleep and more) without opening the app.
-- Paste all of this into the SQL Editor of the SETLOG project and press Run. Run schema.sql first.
-- The first run shows your private key ONCE. Running this again keeps that key.
-- Lost the key? Run this line by itself, then run all of this again:  delete from public.fit_key;
-- That key can only add those numbers. It can't read, change or remove anything else.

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

-- One field's lines, numbered. A list arrives as lines of text, or as a JSON list.
create or replace function public.fit_lines(sent jsonb, name text) returns table (i bigint, v text)
language sql stable set search_path = '' as $$
  select row_number() over (order by u.n), u.v from unnest(regexp_split_to_array(btrim(case jsonb_typeof(sent->name) when 'array'
    then (select string_agg(x, E'\n') from jsonb_array_elements_text(sent->name) x) else coalesce(sent->>name, '') end, E' \n\r\t'), '\s*\n\s*')) with ordinality u(v, n)
  where u.v <> ''
$$;
revoke all on function public.fit_lines(jsonb, text) from public, anon, authenticated, service_role;

-- Pairs each piece of sleep with its start and end, and names its stage
create or replace function public.fit_sleep(sent jsonb, other_day date) returns table (stage text, a timestamp, b timestamp)
language sql stable set search_path = '' as $$
  select case when s.v ~* 'awake' then 'awake' when s.v ~* 'deep' then 'deep' when s.v ~* '\mrem\M' then 'rem' when s.v ~* 'core|light' then 'light'
           when s.v ~* 'bed' then 'bed' when s.v ~* 'asleep|unspecified' then 'asleep' end,
         case when x.v ~ '\d:\d\d' then public.fit_when(x.v, other_day) end, case when y.v ~ '\d:\d\d' then public.fit_when(y.v, other_day) end
  from public.fit_lines(sent, 'sleep') s full join public.fit_lines(sent, 'sleepstart') x on x.i = s.i full join public.fit_lines(sent, 'sleepend') y on y.i = coalesce(s.i, x.i)
$$;
revoke all on function public.fit_sleep(jsonb, date) from public, anon, authenticated, service_role;

-- Adds up a field's lines, such as calories. Null if any line isn't a plain number.
create or replace function public.fit_total(sent jsonb, name text) returns numeric
language sql stable set search_path = '' as $$
  select case when count(*) = count(n) then sum(n) end
  from (select replace(substring(l.v from '(?i)^(\d[\d,]{0,8}(?:\.\d+)?)(?:\s*(?:k?cal|kilocalories))?$'), ',', '')::numeric n from public.fit_lines(sent, name) l) x
$$;
revoke all on function public.fit_total(jsonb, text) from public, anon, authenticated, service_role;

-- What each kind of workout is called in the app. Lifting gives 'lift', and anything that isn't cardio gives nothing.
create or replace function public.fit_kind(t text) returns text
language sql immutable set search_path = '' as $$
  select k from (select regexp_replace(lower(t), '[^a-z]', '', 'g') as x) q, lateral (select case
    when x ~ 'strength' then 'lift' when x ~ 'walk' then 'Walk' when x ~ 'run' then 'Run' when x ~ 'hik' then 'Hike' when x ~ 'cycling|biking' then 'Ride'
    when x ~ 'stair|stepmill' then 'Stairs' when x ~ 'elliptical' then 'Elliptical' when x ~ 'rowing' then 'Row' when x ~ 'swim' then 'Swim' when x ~ 'dance' then 'Dance'
    when x ~ 'tabletennis' then 'Table tennis' when x ~ 'tennis' then 'Tennis' when x ~ 'pickleball' then 'Pickleball' when x ~ 'basketball' then 'Basketball'
    when x ~ 'soccer' then 'Soccer' when x ~ 'volleyball' then 'Volleyball' when x ~ 'interval|hiit' then 'HIIT' when x ~ 'jumprope' then 'Jump rope' when x ~ 'mixedcardio' then 'Cardio' end as k) r
$$;
revoke all on function public.fit_kind(text) from public, anon, authenticated, service_role;

-- Lines up each workout's type, start, end, app and distance. The app and distance are used only if every workout has one.
create or replace function public.fit_workouts(sent jsonb, other_day date) returns table (i bigint, kind text, type text, a timestamp, b timestamp, src text, km numeric)
language sql stable set search_path = '' as $$
  with n as (select count(*) as n from public.fit_lines(sent, 'cardio'))
  select t.i, public.fit_kind(t.v), t.v, case when x.v ~ '\d:\d\d' then public.fit_when(x.v, other_day) end, case when y.v ~ '\d:\d\d' then public.fit_when(y.v, other_day) end,
    case when (select count(*) from public.fit_lines(sent, 'cardiosource')) = n.n then s.v end,
    case when (select count(*) from public.fit_lines(sent, 'cardiodistance')) = n.n then round(
      replace(substring(d.v from '^(\d[\d,]{0,8}(?:\.\d+)?)\s*(?:mi|km|m|yd|ft)$'), ',', '')::numeric
      * case substring(d.v from '[a-z]+$') when 'km' then 1 when 'mi' then 1.609344 when 'm' then 0.001 when 'yd' then 0.0009144 when 'ft' then 0.0003048 end, 2) end
  from public.fit_lines(sent, 'cardio') t full join public.fit_lines(sent, 'cardiostart') x on x.i = t.i full join public.fit_lines(sent, 'cardioend') y on y.i = coalesce(t.i, x.i) cross join n
    left join public.fit_lines(sent, 'cardiosource') s on s.i = t.i left join public.fit_lines(sent, 'cardiodistance') d on d.i = t.i
$$;
revoke all on function public.fit_workouts(jsonb, date) from public, anon, authenticated, service_role;

-- Pairs a field's numbers with their times, for a box that covers several days
create or replace function public.fit_dated(sent jsonb, nums text, times text, other_day date) returns table (at timestamp, n numeric)
language sql stable set search_path = '' as $$
  select case when t.v ~ '\d:\d\d' then public.fit_when(t.v, other_day) end,
    replace(substring(l.v from '(?i)^(\d[\d,]{0,8}(?:\.\d+)?)(?:\s*(?:k?cal|kilocalories|bpm|count/min|beats/min))?$'), ',', '')::numeric
  from public.fit_lines(sent, nums) l full join public.fit_lines(sent, times) t on t.i = l.i
$$;
revoke all on function public.fit_dated(jsonb, text, text, date) from public, anon, authenticated, service_role;

-- Adds some fields to one day's activity and leaves the rest of the day alone
create or replace function public.fit_put(owner_id uuid, on_day date, patch jsonb) returns void
language sql volatile set search_path = '' as $$
  insert into public.fit_items as f (user_id, id, value) values (owner_id, 'body/activity/' || on_day, '{"steps":null,"kcal":null,"active":null,"rhr":null}'::jsonb || patch)
    on conflict (user_id, id) do update set deleted = false, value = '{"steps":null,"kcal":null,"active":null,"rhr":null}'::jsonb || case when f.deleted then '{}' else coalesce(f.value, '{}') end || patch
    where f.deleted or f.value is distinct from '{"steps":null,"kcal":null,"active":null,"rhr":null}'::jsonb || coalesce(f.value, '{}') || patch
$$;
revoke all on function public.fit_put(uuid, date, jsonb) from public, anon, authenticated, service_role;

-- What arrived in some fields, shortened, so a wrong box in the Shortcut is easy to spot
create or replace function public.fit_sent(sent jsonb, names text[]) returns text
language sql stable set search_path = '' as $$
  select ' Your phone sent ' || string_agg(f || ' = ' || coalesce((select left(string_agg(l.v, ' / ' order by l.i), 45) from public.fit_lines(sent, f) l), 'nothing'), ', ' order by n) || '.'
  from unnest(names) with ordinality u(f, n)
$$;
revoke all on function public.fit_sent(jsonb, text[]) from public, anon, authenticated, service_role;

-- Receives { key, date, steps, weight, weighed, times, counts, sys, dia, bptimes, fat, rhr, active, resting, sleep, sleepstart, sleepend,
-- rhrtimes, activetimes, restingtimes, cardio, cardiostart, cardioend, cardiosource, cardiodistance }.
-- Only key and date are required.
-- weighed: when you weighed in. times and counts: one line for each piece of yesterday's steps.
-- sys, dia and bptimes: one line for each blood pressure reading (top number, bottom number, when).
-- fat: today's body fat percentage. rhr, active and resting: yesterday's resting heart rate and calories burned (one line per piece).
-- Any of these can cover the last 7 days instead, so a missed day fills itself in. Steps need times and counts for that, and rhr, active and
-- resting need rhrtimes, activetimes and restingtimes (one line per number). The oldest day is skipped, because it may be cut short.
-- sleep, sleepstart and sleepend: one line for each piece of sleep in the last 2 to 7 days (its stage, start and end).
-- cardio, cardiostart and cardioend: one line for each workout in the last 31 days (its type, start and end).
-- cardiosource and cardiodistance are optional: the app it came from and how far.
-- Steps are yesterday's total; weight is today's, in pounds unless it says kg.
-- It always answers with a sentence, because the Shortcut shows it on the phone.
create or replace function public.fit_send(jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid; day date; raw text; part text[]; num numeric; quarters jsonb; pieces int; matched int; total numeric; seen timestamp; kg numeric; last_kg numeric;
  readings int; fine int; latest record; extra jsonb := '{}'; burned numeric; moved numeric; night jsonb;
  w record; list jsonb; added int := 0; lifted int := 0; many boolean; first_day date; filled date[] := '{}';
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

  -- Steps for several days: each day is added up from its pieces, and "steps" is ignored because it's the total of them all
  select coalesce(bool_or(at::date < day - 1), false), count(*), count(n) filter (where at is not null), min(at::date) into many, pieces, matched, first_day from public.fit_pieces($1, day - 1);
  if many and (pieces <> matched or pieces > 10000) then
    bad := bad || ('Steps were left out: the times and counts didn''t line up.' || public.fit_sent($1, array['times', 'counts']))::text;
  elsif many then
    for w in select at::date as on_day, round(sum(n)) as total from public.fit_pieces($1, day - 1) where at::date > first_day and at::date between day - 14 and day - 1 group by 1 having sum(n) between 1 and 200000 order by 1 loop
      old := null;
      select value into old from public.fit_items where user_id = owner_id and id = 'body/activity/' || w.on_day and not deleted;
      -- A Garmin file is the better source, and an earlier day is only ever filled in or raised
      if (coalesce(old->>'kcal', '') <> '' and coalesce(old->>'steps', '') <> '' and old->>'phone' is null) or (w.on_day < day - 1 and (old->>'steps')::numeric >= w.total) then
        if w.on_day = day - 1 then done := done || ('steps for ' || to_char(w.on_day, 'FMMon FMDD') || ' were already there from Garmin')::text; end if;
        continue;
      end if;
      select jsonb_agg(coalesce(p.n, 0) order by i) into quarters from generate_series(0, 95) i left join (
        select (extract(hour from at) * 4 + floor(extract(minute from at) / 15))::int as slot, round(sum(n)) as n
        from public.fit_pieces($1, day - 1) where at::date = w.on_day group by 1) p on p.slot = i;
      perform public.fit_put(owner_id, w.on_day, jsonb_build_object('steps', w.total, 'quarters', quarters));
      if w.on_day = day - 1 then done := done || (to_char(w.total, 'FM999,999') || ' steps for ' || to_char(w.on_day, 'FMMon FMDD'))::text;
      else filled := filled || w.on_day; end if;
    end loop;
    quarters := null;
    if not exists (select 1 from public.fit_pieces($1, day - 1) where at::date = day - 1) then bad := bad || 'Yesterday''s steps aren''t there yet.'::text; end if;
  end if;

  raw := btrim(coalesce($1->>'steps', ''), E' \n\r\t');
  if raw <> '' and not many then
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
      if coalesce(old->>'kcal', '') <> '' and coalesce(old->>'steps', '') <> '' and old->>'phone' is null then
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

  raw := btrim(coalesce($1->>'fat', ''), E' \n\r\t');
  if raw <> '' then
    num := substring(raw from '^(\d{1,2}(?:\.\d+)?)\s*%?$')::numeric;
    if num <= 1 then num := num * 100; end if; -- Health keeps percentages as fractions
    item := 'body/body/' || day; old := null;
    select value into old from public.fit_items where user_id = owner_id and id = item and not deleted;
    if num = 0 then null;
    elsif num is null or num < 2 or num > 70 then bad := bad || ('Body fat didn''t look right.' || public.fit_sent($1, array['fat']))::text;
    elsif old->>'kg' is null then bad := bad || 'Body fat was left out because there''s no weight for today.'::text;
    else
      num := round(num, 1);
      update public.fit_items f set value = f.value || jsonb_build_object('fat', num)
        where f.user_id = owner_id and f.id = item and f.value->'fat' is distinct from to_jsonb(num);
      done := done || ('body fat ' || num || '%')::text;
    end if;
  end if;

  -- The rest belongs to yesterday, next to its steps. Last night's sleep is the night that followed that day.
  item := 'body/activity/' || (day - 1); old := null;
  select value into old from public.fit_items where user_id = owner_id and id = item and not deleted;

  if $1->>'rhr' ~ '\S' and $1->>'rhrtimes' ~ '\S' then
    select count(*), count(*) filter (where at is not null and n between 25 and 150) into readings, fine from public.fit_dated($1, 'rhr', 'rhrtimes', day - 1);
    if readings <> fine then bad := bad || ('Resting heart rate was left out: the numbers and times didn''t line up.' || public.fit_sent($1, array['rhr', 'rhrtimes']))::text;
    else
      for w in select distinct on (at::date) at::date as on_day, round(n) as n from public.fit_dated($1, 'rhr', 'rhrtimes', day - 1) where at::date between day - 14 and day - 1 order by at::date, at loop
        if w.on_day = day - 1 then
          extra := extra || jsonb_build_object('rhr', w.n);
          done := done || ('resting heart rate ' || w.n)::text;
        elsif not exists (select 1 from public.fit_items where user_id = owner_id and id = 'body/activity/' || w.on_day and not deleted and value->>'rhr' is not null) then
          perform public.fit_put(owner_id, w.on_day, jsonb_build_object('rhr', w.n));
          filled := filled || w.on_day;
        end if;
      end loop;
    end if;
  elsif (select count(*) from public.fit_lines($1, 'rhr')) > 3 then
    bad := bad || 'Resting heart rate was left out: it covers several days, so add rhrtimes with its Start Date.'::text;
  elsif $1->>'rhr' ~ '\S' then
    select round(substring(v from '^(\d{2,3}(?:\.\d+)?)(?:\s*(?:bpm|count/min|beats/min))?$')::numeric) into num from public.fit_lines($1, 'rhr') order by i limit 1;
    if num between 25 and 150 then
      extra := extra || jsonb_build_object('rhr', num);
      done := done || ('resting heart rate ' || num)::text;
    else bad := bad || ('Resting heart rate didn''t look right.' || public.fit_sent($1, array['rhr']))::text;
    end if;
  end if;

  if concat($1->>'activetimes', $1->>'restingtimes') ~ '\S' then
    select count(*), count(n) filter (where at is not null) into readings, fine from (select * from public.fit_dated($1, 'active', 'activetimes', day - 1) union all select * from public.fit_dated($1, 'resting', 'restingtimes', day - 1)) x;
    if readings <> fine or readings > 10000 then
      bad := bad || ('Calories burned were left out: the numbers and times didn''t line up.' || public.fit_sent($1, array['active', 'activetimes', 'resting', 'restingtimes']))::text;
    else
      select min(at::date) into first_day from (select at from public.fit_dated($1, 'active', 'activetimes', day - 1) union all select at from public.fit_dated($1, 'resting', 'restingtimes', day - 1)) x;
      for w in
        select on_day, round(sum(n) filter (where kind = 1)) as moved, round(sum(n) filter (where kind = 2)) as rest from (
          select at::date as on_day, n, 1 as kind from public.fit_dated($1, 'active', 'activetimes', day - 1) union all select at::date, n, 2 from public.fit_dated($1, 'resting', 'restingtimes', day - 1)) x
        where on_day between day - 14 and day - 1 and (on_day > first_day or first_day = day - 1) group by on_day order by on_day
      loop
        fresh := null;
        select value into fresh from public.fit_items where user_id = owner_id and id = 'body/activity/' || w.on_day and not deleted;
        if fresh->>'kcal' is not null and (fresh->>'phone' is null or (w.on_day < day - 1 and (fresh->>'kcal')::numeric >= w.moved + w.rest)) then continue; end if;
        if w.rest >= 800 and w.moved + w.rest between 1000 and 12000 then
          if w.on_day = day - 1 then
            extra := extra || jsonb_build_object('kcal', w.moved + w.rest, 'active', w.moved, 'phone', true);
            done := done || (to_char(w.moved + w.rest, 'FM999,999') || ' calories burned')::text;
          else
            perform public.fit_put(owner_id, w.on_day, jsonb_build_object('kcal', w.moved + w.rest, 'active', w.moved, 'phone', true));
            filled := filled || w.on_day;
          end if;
        elsif w.on_day = day - 1 then bad := bad || 'Yesterday''s calories burned were left out because the day looks incomplete.'::text;
        end if;
      end loop;
    end if;
  elsif concat($1->>'active', $1->>'resting') ~ '\S' then
    moved := round(public.fit_total($1, 'active')); burned := moved + round(public.fit_total($1, 'resting'));
    if coalesce(old->>'kcal', '') <> '' and old->>'phone' is null then null; -- a Garmin file already has it
    -- Most adults burn more than this lying still, so less means the watch hasn't finished syncing
    elsif burned between 1000 and 12000 and burned - moved >= 800 then
      extra := extra || jsonb_build_object('kcal', burned, 'active', moved, 'phone', true);
      done := done || (to_char(burned, 'FM999,999') || ' calories burned')::text;
    else bad := bad || ('Calories burned were left out because the day looks incomplete.' || public.fit_sent($1, array['active', 'resting']))::text;
    end if;
  end if;

  if concat($1->>'sleep', $1->>'sleepstart', $1->>'sleepend') ~ '\S' then
    select count(*), count(*) filter (where stage is not null and a <= b and b - a < interval '16 hours' and b::date between day - 15 and day + 1) into readings, fine from public.fit_sleep($1, day);
    if readings <> fine or readings > 2000 then
      bad := bad || ('Sleep was left out: the stages and times didn''t line up.' || public.fit_sent($1, array['sleep', 'sleepstart', 'sleepend']))::text;
    else
      -- Pieces less than 90 minutes apart are one sleep. Last night is the longest one that ended today, so naps aren't added in.
      -- Overlapping pieces are counted once, minute by minute, by the most exact stage.
      night := null;
      for w in
        with minutes as (
          select m, min(case stage when 'awake' then 1 when 'deep' then 2 when 'rem' then 3 when 'light' then 4 else 5 end) as kind
          from public.fit_sleep($1, day) p, generate_series(p.a, p.b - interval '1 minute', interval '1 minute') m
          where stage <> 'bed' and b > a group by m),
        marked as (select m, kind, case when m - lag(m) over (order by m) < interval '90 minutes' then 0 else 1 end as starts from minutes),
        blocks as (select m, kind, sum(starts) over (order by m) as block from marked),
        sleeps as (select min(m) filter (where kind > 1) as a, max(m) filter (where kind > 1) + interval '1 minute' as b, count(*) filter (where kind > 1) as asleep,
          count(*) filter (where kind = 2) as deep, count(*) filter (where kind = 3) as rem, count(*) filter (where kind = 4) as light, count(*) filter (where kind = 1) as awake
          from blocks group by block)
        select distinct on (b::date) *, jsonb_build_object('start', to_char(a, 'YYYY-MM-DD"T"HH24:MI'), 'end', to_char(b, 'YYYY-MM-DD"T"HH24:MI'),
          'asleep', asleep, 'deep', deep, 'rem', rem, 'light', light, 'awake', awake) as saved
        from sleeps where asleep >= 60 and b::date between day - 14 and day order by b::date, asleep desc
      loop
        if w.b::date = day then night := w.saved;
        -- The oldest night may be cut short, so an earlier one is only filled in or made longer. The day it's saved with is the one before.
        elsif coalesce((select (value->'sleep'->>'asleep')::numeric from public.fit_items where user_id = owner_id and id = 'body/activity/' || (w.b::date - 1) and not deleted), 0) < w.asleep then
          perform public.fit_put(owner_id, w.b::date - 1, jsonb_build_object('sleep', w.saved));
          filled := filled || (w.b::date - 1);
        end if;
      end loop;
      if night is not null then
        extra := extra || jsonb_build_object('sleep', night);
        done := done || ('slept ' || (night->>'asleep')::int / 60 || 'h ' || (night->>'asleep')::int % 60 || 'm')::text;
      elsif not exists (select 1 from public.fit_sleep($1, day) where stage <> 'bed') then
        bad := bad || ('Sleep only had time in bed.' || public.fit_sent($1, array['sleep']))::text;
      else
        select max(b) into seen from public.fit_sleep($1, day) where stage not in ('bed', 'awake');
        bad := bad || ('Last night''s sleep isn''t there yet. The newest sleep your phone sent ended ' || coalesce(to_char(seen, 'FMMon FMDD "at" FMHH12:MI AM'), 'at an unknown time') || '.')::text;
      end if;
    end if;
  elsif $1 ?| array['sleep', 'sleepstart', 'sleepend'] then
    bad := bad || 'No sleep arrived: the Sleep box in the Shortcut found nothing.'::text;
  end if;

  if extra <> '{}' then
    fresh := '{"steps":null,"kcal":null,"active":null,"rhr":null}'::jsonb || coalesce(old, '{}') || extra;
    insert into public.fit_items as f (user_id, id, value) values (owner_id, item, fresh)
      on conflict (user_id, id) do update set value = excluded.value, deleted = false
      where f.deleted or f.value is distinct from excluded.value;
  end if;

  if concat($1->>'cardio', $1->>'cardiostart', $1->>'cardioend') ~ '\S' then
    select count(*), count(*) filter (where c.type is not null and c.a <= c.b and c.b - c.a < interval '24 hours' and c.b::date <= day + 1) into readings, fine from public.fit_workouts($1, day) c;
    if readings <> fine or readings > 500 then
      bad := bad || ('Cardio was left out: the types, starts and ends didn''t line up.' || public.fit_sent($1, array['cardio', 'cardiostart', 'cardioend']))::text;
    else
      -- Apps copy workouts to each other, so Garmin is read first and another app's workout over the same time is skipped.
      -- Garmin files lifting under HIIT, so its HIIT is saved as lifting. The Calendar can switch one to cardio.
      for w in
        select c.*, c.a::date as on_day, to_char(c.a, 'HH24:MI') as at, round(extract(epoch from c.b - c.a) / 60)::int as mins, (c.kind = 'lift' or (c.kind = 'HIIT' and coalesce(c.src, 'Connect') = 'Connect')) as lifting
        from public.fit_workouts($1, day) c
        where c.kind is not null and c.b - c.a >= interval '1 minute' and c.a::date between day - 31 and day
        order by case c.src when 'Connect' then 0 when 'Strava' then 2 else 1 end, c.a
      loop
        item := 'body/activity/' || w.on_day; old := null;
        select value into old from public.fit_items where user_id = owner_id and id = item and not deleted;
        list := case when jsonb_typeof(old->'cardio') = 'array' then old->'cardio' else '[]' end;
        -- Already there, removed in the app, or typed by hand that day
        if exists (select 1 from jsonb_array_elements(list) h where case
          when h->>'at' ~ '^\d\d:\d\d$' then (w.kind = h->>'kind' and h->>'at' = w.at) or
            least(w.b, w.on_day + (h->>'at')::time + (h->>'min')::numeric * interval '1 minute') - greatest(w.a, w.on_day + (h->>'at')::time)
              > 0.5 * least(w.b - w.a, (h->>'min')::numeric * interval '1 minute')
          else w.kind = h->>'kind' end and not (w.lifting and h->>'kind' <> 'HIIT')) then continue; end if;
        if w.lifting then
          list := case when jsonb_typeof(old->'lifts') = 'array' then old->'lifts' else '[]' end;
          if exists (select 1 from jsonb_array_elements(list) h where h->>'at' ~ '^\d\d:\d\d$' and
            least(w.b, w.on_day + (h->>'at')::time + (h->>'min')::numeric * interval '1 minute') - greatest(w.a, w.on_day + (h->>'at')::time)
              > 0.5 * least(w.b - w.a, (h->>'min')::numeric * interval '1 minute')) then continue; end if;
          select jsonb_agg(x order by x->>'at' nulls last) into list from jsonb_array_elements(list || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('at', w.at, 'min', w.mins, 'hiit', case when w.kind = 'HIIT' then true end)))) x;
          perform public.fit_put(owner_id, w.on_day, jsonb_build_object('lifts', list));
          lifted := lifted + 1;
          continue;
        end if;
        select jsonb_agg(x order by x->>'at' nulls last) into list from jsonb_array_elements(list || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('at', w.at, 'kind', w.kind, 'min', w.mins,
          'km', case when w.km > 0.05 and w.km < 500 then w.km end)))) x;
        insert into public.fit_items as f (user_id, id, value) values (owner_id, item, '{"steps":null,"kcal":null,"active":null,"rhr":null}'::jsonb || coalesce(old, '{}') || jsonb_build_object('cardio', list))
          on conflict (user_id, id) do update set value = excluded.value, deleted = false;
        added := added + 1;
      end loop;
      if lifted > 0 then done := done || case lifted when 1 then '1 new lifting session' else lifted || ' new lifting sessions' end::text; end if;
      done := done || case added when 0 then 'cardio up to date' when 1 then '1 new cardio session or walk' else added || ' new cardio sessions or walks' end::text;
    end if;
  elsif $1 ?| array['cardio', 'cardiostart', 'cardioend'] then
    bad := bad || 'No workouts arrived: the Find Workout box in the Shortcut found nothing.'::text;
  end if;

  if concat($1->>'sys', $1->>'dia') ~ '\S' then
    -- The same limits as the app. Every line has to make sense, because one missing line would mix up the pairs.
    select count(*), count(*) filter (where b.sys between 50 and 300 and b.dia between 30 and 200 and b.sys > b.dia and b.at::date between day - 31 and day)
      into readings, fine from public.fit_readings($1, day) b;
    if readings <> fine or readings > 500 then
      bad := bad || ('Blood pressure was left out: the top numbers, bottom numbers and times didn''t line up.' || public.fit_sent($1, array['sys', 'dia', 'bptimes']))::text;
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

  if cardinality(filled) > 0 then
    select count(distinct f) into added from unnest(filled) f;
    done := done || ('filled in ' || added || ' earlier day' || case when added = 1 then '' else 's' end || ' (' || (select string_agg(to_char(f, 'FMMon FMDD'), ', ' order by f) from (select distinct f from unnest(filled) f) x) || ')')::text;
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
