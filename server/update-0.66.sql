-- CMD Register, update for build 0.66: the line about the area ("Most people in this area ... now take their medicine every day").
-- Run once in the Supabase SQL editor of the cmd-register project, after update-0.52.sql. It can be run again without harm.
-- It adds one function, cmd_norm, and changes no table and no record.
--
-- cmd_norm works out, for each Care Group area (one Trainer's area), among people on medicine whose most recent answer to
-- "Are you taking your medicine every day?" was recorded in the last 90 days, the share who answered yes, and the same share for
-- the 90 days before that. It then names the line the tablets may show:
--   "most"  the share is 60% or more;
--   "more"  the share is below 60% but at least 5 percentage points higher than in the earlier 90 days;
--   null    otherwise, or when fewer than 20 people have a recent answer (for "more", fewer than 20 in either period).
-- THE FOUR THRESHOLDS (60, 5, 20, 90) ARE DRAFTS FOR CLINICAL REVIEW. They are the same as NORMR in src/plan.js; change both together.
-- A Leader Neighbor's tablet receives only the name of the line for her own area, never a figure. Trainers, Promoters, the clinic
-- account, Supervisors and the Administrator also receive the counts, for the Reports page.

-- Guard: stop at once if this is the CBIO+ MCH Register's database (project cbio-home-visit-register) and not the CMD Register's (project cmd-register).
do $guard$
declare n bigint := 0;
begin
  if to_regclass('public.cbio_workers') is not null then
    execute 'select count(*) from public.cbio_workers' into n;
    if n > 0 then
      raise exception 'WRONG PROJECT: this database holds the CBIO+ MCH Register (cbio_workers has % rows). This script is for the CMD Register. Nothing was changed. Open the Supabase project "cmd-register" and run it there.', n;
    end if;
  end if;
  if to_regclass('public.cmd_records') is null or to_regclass('public.cmd_workers') is null then
    raise exception 'WRONG PROJECT: this database has no CMD Register tables (cmd_records, cmd_workers). Nothing was changed. Open the Supabase project "cmd-register" and run it there.';
  end if;
end $guard$;

create or replace function public.cmd_norm(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers;
  c_most numeric := 60;   -- "most": share at or above this (per cent)
  c_rise numeric := 5;    -- "more": rise of at least this many percentage points
  c_min  int := 20;       -- fewest people with a recent answer
  c_days int := 90;       -- length of each period, in days
  t0 text := to_char((now() at time zone 'UTC')::date, 'YYYY-MM-DD');
  t1 text := to_char((now() at time zone 'UTC')::date - c_days, 'YYYY-MM-DD');
  t2 text := to_char((now() at time zone 'UTC')::date - c_days - 1, 'YYYY-MM-DD');
  t3 text := to_char((now() at time zone 'UTC')::date - 2 * c_days, 'YYYY-MM-DD');
  figures boolean; res jsonb;
begin
  me := public.cmd_me(p_token);
  figures := me.role in ('admin', 'sup', 'clinic', 'prom', 'lnt');
  with ans as (   -- every answer to "every day?" in the two periods, for a person on medicine
    select r.lnt, r.body->>'p' as pid, r.body->>'d' as d, r.body->>'med' as med, r.u,
           case when r.body->>'d' >= t1 then 1 else 0 end as cur
      from public.cmd_records r
     where r.ty = 'v' and r.lnt is not null and r.body->>'med' in ('y', 'n') and r.body->>'d' between t3 and t0
       and (r.body->>'med' = 'y' or coalesce(r.body->>'onmed', '') in ('1', 'true')
            or exists (select 1 from public.cmd_records p where p.ty = 'p' and p.id = r.body->>'p'
                        and ((jsonb_typeof(p.body->'meds') = 'array' and jsonb_array_length(p.body->'meds') > 0)
                          or (coalesce(p.body->'htn'->>'dx', '') = 'true' and coalesce(p.body->'htn'->>'rx', '') = 'true')
                          or (coalesce(p.body->'dm'->>'dx', '') = 'true' and coalesce(p.body->'dm'->>'rx', '') = 'true'))))
  ), last as (    -- each person's most recent answer in each period
    select distinct on (lnt, pid, cur) lnt, pid, cur, med from ans order by lnt, pid, cur, d desc, u desc
  ), area as (
    select lnt, count(*) filter (where cur = 1) as n, count(*) filter (where cur = 1 and med = 'y') as y,
                count(*) filter (where cur = 0) as pn, count(*) filter (where cur = 0 and med = 'y') as py
      from last group by lnt
  ), keyed as (
    select a.*, case when a.n < c_min then null
                     when 100.0 * a.y / a.n >= c_most then 'most'
                     when a.pn >= c_min and 100.0 * a.y / a.n - 100.0 * a.py / a.pn >= c_rise then 'more' end as k
      from area a
  )
  select coalesce(jsonb_object_agg(k.lnt, case when figures then jsonb_build_object('k', k.k, 'n', k.n, 'y', k.y, 'pn', k.pn, 'py', k.py)
                                               else jsonb_build_object('k', k.k) end), '{}'::jsonb)
    into res
    from keyed k
   where case me.role
           when 'ln'   then k.lnt = me.lnt_id
           when 'lnt'  then k.lnt = me.id
           when 'prom' then exists (select 1 from public.cmd_workers t where t.id = k.lnt and t.prom_id = me.id)
           else me.role in ('admin', 'sup', 'clinic') end;
  return jsonb_build_object('ok', true, 'at', t0, 'areas', res);
end $$;

revoke execute on function public.cmd_norm(text) from public;
grant execute on function public.cmd_norm(text) to anon, authenticated;

-- Check
select (select count(*) from pg_proc where proname = 'cmd_norm') as norm_function;
