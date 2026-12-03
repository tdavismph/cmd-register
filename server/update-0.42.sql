-- CMD Register, update for build 0.42: a Translator role, and translations of the counselling pages kept on the server.
-- Run once in the Supabase SQL editor of the cmd-register project. It can be run again without harm.
-- A Translator (a new kind of worker) or the Administrator corrects the Hausa and Twi drafts and writes Ewe and Ga on the
-- Translations tab. The lines are kept on the server and reach every tablet at its next sync.
-- A Translator receives no household, person, visit, referral or survey record.
-- It changes no records and adds no table. The earlier updates (0.18 to 0.40) should already have been run.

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

-- 1. The new role.
alter table public.cmd_workers drop constraint if exists cmd_workers_role_check;
alter table public.cmd_workers add constraint cmd_workers_role_check check (role in ('admin','clinic','prom','lnt','ln','enum','sup','tr'));

-- 2. The Administrator may add a Translator. The function that adds a worker is changed in one place only: its list of roles.
do $add$
declare d text; old_ text := $q$('clinic', 'prom', 'lnt', 'ln', 'enum', 'sup')$q$; new_ text := $q$('clinic', 'prom', 'lnt', 'ln', 'enum', 'sup', 'tr')$q$;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'cmd_save_worker';
  if d is null then raise exception 'cmd_save_worker was not found. Run setup.sql and the earlier updates first.'; end if;
  if position(new_ in d) = 0 then
    if position(old_ in d) = 0 then raise exception 'cmd_save_worker does not have the expected list of roles. Nothing was changed. Run update-0.34.sql first.'; end if;
    execute replace(d, old_, new_);
  end if;
end $add$;

-- 3. The translations. Kept in the settings row 'tr':
--    {"v": version, "langs": {"ha": {"on": true, "rev": false, "revby": name, "revat": date, "d": {"English line": ["text", "who", "date"]}}}}
--    A tablet sends only the lines that changed, and the server puts them into the row, so two Translators working on
--    different languages, or on different lines, do not overwrite each other. An empty line removes the entry, which
--    brings back the draft built into the Register. It holds no information about any person or household.
create or replace function public.cmd_tr_set(p_token text, p_lang text, p_lines jsonb, p_flags jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers; cur jsonb; lg jsonb; d jsonb; k text; val jsonb; today text := to_char(now(), 'YYYY-MM-DD');
begin
  me := public.cmd_me(p_token);
  if me.role not in ('admin', 'tr') then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  p_lines := coalesce(p_lines, '{}'::jsonb); p_flags := coalesce(p_flags, '{}'::jsonb);
  if coalesce(p_lang, '') !~ '^[a-z]{2,3}$' or p_lang = 'en' or jsonb_typeof(p_lines) <> 'object' or jsonb_typeof(p_flags) <> 'object' or length(p_lines::text) > 300000
    then return jsonb_build_object('ok', false, 'error', 'bad_input'); end if;
  select body into cur from public.cmd_settings where key = 'tr' for update;
  cur := coalesce(cur, '{"langs":{}}'::jsonb);
  if jsonb_typeof(cur->'langs') is distinct from 'object' then cur := cur || '{"langs":{}}'::jsonb; end if;
  lg := coalesce(cur->'langs'->p_lang, '{}'::jsonb);
  d := case when jsonb_typeof(lg->'d') = 'object' then lg->'d' else '{}'::jsonb end;
  for k, val in select * from jsonb_each(p_lines) loop
    if length(k) > 2000 then continue; end if;
    if jsonb_typeof(val) <> 'string' or btrim(val #>> '{}') = '' then d := d - k;
    else d := d || jsonb_build_object(k, jsonb_build_array(left(btrim(val #>> '{}'), 2000), me.name, today)); end if;
  end loop;
  lg := lg || jsonb_build_object('d', d);
  if jsonb_typeof(p_flags->'on') = 'boolean' then lg := lg || jsonb_build_object('on', p_flags->'on'); end if;
  if jsonb_typeof(p_flags->'rev') = 'boolean' then lg := lg || jsonb_build_object('rev', p_flags->'rev', 'revby', me.name, 'revat', today); end if;
  cur := jsonb_set(cur, array['langs', p_lang], lg, true) || jsonb_build_object('v', (extract(epoch from clock_timestamp()) * 1000)::bigint::text, 'by', me.name);
  if length(cur::text) > 1500000 then return jsonb_build_object('ok', false, 'error', 'too_large'); end if;
  insert into public.cmd_settings(key, body) values ('tr', cur) on conflict (key) do update set body = excluded.body, updated_at = now();
  return jsonb_build_object('ok', true, 'body', cur);
end $$;

-- The translations: any signed-in worker.
create or replace function public.cmd_tr_get(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers;
begin
  me := public.cmd_me(p_token);
  return (select body from public.cmd_settings where key = 'tr');
end $$;

revoke execute on function public.cmd_tr_set(text, text, jsonb, jsonb), public.cmd_tr_get(text) from public;
grant execute on function public.cmd_tr_set(text, text, jsonb, jsonb), public.cmd_tr_get(text) to anon, authenticated;

notify pgrst, 'reload schema';
