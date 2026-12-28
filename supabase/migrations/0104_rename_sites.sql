-- 0104_rename_sites.sql – Đổi tên kho: "DC ..." → "Retail ...", "TTPP ..." → "FMCG ...", "Cool Chain" → "Coldchain" (cả bộ phận và kho).
-- 1) Đổi tên trong mọi bảng đang dùng. 2) Trigger: nguồn còn ghi tên cũ (đồng bộ Sheet, file dán) tự thành tên mới khi ghi.
-- Giữ nguyên: nhật ký, ảnh chụp danh sách OB đã chốt, dòng thưởng đã tính, mã scheme sign-on, cây tổ chức (Seat).
-- Hoàn tác: supabase/rollback/0104_rename_sites_rollback.sql.

-- Giữ cùng luật với shared/siteNames.ts.
create or replace function app.site_new(p text) returns text
language sql immutable set search_path = ''
as $$
  select case
    when p ~* '^\s*dc\s+(?!hub\M)\S' then regexp_replace(p, '^\s*dc\s+', 'Retail ', 'i')
    when p ~* '^\s*ttpp\s+\S' then regexp_replace(p, '^\s*ttpp\s+', 'FMCG ', 'i')
    when p ~* '^\s*(cool|cold)\s*chain\M' then regexp_replace(p, '^\s*(cool|cold)\s*chain\M', 'Coldchain', 'i')
    else p end
$$;

create or replace function app.site_old(p text) returns text
language sql immutable set search_path = ''
as $$
  select case
    when p ~ '^Retail \S' then regexp_replace(p, '^Retail ', 'DC ')
    when p ~ '^FMCG \S' then regexp_replace(p, '^FMCG ', 'TTPP ')
    when p ~ '^Coldchain\M' then regexp_replace(p, '^Coldchain', 'Cool Chain')
    else p end
$$;

