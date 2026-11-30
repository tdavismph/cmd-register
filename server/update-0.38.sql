-- CMD Register, update for build 0.38: when each worker's tablet last connected.
-- Run once in the Supabase SQL editor of the cmd-register project. It can be run again without harm.
-- Tablets connect about twice a month, so the clinic, Trainers, Promoters and the Administrator need to know how old
-- each worker's data is. After a tablet has sent its records, it calls cmd_synced; the server keeps the time and the
-- number of changes still waiting on that tablet, and gives both out with the list of workers.
-- It changes no records. The earlier updates (0.18 to 0.34) should already have been run.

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

alter table public.cmd_workers add column if not exists last_sync timestamptz;
alter table public.cmd_workers add column if not exists sync_wait int;

create or replace function public.cmd_worker_json(w public.cmd_workers, with_code boolean)
returns jsonb language sql immutable as $$
  select jsonb_build_object('id', w.id, 'role', w.role, 'name', w.name, 'lnt', w.lnt_id, 'prom', w.prom_id, 'cg', w.cg, 'active', w.active,
                            'sync', w.last_sync, 'wait', w.sync_wait)
         || case when with_code then jsonb_build_object('code', w.code) else '{}'::jsonb end
$$;

create or replace function public.cmd_synced(p_token text, p_waiting int)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers;
begin
  me := public.cmd_me(p_token);
  update public.cmd_workers set last_sync = now(), sync_wait = greatest(coalesce(p_waiting, 0), 0) where id = me.id;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.cmd_worker_json(public.cmd_workers, boolean) from public, anon, authenticated;
revoke execute on function public.cmd_synced(text, int) from public;
grant execute on function public.cmd_synced(text, int) to anon, authenticated;
