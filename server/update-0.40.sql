-- CMD Register, update for build 0.40: the Survey supervisor's map stays complete.
-- Run once in the Supabase SQL editor of the cmd-register project. It can be run again without harm.
-- Until now a household left the Survey supervisor's map when it was given to a Leader Neighbor. She now keeps its square:
-- the server sends her its place, house number, head's name and census status, and nothing else from its record.
-- She still receives no adults, visits, referrals or clinic records for those households.
-- It changes no records. The earlier updates (0.18 to 0.39) should already have been run.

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
end $guard$;

-- Fetch records changed since the caller's last sync, inside her scope, 1,000 at a time.
create or replace function public.cmd_pull(p_token text, p_since bigint)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers; out_ jsonb;
begin
  me := public.cmd_me(p_token);
  select jsonb_build_object('ok', true, 'seq', coalesce(max(q.seq), p_since), 'count', count(*),
           'records', coalesce(jsonb_agg(jsonb_build_object('ty', q.ty, 'u', q.u, 'body',
             -- a Leader Neighbor receives an ART support record only when the person has agreed that she may know; otherwise an empty placeholder
             case when q.ty = 'hv' and me.role = 'ln' and coalesce(q.body->>'lnOk', '') <> 'true'
                  then jsonb_build_object('id', q.body->>'id', 'p', q.body->>'p', 'hidden', true)
                  -- a Survey supervisor receives a household already given to a Leader Neighbor as its place on the map and its census status only
                  when q.ty = 'hh' and me.role = 'sup' and not exists (select 1 from public.cmd_workers w where w.id = q.ln and w.role = 'enum')
                  then jsonb_strip_nulls(jsonb_build_object('id', q.body->>'id', 'ln', q.body->'ln', 'no', q.body->'no', 'head', q.body->'head', 'ng', q.body->'ng', 'pend', q.body->'pend', 'slim', true,
                         'cen', jsonb_build_object('st', q.body->'cen'->'st', 'd', q.body->'cen'->'d', 'by', q.body->'cen'->'by', 'gps', q.body->'cen'->'gps', 'lm', q.body->'cen'->'lm')))
                  else q.body end) order by q.seq), '[]'::jsonb))
    into out_
    from (select * from public.cmd_records t
           where t.seq > p_since
             and (me.role = 'admin' or (me.role = 'clinic' and t.ty not in ('k', 'ks')) or (me.role = 'prom' and (t.prom = me.id or (t.ty in ('hh', 'p', 'v', 'ref', 'k', 'ks') and exists (select 1 from public.cmd_workers w where w.id = t.ln and w.role = 'enum')))) or (me.role = 'lnt' and t.lnt = me.id) or (me.role in ('ln', 'enum') and t.ln = me.id)
                  -- a Survey supervisor reads the KPC records, the census households and their adults not yet given to a Leader Neighbor,
                  -- and every other household in the reduced form above (place and census status), so that her map stays complete
                  or (me.role = 'sup' and (t.ty in ('k', 'ks', 'hh') or (t.ty = 'p' and exists (select 1 from public.cmd_workers w where w.id = t.ln and w.role = 'enum')))))
           order by t.seq limit 1000) q;
  return out_;
end $$;

notify pgrst, 'reload schema';