-- Đổi mọi khóa và giá trị chuỗi là tên kho trong một jsonb.
create or replace function app.site_json(p jsonb, p_back boolean default false) returns jsonb
language plpgsql immutable set search_path = ''
as $$
begin
  if p is null then return null; end if;
  case jsonb_typeof(p)
    when 'string' then return to_jsonb(case when p_back then app.site_old(p #>> '{}') else app.site_new(p #>> '{}') end);
    when 'array' then return (select coalesce(jsonb_agg(app.site_json(x, p_back) order by i), '[]') from jsonb_array_elements(p) with ordinality t(x, i));
    when 'object' then return (select coalesce(jsonb_object_agg(case when p_back then app.site_old(k) else app.site_new(k) end, app.site_json(v, p_back)), '{}') from jsonb_each(p) t(k, v));
    else return p;
  end case;
end $$;

-- Đổi toàn bộ dữ liệu; p_back = true là đổi ngược (dùng cho hoàn tác). Trả về số dòng đã đổi theo cột.
create or replace function app.site_rename_data(p_back boolean) returns jsonb
language plpgsql set search_path = ''
as $$
declare
  f constant text := case when p_back then 'app.site_old' else 'app.site_new' end;
  t text[]; n int; out_ jsonb := '{}';
begin
  -- danh mục: tên mới đã có sẵn thì bỏ dòng tên cũ
  execute format($q$delete from public.dropdown_options o where o.list_key in ('site', 'dept') and %1$s(o.value) <> o.value
    and exists (select 1 from public.dropdown_options x where x.list_key = o.list_key and x.value = %1$s(o.value))$q$, f);
  execute format($q$update public.dropdown_options set value = %1$s(value) where list_key in ('site', 'dept') and %1$s(value) <> value$q$, f);
  get diagnostics n = row_count; out_ := out_ || jsonb_build_object('dropdown_options', n);
  execute format($q$delete from public.hierarchy o where %1$s(o.child_value) <> o.child_value and exists (select 1 from public.hierarchy x
    where x.parent_type = o.parent_type and x.parent_value = %1$s(o.parent_value) and x.child_value = %1$s(o.child_value))$q$, f);
  execute format($q$update public.hierarchy set child_value = %1$s(child_value), parent_value = %1$s(parent_value)
    where %1$s(child_value) <> child_value or %1$s(parent_value) <> parent_value$q$, f);
  get diagnostics n = row_count; out_ := out_ || jsonb_build_object('hierarchy', n);

  -- hồ sơ: tăng row_version để form đang mở với tên cũ không ghi đè; không đụng updated_at
  execute format($q$update public.recruitment_records set site = %1$s(site), dept = %1$s(dept), row_version = row_version + 1
    where %1$s(site) <> site or %1$s(dept) <> dept$q$, f);
  get diagnostics n = row_count; out_ := out_ || jsonb_build_object('recruitment_records', n);

  foreach t slice 1 in array array[
    ['ffm_positions', 'site'], ['ffm_positions', 'dept'], ['ffm_transfers', 'from_site'], ['ffm_transfers', 'to_site'],
    ['ffm_transfers', 'from_dept'], ['ffm_transfers', 'to_dept'], ['ffm_sites', 'name'], ['ffm_sites', 'dept'],
    ['ffm_monthly', 'dept'], ['ffm_monthly_dc', 'dc'], ['ffm_monthly_dc', 'dept'], ['ffm_weekly_dc', 'dc'], ['ffm_weekly_dc', 'dept'],
    ['ffm_churn', 'dc'], ['ffm_churn', 'dept'], ['hiring_operation', 'site'], ['hiring_operation', 'dept'],
    ['hiring_requests', 'site'], ['hiring_requests', 'dept'], ['interview_matrix', 'dept'], ['targets', 'dept'],
    ['ta_split_manual', 'site'], ['dc_hubs', 'ffm_site'], ['dc_hubs', 'name']] loop
    execute format('update public.%1$I set %2$I = %3$s(%2$I) where %3$s(%2$I) <> %2$I', t[1], t[2], f);
    get diagnostics n = row_count; out_ := out_ || jsonb_build_object(t[1] || '.' || t[2], n);
  end loop;

  execute format($q$update public.bonus_signon_schemes s set sites = (select array_agg(%1$s(x) order by i) from unnest(s.sites) with ordinality u(x, i))
    where exists (select 1 from unnest(s.sites) x where %1$s(x) <> x)$q$, f);
  get diagnostics n = row_count; out_ := out_ || jsonb_build_object('bonus_signon_schemes', n);

  foreach t slice 1 in array array[['bonus_settings', 'config'], ['bonus_periods', 'config'], ['saved_views', 'config'], ['user_preferences', 'filters']] loop
    execute format('update public.%1$I set %2$I = app.site_json(%2$I, $1) where app.site_json(%2$I, $1) <> %2$I', t[1], t[2]) using p_back;
    get diagnostics n = row_count; out_ := out_ || jsonb_build_object(t[1], n);
  end loop;

  -- mốc so sánh của đồng bộ Sheet: không đổi thì lần sau tưởng web đã tự sửa kho
  execute format($q$update public.sheet_sync_state set vals = vals || jsonb_strip_nulls(jsonb_build_object('site', %1$s(vals ->> 'site'), 'dept', %1$s(vals ->> 'dept')))
    where %1$s(vals ->> 'site') <> vals ->> 'site' or %1$s(vals ->> 'dept') <> vals ->> 'dept'$q$, f);
  get diagnostics n = row_count; out_ := out_ || jsonb_build_object('sheet_sync_state', n);
  return out_;
end $$;

-- ============ trigger: ghi tên cũ thì tự thành tên mới ============
create or replace function app.tg_site_new() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  c text; j jsonb := to_jsonb(new); ch jsonb := '{}';
begin
  foreach c in array tg_argv loop
    if jsonb_typeof(j -> c) = 'null' then continue; end if;
    if app.site_json(j -> c) <> j -> c then ch := ch || jsonb_build_object(c, app.site_json(j -> c)); end if;
  end loop;
  if ch <> '{}' then new := jsonb_populate_record(new, ch); end if;
  return new;
end $$;

do $$
declare t text[];
begin
  foreach t slice 1 in array array[
    ['recruitment_records', 'site, dept'], ['ffm_positions', 'site, dept'], ['ffm_sites', 'name, dept'], ['ffm_monthly', 'dept, dept'],
    ['ffm_monthly_dc', 'dc, dept'], ['ffm_weekly_dc', 'dc, dept'], ['ffm_churn', 'dc, dept'], ['hiring_operation', 'site, dept'],
    ['hiring_requests', 'site, dept'], ['ta_split_manual', 'site, site'], ['dc_hubs', 'ffm_site, ffm_site'],
    ['bonus_signon_schemes', 'sites, sites'], ['bonus_settings', 'config, config']] loop
    execute format('drop trigger if exists aa_site_new on public.%I', t[1]);
    execute format('create trigger aa_site_new before insert or update of %2$s on public.%1$I for each row execute function app.tg_site_new(%2$s)',
      t[1], case when split_part(t[2], ', ', 1) = split_part(t[2], ', ', 2) then split_part(t[2], ', ', 1) else t[2] end);
  end loop;
end $$;

-- ============ đồng bộ Sheet: đổi tên ngay khi nhận dòng để so 3 bên cùng một tên ============
do $mig$
declare
  d text := replace(pg_get_functiondef('public.sheet_sync_apply(jsonb,boolean)'::regprocedure), E'\r', '');
  a constant text := 'v_new := it -> ''vals'';';
begin
  if position('app.site_new' in d) > 0 then return; end if;
  if position(a in d) = 0 then raise exception '0104: sheet_sync_apply does not match 0092'; end if;
  execute replace(d, a, a || E'\n      v_new := v_new || jsonb_strip_nulls(jsonb_build_object(''site'', app.site_new(v_new ->> ''site''), ''dept'', app.site_new(v_new ->> ''dept'')));');
end $mig$;

revoke all on function app.site_new(text), app.site_old(text), app.site_json(jsonb, boolean), app.site_rename_data(boolean), app.tg_site_new() from public, anon, authenticated;

do $$
declare r jsonb := app.site_rename_data(false);
begin
  raise notice '0104: %', r;
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
    values (null, 'system', 'admin', 'SITE_RENAME', null, '', r);
end $$;
