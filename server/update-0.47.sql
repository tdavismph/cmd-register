-- CMD Register, update for build 0.47: consent, and "no more visits".
-- Run once in the Supabase SQL editor of the cmd-register project. It can be run again without harm.
-- Each person's record carries its consent lines (con) and a short status (cs). When cs.w is true the person declined or asked for
-- visits to stop. From then on a Leader Neighbor and a Trainer receive only the person's name, household and consent lines, and none of
-- the person's visits, events or referrals, except a referral that is still open and urgent. The Promoter, the clinic and the
-- Administrator still receive the full record, so reports cover everyone. When visits resume, the full record is sent again.
-- It adds no table and changes no records: three functions are replaced.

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
  -- consent lines recorded on two devices are all kept, in the order in which they were recorded
  if jsonb_typeof(old_->'con') = 'array' or jsonb_typeof(new_->'con') = 'array' then
    base := base || jsonb_build_object('con', (select coalesce(jsonb_agg(e order by e->>'d', coalesce((e->>'t')::numeric, 0), e::text), '[]'::jsonb)
      from (select distinct e from jsonb_array_elements(coalesce(old_->'con', '[]'::jsonb) || coalesce(new_->'con', '[]'::jsonb)) e) x));
  end if;
  return base;
end $$;

create or replace function public.cmd_push(p_token text, p_records jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers; o public.cmd_workers; r jsonb; v_ty text; v_lnt text; v_prom text; v_u bigint; ok boolean;
        old_ public.cmd_records; nb jsonb; n int := 0; k int := 0;
begin
  me := public.cmd_me(p_token);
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
      if (me.role in ('admin', 'clinic') or (me.role = 'prom' and (old_.prom = me.id or exists (select 1 from public.cmd_workers w where w.id = old_.ln and w.role = 'enum'))) or (me.role = 'lnt' and old_.lnt = me.id) or (me.role in ('ln', 'enum') and old_.ln = me.id)) is not true then k := k + 1; continue; end if;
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
        update public.cmd_records set body = case when v_u >= old_.u then old_.body || (r->'body') else (r->'body') || old_.body end, u = greatest(old_.u, v_u),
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
      insert into public.cmd_records(id, ty, ln, lnt, prom, body, u, updated_by)
      values (r->>'id', v_ty, o.id, v_lnt, v_prom, case when v_ty = 'ref' then public.cmd_merge_ref('{}'::jsonb, r->'body', true, me.role) else r->'body' end, v_u, me.id);
    end if;
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'saved', n, 'skipped', k);
end $$;

create or replace function public.cmd_pull(p_token text, p_since bigint)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare me public.cmd_workers; out_ jsonb;
begin
  me := public.cmd_me(p_token);
  select jsonb_build_object('ok', true, 'seq', coalesce(max(q.seq), p_since), 'count', count(*),
           'records', coalesce(jsonb_agg(jsonb_build_object('ty', q.ty, 'u', q.u, 'body',
             -- a Leader Neighbor receives an ART support record only when the person has agreed that she may know; otherwise an empty placeholder
             -- build 0.47: a Leader Neighbor and a Trainer receive only the name, the household and the consent lines of a person who declined or stopped visits
             case when q.ty = 'p' and me.role in ('ln', 'lnt') and coalesce(q.body->'cs'->>'w', '') = 'true'
                  then jsonb_strip_nulls(jsonb_build_object('id', q.body->>'id', 'hh', q.body->'hh', 'name', q.body->'name', 'con', q.body->'con', 'cs', q.body->'cs', 'death', q.body->'death', 'out', q.body->'out', 'wh', true))
                  when q.ty = 'hv' and me.role = 'ln' and coalesce(q.body->>'lnOk', '') <> 'true'
                  then jsonb_build_object('id', q.body->>'id', 'p', q.body->>'p', 'hidden', true)
                  -- a Survey supervisor receives a household already given to a Leader Neighbor as its place on the map and its census status only
                  when q.ty = 'hh' and me.role = 'sup' and not exists (select 1 from public.cmd_workers w where w.id = q.ln and w.role = 'enum')
                  then jsonb_strip_nulls(jsonb_build_object('id', q.body->>'id', 'ln', q.body->'ln', 'no', q.body->'no', 'head', q.body->'head', 'ng', q.body->'ng', 'pend', q.body->'pend', 'slim', true,
                         'cen', jsonb_build_object('st', q.body->'cen'->'st', 'd', q.body->'cen'->'d', 'by', q.body->'cen'->'by', 'gps', q.body->'cen'->'gps', 'lm', q.body->'cen'->'lm')))
                  else q.body end) order by q.seq), '[]'::jsonb))
    into out_
    from (select * from public.cmd_records t
           where t.seq > p_since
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

-- Check: the three functions now know the consent status.
select proname, position('cs' in prosrc) > 0 or position('con' in prosrc) > 0 as knows_consent from pg_proc where proname in ('cmd_push', 'cmd_pull', 'cmd_merge_person') order by 1;
