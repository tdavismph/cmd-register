-- CMD Register, update for build 0.39: the boundary of the project area.
-- Run once in the Supabase SQL editor of the cmd-register project. It can be run again without harm.
-- The Survey supervisor or the Administrator marks points along the edge of the area where the project works.
-- The Register joins them into a boundary, shows it on every map, and tells an Enumerator when a house lies outside it.
-- It changes no records and adds no table. The earlier updates (0.18 to 0.38) should already have been run.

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

-- The boundary of the project area: points along its edge, joined in order, in one or more areas, and the households
-- that the supervisor has judged to lie outside the project. It holds no health information. Kept whole in the settings row 'bound'.
-- Only the Administrator and the Survey supervisor may change it. p_base is the version the tablet last saw: if another person
-- has saved a different version since, nothing is stored and the current boundary is sent back.
create or replace function public.cmd_bound_set(p_token text, p_body jsonb, p_base text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers; cur jsonb;
begin
  me := public.cmd_me(p_token);
  if me.role not in ('admin', 'sup') then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  if jsonb_typeof(p_body) is distinct from 'object' or jsonb_typeof(p_body->'areas') is distinct from 'array' or coalesce(p_body->>'v', '') = '' or length(p_body::text) > 400000
    then return jsonb_build_object('ok', false, 'error', 'bad_input'); end if;
  select body into cur from public.cmd_settings where key = 'bound' for update;
  if cur is not null and coalesce(cur->>'v', '') <> coalesce(p_base, '') then return jsonb_build_object('ok', false, 'error', 'changed', 'body', cur); end if;
  insert into public.cmd_settings(key, body) values ('bound', p_body || jsonb_build_object('by', me.name))
    on conflict (key) do update set body = excluded.body, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- The boundary: any signed-in worker.
create or replace function public.cmd_bound_get(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers;
begin
  me := public.cmd_me(p_token);
  return (select body from public.cmd_settings where key = 'bound');
end $$;

revoke execute on function public.cmd_bound_set(text, jsonb, text), public.cmd_bound_get(text) from public;
grant execute on function public.cmd_bound_set(text, jsonb, text), public.cmd_bound_get(text) to anon, authenticated;

notify pgrst, 'reload schema';
