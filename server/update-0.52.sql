-- CMD Register, update for build 0.52: messages to patients, and each sender's recorded introduction.
-- Run once in the Supabase SQL editor of the cmd-register project, after update-0.47.sql. It can be run again without harm.
-- 1. The log of messages and calls kept on a person's record (p.ml) is merged like the consent lines: entries recorded on two
--    tablets are all kept. cmd_merge_person is replaced; nothing else in it changes.
-- 2. A table for the short spoken introduction that each Trainer, Promoter and clinic account records (cmd_voice), with
--    cmd_voice_put (a worker saves her own) and cmd_voice_list (the Administrator lists them, for automated calls later).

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

create or replace function public.cmd_merge_person(old_ jsonb, new_ jsonb, new_is_newer boolean)
returns jsonb language plpgsql immutable as $$
declare base jsonb; k text;
begin
  base := case when new_is_newer then new_ else old_ end;
  foreach k in array array['bp', 'glu', 'hab'] loop
    if jsonb_typeof(old_->k) = 'array' or jsonb_typeof(new_->k) = 'array' then
      base := base || jsonb_build_object(k, (select coalesce(jsonb_agg(e order by e->>'d', e::text), '[]'::jsonb)
        from (select distinct e from jsonb_array_elements(coalesce(old_->k, '[]'::jsonb) || coalesce(new_->k, '[]'::jsonb)) e) x));
    end if;
  end loop;
  -- consent lines (build 0.47) and messages sent (build 0.52) recorded on two devices are all kept, in the order in which they were recorded.
  -- A message entry whose answer was recorded later (res "waiting" became "went" or "not") keeps the later answer.
  foreach k in array array['con', 'ml'] loop
    if jsonb_typeof(old_->k) = 'array' or jsonb_typeof(new_->k) = 'array' then
      base := base || jsonb_build_object(k, (select coalesce(jsonb_agg(e order by e->>'d', coalesce((e->>'t')::numeric, 0), e::text), '[]'::jsonb)
        from (select distinct on (case when k = 'ml' then coalesce(e->>'t', '') || '|' || coalesce(e->>'by', '') || '|' || coalesce(e->>'k', '') else e::text end) e
                from jsonb_array_elements(coalesce(old_->k, '[]'::jsonb) || coalesce(new_->k, '[]'::jsonb)) e
               order by case when k = 'ml' then coalesce(e->>'t', '') || '|' || coalesce(e->>'by', '') || '|' || coalesce(e->>'k', '') else e::text end,
                        case when coalesce(e->>'res', '') in ('', 'waiting', 'later') then 1 else 0 end) x));
    end if;
  end loop;
  return base;
end $$;
revoke execute on function public.cmd_merge_person(jsonb, jsonb, boolean) from public, anon, authenticated;

create table if not exists public.cmd_voice (
  worker_id text primary key references public.cmd_workers(id) on delete cascade,
  lang text,
  data text not null,           -- the recording as a data: URL (a few tens of kilobytes)
  updated_at timestamptz not null default now()
);
alter table public.cmd_voice enable row level security;   -- no direct access: only through the functions below

create or replace function public.cmd_voice_put(p_token text, p_lang text, p_data text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers;
begin
  me := public.cmd_me(p_token);
  if me.role not in ('lnt', 'prom', 'clinic') then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  if coalesce(p_data, '') !~ '^data:audio/' or length(p_data) > 600000 then return jsonb_build_object('ok', false, 'error', 'bad_input'); end if;
  insert into public.cmd_voice(worker_id, lang, data, updated_at) values (me.id, nullif(trim(coalesce(p_lang, '')), ''), p_data, now())
  on conflict (worker_id) do update set lang = excluded.lang, data = excluded.data, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.cmd_voice_list(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers;
begin
  me := public.cmd_me(p_token);
  if me.role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'admin_only'); end if;
  return jsonb_build_object('ok', true, 'list', coalesce((select jsonb_agg(jsonb_build_object('worker', v.worker_id, 'name', w.name, 'role', w.role, 'lang', v.lang, 'd', v.updated_at) order by w.role, w.name)
    from public.cmd_voice v join public.cmd_workers w on w.id = v.worker_id), '[]'::jsonb));
end $$;

revoke execute on function public.cmd_voice_put(text, text, text), public.cmd_voice_list(text) from public;
grant execute on function public.cmd_voice_put(text, text, text), public.cmd_voice_list(text) to anon, authenticated;

-- Check
select (select count(*) from pg_proc where proname in ('cmd_voice_put', 'cmd_voice_list')) as voice_functions,
       position('ml' in (select prosrc from pg_proc where proname = 'cmd_merge_person')) > 0 as merges_messages;
