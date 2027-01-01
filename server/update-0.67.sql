-- CMD Register, update for build 0.67: security.
-- Run once in the Supabase SQL editor of the cmd-register project, after update-0.66.sql. It can be run again without harm.
-- Run it BEFORE build 0.67 is published. Tablets with an earlier build keep working after it. Nobody is signed out.
-- It runs as one transaction: if any step fails, nothing is changed.
--
-- 1. ART support records (the optional module, switched off by default): a Leader Neighbor can no longer make herself one of those who may
--    know, and she receives nothing about a person who has not agreed. Until now she received a placeholder that showed a record existed.
-- 2. First-time setup needs a one-time setup code that the installer chose. An existing administrator is not affected.
-- 3. Signing in: a stranger can no longer lock a worker out of the tablet she uses, or find out which sign-in names exist.
-- 4. An administrator needs a password of at least 12 characters. One with a shorter PIN can still sign in, and build 0.67 then asks
--    for a new password. New function: cmd_set_password.
-- 5. Uploads far larger than any real one are refused (a record over 300,000 characters, or an upload over 1,000 records or 5,000,000 characters).
-- 6. The database keeps only a fingerprint of each sign-in token, no longer the token.
-- New table: cmd_devices. New columns: cmd_workers.long_pw, cmd_records.ln_told; cmd_sessions.token becomes token_hash.

begin;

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

do $order$
begin
  if to_regprocedure('public.cmd_voice_list(text)') is null or to_regprocedure('public.cmd_norm(text)') is null then
    raise exception 'RUN THE EARLIER SCRIPTS FIRST: this database lacks update-0.52.sql or update-0.66.sql. Nothing was changed.';
  end if;
end $order$;

-- ---------- sessions: only a fingerprint (SHA-256) of the sign-in token is kept ----------
-- A person who can read the table can then no longer use what it holds to sign in. Sessions in use are converted, so nobody is signed out.
do $sess$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cmd_sessions' and column_name = 'token') then
    alter table public.cmd_sessions add column if not exists token_hash text;
    update public.cmd_sessions set token_hash = encode(sha256(convert_to(token::text, 'UTF8')), 'hex') where token_hash is null;
    alter table public.cmd_sessions drop constraint if exists cmd_sessions_pkey;
    alter table public.cmd_sessions drop column token;
    alter table public.cmd_sessions alter column token_hash set not null;
    alter table public.cmd_sessions add constraint cmd_sessions_pkey primary key (token_hash);
  end if;
end $sess$;

-- ---------- tablets and computers on which a worker has signed in before ----------
-- Each keeps its own count of wrong tries, so that a stranger who types a worker's sign-in name cannot lock the worker out of their own tablet.
create table if not exists public.cmd_devices (
  worker_id    text not null references public.cmd_workers(id) on delete cascade,
  dev_hash     text not null,           -- SHA-256 of a random code made by the app on that device
  fails        int  not null default 0,
  locked_until timestamptz,
  last_used    timestamptz not null default now(),
  primary key (worker_id, dev_hash)
);
alter table public.cmd_devices enable row level security;
revoke all on public.cmd_devices from anon, authenticated;

alter table public.cmd_workers add column if not exists long_pw boolean not null default false;   -- true when the password has at least 12 characters (asked of administrators)

alter table public.cmd_records add column if not exists ln_told text;   -- ART support records (hv): the Leader Neighbor who last knew, with the person's agreement (build 0.67)
update public.cmd_records set ln_told = ln where ty = 'hv' and ln_told is null and coalesce(body->>'lnOk', '') = 'true';

-- Internal: who is signed in with this token.
create or replace function public.cmd_me(p_token text)
returns public.cmd_workers language plpgsql security definer set search_path = public, extensions as $$
declare w public.cmd_workers;
begin
  select wk.* into w from public.cmd_sessions s join public.cmd_workers wk on wk.id = s.worker_id
   where s.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex') and s.expires_at > now() and wk.active;
  if not found then raise exception 'not_signed_in'; end if;
  return w;
end $$;

-- A tablet reports that it has sent its records (build 0.38).
-- "weak" tells the app that an administrator still has a short PIN and must choose a password.
create or replace function public.cmd_synced(p_token text, p_waiting int)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers;
begin
  me := public.cmd_me(p_token);
  update public.cmd_workers set last_sync = now(), sync_wait = greatest(coalesce(p_waiting, 0), 0) where id = me.id;
  return jsonb_build_object('ok', true, 'weak', me.role = 'admin' and not me.long_pw);
end $$;

drop function if exists public.cmd_login(text, text);
drop function if exists public.cmd_bootstrap(text, text, text);

-- Sign in. Five wrong tries close sign-in for 15 minutes: on a device where this worker has signed in before, for that device only;
-- on all other devices together, for the worker's sign-in name. The answer is always the same, whether the name does not exist,
-- the PIN is wrong or sign-in is closed, so that nobody can find out which sign-in names exist.
create or replace function public.cmd_login(p_code text, p_pin text, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare w public.cmd_workers; d public.cmd_devices; t text; v_dev text; known boolean := false; closed timestamptz;
        deny jsonb := jsonb_build_object('ok', false, 'error', 'wrong_code_or_pin');
begin
  if length(coalesce(p_device, '')) between 16 and 100 then v_dev := encode(sha256(convert_to(p_device, 'UTF8')), 'hex'); end if;
  select * into w from public.cmd_workers where code = lower(trim(p_code)) and active for update;
  if not found or length(coalesce(p_pin, '')) > 200 then
    perform crypt(left(coalesce(p_pin, ''), 200), gen_salt('bf'));   -- takes as long as a real check
    return deny;
  end if;
  if v_dev is not null then
    select * into d from public.cmd_devices where worker_id = w.id and dev_hash = v_dev;
    known := found;
  end if;
  closed := case when known then d.locked_until else w.locked_until end;
  if closed is not null and closed > now() then perform crypt(coalesce(p_pin, ''), gen_salt('bf')); return deny; end if;
  if w.pin_hash is distinct from crypt(coalesce(p_pin, ''), w.pin_hash) then
    if known then
      update public.cmd_devices
         set fails = case when locked_until is not null then 1 else fails + 1 end,
             locked_until = case when locked_until is null and fails + 1 >= 5 then now() + interval '15 minutes' else null end
       where worker_id = w.id and dev_hash = v_dev;
    else
      update public.cmd_workers
         set fails = case when locked_until is not null then 1 else fails + 1 end,
             locked_until = case when locked_until is null and fails + 1 >= 5 then now() + interval '15 minutes' else null end
       where id = w.id;
    end if;
    return deny;
  end if;
  if not known then update public.cmd_workers set fails = 0, locked_until = null where id = w.id; end if;
  if w.role = 'admin' and not w.long_pw and length(p_pin) >= 12 then update public.cmd_workers set long_pw = true where id = w.id; w.long_pw := true; end if;
  if v_dev is not null then
    insert into public.cmd_devices(worker_id, dev_hash) values (w.id, v_dev)
      on conflict (worker_id, dev_hash) do update set fails = 0, locked_until = null, last_used = now();
    delete from public.cmd_devices where worker_id = w.id and dev_hash not in
      (select x.dev_hash from public.cmd_devices x where x.worker_id = w.id order by x.last_used desc, (x.dev_hash = v_dev) desc limit 20);
  end if;
  delete from public.cmd_sessions where expires_at < now();
  t := gen_random_uuid()::text;
  insert into public.cmd_sessions(token_hash, worker_id) values (encode(sha256(convert_to(t, 'UTF8')), 'hex'), w.id);
  return jsonb_build_object('ok', true, 'token', t, 'worker', public.cmd_worker_json(w, false), 'weak', w.role = 'admin' and not w.long_pw);
end $$;

-- First use only: creates the administrator. It needs the one-time setup code that the installer chose, and works once:
-- the code is removed when it is used. Refuses when an administrator exists or no code is stored.
-- To store a code on a database with no administrator, run in the SQL editor, with a code of your own of 12 or more characters:
--   insert into public.cmd_settings(key, body) values ('setup_code', to_jsonb(extensions.crypt('YOUR CODE', extensions.gen_salt('bf'))))
--     on conflict (key) do update set body = excluded.body;
create or replace function public.cmd_bootstrap(p_name text, p_code text, p_pin text, p_setup text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare h text;
begin
  if exists (select 1 from public.cmd_workers where role = 'admin') then return jsonb_build_object('ok', false, 'error', 'already_set_up'); end if;
  select body #>> '{}' into h from public.cmd_settings where key = 'setup_code' for update;
  if h is null then return jsonb_build_object('ok', false, 'error', 'no_setup_code'); end if;
  if length(coalesce(p_setup, '')) < 12 or length(p_setup) > 200 or h <> crypt(p_setup, h) then return jsonb_build_object('ok', false, 'error', 'wrong_setup_code'); end if;
  if coalesce(length(trim(p_code)), 0) < 3 or coalesce(trim(p_name), '') = '' then return jsonb_build_object('ok', false, 'error', 'bad_input'); end if;
  if length(coalesce(p_pin, '')) not between 12 and 200 then return jsonb_build_object('ok', false, 'error', 'weak_password'); end if;
  insert into public.cmd_workers(id, role, name, code, pin_hash, long_pw)
  values ('w_adm_' || substr(md5(random()::text || clock_timestamp()::text), 1, 8), 'admin', trim(p_name), lower(trim(p_code)), crypt(p_pin, gen_salt('bf')), true);
  delete from public.cmd_settings where key = 'setup_code';
  return public.cmd_login(p_code, p_pin);
end $$;

create or replace function public.cmd_logout(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin
  delete from public.cmd_sessions where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
  return jsonb_build_object('ok', true);
end $$;

-- An administrator changes their own password (at least 12 characters). The old one is asked again, and wrong tries count as at sign-in.
-- The administrator stays signed in here and is signed out everywhere else.
create or replace function public.cmd_set_password(p_token text, p_old text, p_new text, p_device text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers; w public.cmd_workers;
begin
  me := public.cmd_me(p_token);
  if me.role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'admin_only'); end if;
  select * into w from public.cmd_workers where id = me.id for update;
  if (w.locked_until is not null and w.locked_until > now()) or length(coalesce(p_old, '')) > 200 then return jsonb_build_object('ok', false, 'error', 'wrong_code_or_pin'); end if;
  if w.pin_hash is distinct from crypt(coalesce(p_old, ''), w.pin_hash) then
    update public.cmd_workers
       set fails = case when locked_until is not null then 1 else fails + 1 end,
           locked_until = case when locked_until is null and fails + 1 >= 5 then now() + interval '15 minutes' else null end
     where id = w.id;
    return jsonb_build_object('ok', false, 'error', 'wrong_code_or_pin');
  end if;
  if length(coalesce(p_new, '')) not between 12 and 200 then return jsonb_build_object('ok', false, 'error', 'weak_password'); end if;
  if p_new = p_old then return jsonb_build_object('ok', false, 'error', 'same_password'); end if;
  update public.cmd_workers set pin_hash = crypt(p_new, gen_salt('bf')), long_pw = true, fails = 0, locked_until = null where id = w.id;
  delete from public.cmd_sessions where worker_id = w.id and token_hash <> encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  delete from public.cmd_devices where worker_id = w.id;
  if length(coalesce(p_device, '')) between 16 and 100 then
    insert into public.cmd_devices(worker_id, dev_hash) values (w.id, encode(sha256(convert_to(p_device, 'UTF8')), 'hex'));
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Administrator: add or change a worker. p_pin sets a new PIN (6 or more characters); leave it empty to keep the old one.
create or replace function public.cmd_save_worker(p_token text, p_worker jsonb, p_pin text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers; w public.cmd_workers; v_id text; v_role text; v_lnt text; v_prom text; v_cg int;
begin
  me := public.cmd_me(p_token);
  if me.role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'admin_only'); end if;
  v_id := nullif(p_worker->>'id', ''); v_role := p_worker->>'role';
  if v_id is not null then
    select * into w from public.cmd_workers where id = v_id;
    if not found then return jsonb_build_object('ok', false, 'error', 'no_such_worker'); end if;
    if coalesce(p_pin, '') <> '' and w.role = 'admin' and length(p_pin) < 12 then return jsonb_build_object('ok', false, 'error', 'weak_password'); end if;
    if coalesce(p_pin, '') <> '' and length(p_pin) not between 6 and 200 then return jsonb_build_object('ok', false, 'error', 'bad_input'); end if;
    -- a Leader Neighbor moved to another Trainer's Care Group (build 0.31): her households and records follow her
    if w.role = 'ln' and coalesce(p_worker->>'lnt', '') <> '' and (p_worker->>'lnt') is distinct from w.lnt_id then
      select cg, prom_id into v_cg, v_prom from public.cmd_workers where id = p_worker->>'lnt' and role = 'lnt' and active;
      if not found then return jsonb_build_object('ok', false, 'error', 'no_such_trainer'); end if;
      v_lnt := p_worker->>'lnt';
      update public.cmd_workers set lnt_id = v_lnt, cg = v_cg where id = v_id;
      update public.cmd_records set lnt = v_lnt, prom = v_prom, seq = nextval('public.cmd_seq'), updated_at = now() where ln = v_id;
    end if;
    update public.cmd_workers set
      name = coalesce(nullif(trim(p_worker->>'name'), ''), name),
      active = coalesce((p_worker->>'active')::boolean, active),
      pin_hash = case when coalesce(p_pin, '') <> '' then crypt(p_pin, gen_salt('bf')) else pin_hash end,
      fails = case when coalesce(p_pin, '') <> '' then 0 else fails end,
      locked_until = case when coalesce(p_pin, '') <> '' then null else locked_until end,
      long_pw = case when coalesce(p_pin, '') <> '' then length(p_pin) >= 12 else long_pw end
    where id = v_id returning * into w;
    if coalesce(p_pin, '') <> '' or not w.active then
      delete from public.cmd_sessions where worker_id = v_id; delete from public.cmd_devices where worker_id = v_id;   -- a new PIN, or a removed worker: every device has to sign in again
    end if;
    return jsonb_build_object('ok', true, 'worker', public.cmd_worker_json(w, true));
  end if;
  if v_role not in ('clinic', 'prom', 'lnt', 'ln', 'enum', 'sup', 'tr') or coalesce(trim(p_worker->>'name'), '') = '' or coalesce(length(p_pin), 0) < 6
     or coalesce(length(trim(p_worker->>'code')), 0) < 3 then return jsonb_build_object('ok', false, 'error', 'bad_input'); end if;
  if v_role = 'lnt' then   -- a Trainer: belongs to a Promoter and leads a new Care Group
    v_prom := p_worker->>'prom';
    if not exists (select 1 from public.cmd_workers where id = v_prom and role = 'prom' and active) then return jsonb_build_object('ok', false, 'error', 'no_such_promoter'); end if;
    select coalesce(max(cg), 0) + 1 into v_cg from public.cmd_workers where role = 'lnt';
  elsif v_role = 'ln' then   -- a Leader Neighbor: belongs to a Trainer's Care Group
    v_lnt := p_worker->>'lnt';
    select cg into v_cg from public.cmd_workers where id = v_lnt and role = 'lnt' and active;
    if not found then return jsonb_build_object('ok', false, 'error', 'no_such_trainer'); end if;
  end if;
  begin
    insert into public.cmd_workers(id, role, name, lnt_id, prom_id, cg, code, pin_hash)
    values ('w_' || substr(md5(random()::text || clock_timestamp()::text), 1, 10), v_role, trim(p_worker->>'name'), v_lnt, v_prom, v_cg,
            lower(trim(p_worker->>'code')), crypt(p_pin, gen_salt('bf'))) returning * into w;
  exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'code_taken');
  end;
  return jsonb_build_object('ok', true, 'worker', public.cmd_worker_json(w, true));
end $$;

-- Internal: refuses an upload that is far larger than any real one. The largest example record is under 3 KB and the largest upload of
-- 200 records about 160 KB. It raises an error, so that the tablet keeps the records as not yet sent.
create or replace function public.cmd_check_size(p_records jsonb)
returns void language plpgsql immutable as $$
begin
  if jsonb_typeof(p_records) is distinct from 'array' then raise exception 'bad_input'; end if;
  if jsonb_array_length(p_records) > 1000 or length(p_records::text) > 5000000 then raise exception 'too_large_upload'; end if;
  if exists (select 1 from jsonb_array_elements(p_records) e where length(e::text) > 300000) then raise exception 'too_large_record'; end if;
end $$;

create or replace function public.cmd_settings_set(p_token text, p_body jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers;
begin
  me := public.cmd_me(p_token);
  if me.role <> 'admin' then return jsonb_build_object('ok', false, 'error', 'admin_only'); end if;
  if length(p_body::text) > 1000000 then return jsonb_build_object('ok', false, 'error', 'too_large'); end if;
  insert into public.cmd_settings(key, body) values ('cfg', p_body)
  on conflict (key) do update set body = excluded.body, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- Send records from a tablet (build 0.47, with the changes marked build 0.67).
create or replace function public.cmd_push(p_token text, p_records jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers; o public.cmd_workers; r jsonb; v_ty text; v_lnt text; v_prom text; v_u bigint; ok boolean;
        old_ public.cmd_records; nb jsonb; v_told text; n int := 0; k int := 0;
begin
  me := public.cmd_me(p_token);
  perform public.cmd_check_size(p_records);   -- build 0.67
  for r in select * from jsonb_array_elements(p_records) loop
    v_ty := r->>'ty'; v_u := coalesce((r->>'u')::bigint, 0);
    if coalesce(r->'body'->>'hidden', '') = 'true' then k := k + 1; continue; end if;   -- a placeholder for a record the sender may not see
    if coalesce(r->>'id', '') = '' or v_ty not in ('hh','p','v','ref','ev','gm','q','hv','k','ks','lm') or jsonb_typeof(r->'body') <> 'object' then k := k + 1; continue; end if;
    select * into o from public.cmd_workers where id = r->>'ln';
    if v_ty = 'lm' then
      -- a landmark added by a worker (build 0.43). It belongs to the worker who added it (ln = that worker). She sends her own;
      -- a Trainer or a Promoter may also change those of the workers under her (to remove one), and the administrator any.
      if not found or o.role not in ('admin', 'sup', 'enum', 'prom', 'lnt', 'ln') then k := k + 1; continue; end if;
      v_lnt := case when o.role = 'ln' then o.lnt_id when o.role = 'lnt' then o.id end;
      v_prom := case when o.role = 'prom' then o.id else (select prom_id from public.cmd_workers where id = v_lnt) end;
      ok := me.role = 'admin' or (o.id = me.id and me.role in ('sup', 'enum', 'prom', 'lnt', 'ln'))
            or (me.role = 'lnt' and o.role = 'ln' and v_lnt = me.id) or (me.role = 'prom' and o.role in ('ln', 'lnt') and v_prom = me.id);
      if ok is not true then k := k + 1; continue; end if;
      select * into old_ from public.cmd_records where ty = 'lm' and id = r->>'id';
      if found then
        if old_.ln is distinct from o.id or v_u <= old_.u then k := k + 1; continue; end if;   -- a landmark never changes owner
        update public.cmd_records set body = r->'body', u = v_u, seq = nextval('public.cmd_seq'), updated_by = me.id, updated_at = now() where ty = 'lm' and id = r->>'id';
      else
        insert into public.cmd_records(id, ty, ln, lnt, prom, body, u, updated_by) values (r->>'id', 'lm', o.id, v_lnt, v_prom, r->'body', v_u, me.id);
      end if;
      n := n + 1; continue;
    end if;
    if not found or o.role not in ('ln', 'lnt', 'enum') then k := k + 1; continue; end if;
    -- a census household belongs to the Enumerator who entered it, and to no Care Group, until the administrator gives it to a Leader Neighbor
    v_lnt := case when o.role = 'ln' then o.lnt_id when o.role = 'lnt' then o.id end;
    select prom_id into v_prom from public.cmd_workers where id = v_lnt;
    -- what each role may write
    ok := case me.role
      when 'admin'  then true
      when 'clinic' then v_ty in ('p', 'ref', 'ev', 'hv')   -- never KPC records
      when 'prom'   then (v_prom = me.id and v_ty in ('p', 'v', 'ref', 'ev', 'q', 'hv')) or (o.role = 'enum' and v_ty in ('p', 'v', 'ref'))   -- a Promoter re-checks people recorded at the census
      when 'lnt'    then v_lnt = me.id and (v_ty <> 'q' or (o.role = 'ln' and o.id <> me.id))
      when 'ln'     then o.id = me.id and v_ty <> 'q'
      -- an Enumerator also keeps her KPC interviews (k) and sampled households (ks), and may send a referral made at a KPC interview
      when 'enum'   then (o.id = me.id and v_ty in ('hh', 'p', 'ref', 'k', 'ks')) or (v_ty = 'ref' and coalesce(r->'body'->>'src', '') = 'kpc')
      else false end;
    if ok and v_ty = 'q' and o.id = me.id then ok := false; end if;   -- nobody scores herself
    if ok is not true then k := k + 1; continue; end if;   -- "is not true" also rejects a comparison with an empty Trainer or Promoter
    select * into old_ from public.cmd_records where ty = v_ty and id = r->>'id';
    if found then
      -- the existing copy must also be inside the caller's scope (a record cannot be moved out of someone else's area)
      if (me.role in ('admin', 'clinic') or (me.role = 'prom' and (old_.prom = me.id or exists (select 1 from public.cmd_workers w where w.id = old_.ln and w.role = 'enum'))) or (me.role = 'lnt' and old_.lnt = me.id) or (me.role in ('ln', 'enum') and old_.ln = me.id)) is not true then
        if v_ty = 'hv' and me.role = 'ln' then n := n + 1; else k := k + 1; end if; continue;   -- build 0.67: the count does not tell a Leader Neighbor that such a record exists
      end if;
      if v_ty = 'p' then
        -- build 0.47: a reduced record (wh) comes from a tablet that holds only the name and the consent lines. Only its consent lines are taken;
        -- the health details already stored are kept. A full record is merged as before, and never stores the wh mark.
        if coalesce(r->'body'->>'wh', '') = 'true' then
          nb := public.cmd_merge_person(old_.body, old_.body || jsonb_build_object('con', coalesce(r->'body'->'con', '[]'::jsonb), 'cs', coalesce(r->'body'->'cs', old_.body->'cs')), true);
        else
          nb := public.cmd_merge_person(old_.body, (r->'body') - 'wh', v_u >= old_.u);
        end if;
        update public.cmd_records set body = nb, u = greatest(old_.u, v_u),
               ln = o.id, lnt = v_lnt, prom = v_prom, seq = nextval('public.cmd_seq'), updated_by = me.id, updated_at = now()
         where ty = v_ty and id = r->>'id';
        -- when visits resume, the person's visits, referrals and events are sent again to the Leader Neighbor and the Trainer
        if coalesce(old_.body->'cs'->>'w', '') = 'true' and coalesce(nb->'cs'->>'w', '') <> 'true' then
          update public.cmd_records set seq = nextval('public.cmd_seq') where ty in ('v', 'ref', 'ev', 'hv') and body->>'p' = r->>'id';
        end if;
      elsif v_ty = 'ref' then
        update public.cmd_records set body = public.cmd_merge_ref(old_.body, r->'body', v_u >= old_.u, me.role), u = greatest(old_.u, v_u),
               ln = o.id, lnt = v_lnt, prom = v_prom, seq = nextval('public.cmd_seq'), updated_by = me.id, updated_at = now()
         where ty = v_ty and id = r->>'id';
      elsif v_ty = 'hv' then   -- confidential ART support record: the two copies are joined, the newer on top, so that neither side's fields are lost
        -- build 0.67: while the person has not agreed that the Leader Neighbor may know, nothing she sends changes the record. Only the Trainer,
        -- the Promoter, the clinic or the administrator can record that agreement. Her tablet gets the usual answer, so it learns nothing.
        -- (After the support was stopped there is no record to protect, and what the person tells her counts as at a first record.)
        if me.role = 'ln' and coalesce(old_.body->>'art', '') = 'true' and coalesce(old_.body->>'lnOk', '') <> 'true' then n := n + 1; continue; end if;
        nb := case when v_u >= old_.u then old_.body || (r->'body') else (r->'body') || old_.body end;
        v_told := case when o.role = 'ln' and coalesce(nb->>'lnOk', '') = 'true' then o.id else old_.ln_told end;
        update public.cmd_records set body = nb, u = greatest(old_.u, v_u), ln_told = v_told,
               ln = o.id, lnt = v_lnt, prom = v_prom, seq = nextval('public.cmd_seq'), updated_by = me.id, updated_at = now()
         where ty = v_ty and id = r->>'id';
      elsif v_u > old_.u then
        update public.cmd_records set body = r->'body', u = v_u, ln = o.id, lnt = v_lnt, prom = v_prom,
               seq = nextval('public.cmd_seq'), updated_by = me.id, updated_at = now()
         where ty = v_ty and id = r->>'id';
      else k := k + 1; continue;
      end if;
    elsif v_ty = 'p' and coalesce(r->'body'->>'wh', '') = 'true' then k := k + 1; continue;   -- a reduced record never creates a person
    else
      insert into public.cmd_records(id, ty, ln, lnt, prom, ln_told, body, u, updated_by)
      values (r->>'id', v_ty, o.id, v_lnt, v_prom, case when v_ty = 'hv' and o.role = 'ln' and coalesce(r->'body'->>'lnOk', '') = 'true' then o.id end, case when v_ty = 'ref' then public.cmd_merge_ref('{}'::jsonb, r->'body', true, me.role) else r->'body' end, v_u, me.id);
    end if;
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'saved', n, 'skipped', k);
end $$;

-- Fetch records changed since the caller's last sync (build 0.47, with the changes marked build 0.67).
create or replace function public.cmd_pull(p_token text, p_since bigint)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers; out_ jsonb;
begin
  me := public.cmd_me(p_token);
  select jsonb_build_object('ok', true, 'seq', coalesce(max(q.seq), p_since), 'count', count(*),
           'records', coalesce(jsonb_agg(jsonb_build_object('ty', q.ty, 'u', q.u, 'body',
             -- a Leader Neighbor receives an ART support record only when the person has agreed that she may know. Otherwise nothing is sent
             -- (build 0.67), except that a Leader Neighbor who did know is told to remove the record when the person withdraws the agreement
             -- build 0.47: a Leader Neighbor and a Trainer receive only the name, the household and the consent lines of a person who declined or stopped visits
             case when q.ty = 'p' and me.role in ('ln', 'lnt') and coalesce(q.body->'cs'->>'w', '') = 'true'
                  then jsonb_strip_nulls(jsonb_build_object('id', q.body->>'id', 'hh', q.body->'hh', 'name', q.body->'name', 'con', q.body->'con', 'cs', q.body->'cs', 'death', q.body->'death', 'out', q.body->'out', 'wh', true))
                  when q.ty = 'hv' and me.role = 'ln' and coalesce(q.body->>'lnOk', '') <> 'true'
                  then jsonb_build_object('id', q.body->>'id', 'hidden', true)
                  -- a Survey supervisor receives a household already given to a Leader Neighbor as its place on the map and its census status only
                  when q.ty = 'hh' and me.role = 'sup' and not exists (select 1 from public.cmd_workers w where w.id = q.ln and w.role = 'enum')
                  then jsonb_strip_nulls(jsonb_build_object('id', q.body->>'id', 'ln', q.body->'ln', 'no', q.body->'no', 'head', q.body->'head', 'ng', q.body->'ng', 'pend', q.body->'pend', 'slim', true,
                         'cen', jsonb_build_object('st', q.body->'cen'->'st', 'd', q.body->'cen'->'d', 'by', q.body->'cen'->'by', 'gps', q.body->'cen'->'gps', 'lm', q.body->'cen'->'lm')))
                  else q.body end) order by q.seq), '[]'::jsonb))
    into out_
    from (select * from public.cmd_records t
           where t.seq > p_since
             and not (me.role = 'ln' and t.ty = 'hv' and coalesce(t.body->>'lnOk', '') <> 'true' and t.ln_told is distinct from me.id)
             -- build 0.47: the visits, events and referrals of such a person are not sent to a Leader Neighbor or a Trainer, except a referral
             -- that is still open and urgent (to be seen today or within days), which is still followed up
             and not (me.role in ('ln', 'lnt') and t.ty in ('v', 'ref', 'ev', 'hv')
                      and exists (select 1 from public.cmd_records pp where pp.ty = 'p' and pp.id = t.body->>'p' and coalesce(pp.body->'cs'->>'w', '') = 'true')
                      and not (t.ty = 'ref' and coalesce(t.body->>'seen', '') = '' and coalesce(t.body->>'closed', '') = '' and coalesce(t.body->>'urg', '9') in ('1', '2')))
             and (me.role = 'admin' or (me.role = 'clinic' and t.ty not in ('k', 'ks')) or (me.role = 'prom' and (t.prom = me.id or (t.ty in ('hh', 'p', 'v', 'ref', 'k', 'ks') and exists (select 1 from public.cmd_workers w where w.id = t.ln and w.role = 'enum')))) or (me.role = 'lnt' and t.lnt = me.id) or (me.role in ('ln', 'enum') and t.ln = me.id)
                  -- a Survey supervisor reads the KPC records, the census households and their adults not yet given to a Leader Neighbor,
                  -- and every other household in the reduced form above (place and census status), so that her map stays complete
                  -- landmarks (build 0.43): a worker's own; the Survey supervisor reads all; and they go down: the Administrator's and the
                  -- Survey supervisor's reach every worker, a Promoter's reach her Trainers and their Leader Neighbors, a Trainer's reach her Leader Neighbors
                  or (t.ty = 'lm' and me.role <> 'tr' and (t.ln = me.id or me.role = 'sup'
                       or exists (select 1 from public.cmd_workers a where a.id = t.ln and a.role in ('admin', 'sup'))
                       or (me.role = 'ln' and (t.ln = me.lnt_id or t.ln = (select w.prom_id from public.cmd_workers w where w.id = me.lnt_id)))
                       or (me.role = 'lnt' and t.ln = me.prom_id)))
                  or (me.role = 'sup' and (t.ty in ('k', 'ks', 'hh') or (t.ty = 'p' and exists (select 1 from public.cmd_workers w where w.id = t.ln and w.role = 'enum')))))
           order by t.seq limit 1000) q;
  return out_;
end $$;

revoke execute on function public.cmd_me(text), public.cmd_check_size(jsonb) from public, anon, authenticated;
revoke execute on function public.cmd_login(text, text, text), public.cmd_bootstrap(text, text, text, text), public.cmd_logout(text), public.cmd_set_password(text, text, text, text),
  public.cmd_synced(text, int), public.cmd_settings_set(text, jsonb), public.cmd_save_worker(text, jsonb, text), public.cmd_push(text, jsonb), public.cmd_pull(text, bigint) from public;
grant execute on function public.cmd_login(text, text, text), public.cmd_bootstrap(text, text, text, text), public.cmd_logout(text), public.cmd_set_password(text, text, text, text),
  public.cmd_synced(text, int), public.cmd_settings_set(text, jsonb), public.cmd_save_worker(text, jsonb, text), public.cmd_push(text, jsonb), public.cmd_pull(text, bigint) to anon, authenticated;

commit;
notify pgrst, 'reload schema';

-- Check: every value should be true, and administrators_to_change is the number of administrators who will be asked for a new password.
select to_regprocedure('public.cmd_login(text,text)') is null and to_regprocedure('public.cmd_login(text,text,text)') is not null as new_sign_in,
       to_regprocedure('public.cmd_bootstrap(text,text,text)') is null as old_setup_removed,
       not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cmd_sessions' and column_name = 'token') as tokens_hashed,
       not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and c.relname like 'cmd\_%' and not c.relrowsecurity) as all_tables_closed,
       (select count(*) from public.cmd_workers where role = 'admin' and active and not long_pw) as administrators_to_change;
