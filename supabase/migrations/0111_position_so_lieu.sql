-- 0111_position_so_lieu.sql – Chức danh "Kiểm soát Dữ liệu ..." → "Kiểm soát Số liệu ..." (user chốt 28/12/2026).
-- Ví dụ: "Nhân viên Kiểm soát Dữ liệu Kho vận" → "Nhân viên Kiểm soát Số liệu Kho vận". Tên mới đã có sẵn trong danh mục thì gộp vào.
-- Giữ nguyên: "Phân tích Dữ liệu Nhân sự", "Quản trị Cơ sở Dữ liệu", nhật ký, danh sách OB đã chốt, phiếu Seat đã cấp mã.
-- Trigger aa_position_new: nguồn còn ghi tên cũ (Sheet, file dán) tự thành tên mới khi ghi. Chạy lại không đổi gì thêm.
-- Hai dòng cùng kho, cùng năm (ffm_positions) trùng tên sau khi đổi thì dừng cả migration, không tự cộng số.
-- Hoàn tác: supabase/rollback/0111_position_so_lieu_rollback.sql.

-- Giữ cùng luật với renamePosition trong shared/positionCatalog.ts.
create or replace function app.position_new(p text) returns text
language sql immutable set search_path = ''
as $$
  select case
    when v ~ '^\s*[Nn]hân\s+[Vv]iên\s+[Kk]iểm\s+[Ss]oát\s+[Ss]ố\s+[Ll]iệu\s+[Kk]ho\s+[Vv]ận\s*$' then 'Nhân viên Kiểm soát Số liệu Kho vận'
    when v ~ '^\s*[Cc]huyên\s+[Vv]iên\s+[Kk]iểm\s+[Ss]oát\s+[Ss]ố\s+[Ll]iệu\s+[Kk]ho\s+[Vv]ận\s*$' then 'Chuyên viên Kiểm soát Số liệu Kho vận'
    else v end
  from (select regexp_replace(regexp_replace(p, '([Kk]iểm\s+[Ss]oát\s+)Dữ(\s+[Ll]iệu)', '\1Số\2', 'g'),
                              '([Kk]iểm\s+[Ss]oát\s+)dữ(\s+[Ll]iệu)', '\1số\2', 'g') as v) t
$$;

-- Đổi mọi khóa và giá trị chuỗi là chức danh trong một jsonb (bộ lọc, view đã lưu, cấu hình).
create or replace function app.position_json(p jsonb) returns jsonb
language plpgsql immutable set search_path = ''
as $$
begin
  if p is null then return null; end if;
  case jsonb_typeof(p)
    when 'string' then return to_jsonb(app.position_new(p #>> '{}'));
    when 'array' then return (select coalesce(jsonb_agg(app.position_json(x) order by i), '[]') from jsonb_array_elements(p) with ordinality t(x, i));
    when 'object' then return (select coalesce(jsonb_object_agg(app.position_new(k), app.position_json(v)), '{}') from jsonb_each(p) t(k, v));
    else return p;
  end case;
end $$;

create or replace function app.tg_position_new() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  c text; j jsonb := to_jsonb(new); ch jsonb := '{}';
begin
  foreach c in array tg_argv loop
    if app.position_new(j ->> c) <> j ->> c then ch := ch || jsonb_build_object(c, app.position_new(j ->> c)); end if;
  end loop;
  if ch <> '{}' then new := jsonb_populate_record(new, ch); end if;
  return new;
end $$;

revoke all on function app.position_new(text), app.position_json(jsonb), app.tg_position_new() from public, anon, authenticated;

do $$
declare
  t text[]; n int; dup text; r jsonb := '{}';
begin
  select string_agg(format('%s / %s / %s', year, site, x), '; ') into dup from (
    select year, site, app.position_new("position") x from public.ffm_positions
     group by year, dept, region, site, app.position_new("position") having count(*) > 1) d;
  if dup is not null then raise exception '0111: duplicate ffm_positions after rename, merge first: %', dup; end if;

  -- nhật ký: mỗi tên trong danh mục một dòng (cùng mẫu 0027), đếm hồ sơ trước khi đổi
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  select null, 'system', 'admin', 'DROPDOWN', null, '',
         jsonb_build_object('position', jsonb_build_object('old', o.value, 'new', app.position_new(o.value) || ' (đổi Dữ liệu thành Số liệu; '
           || (select count(*) from public.recruitment_records x where x.position = o.value) || ' hồ sơ)'))
    from public.dropdown_options o where o.list_key = 'position' and app.position_new(o.value) <> o.value;

  -- danh mục: gộp về một tên. Giữ dòng đã mang tên mới, không có thì dòng đứng trước; còn dùng ở một dòng thì tên gộp vẫn còn dùng.
  update public.dropdown_options o set active = true
   where o.list_key = 'position' and not o.active and app.position_new(o.value) = o.value
     and exists (select 1 from public.dropdown_options x where x.list_key = 'position' and x.active and x.value <> o.value and app.position_new(x.value) = o.value);
  delete from public.dropdown_options o using (
    select ctid, row_number() over (partition by app.position_new(value) order by (app.position_new(value) = value) desc, active desc, sort_order) k
      from public.dropdown_options where list_key = 'position') d
   where o.ctid = d.ctid and d.k > 1;
  update public.dropdown_options set value = app.position_new(value) where list_key = 'position' and app.position_new(value) <> value;
  get diagnostics n = row_count; r := r || jsonb_build_object('dropdown_options', n);

  -- vị trí Seat phải đổi trước phiếu Seat (trigger kiểm vị trí)
  update public.seat_positions o set active = true
   where not o.active and app.position_new(o.vi_tri) = o.vi_tri
     and exists (select 1 from public.seat_positions x where x.active and x.id <> o.id and x.ranking = o.ranking and app.position_new(x.vi_tri) = o.vi_tri);
  delete from public.seat_positions o using (
    select id, row_number() over (partition by app.position_new(vi_tri), ranking order by (app.position_new(vi_tri) = vi_tri) desc, active desc, id) k
      from public.seat_positions) d
   where o.id = d.id and d.k > 1;
  update public.seat_positions set vi_tri = app.position_new(vi_tri) where app.position_new(vi_tri) <> vi_tri;
  get diagnostics n = row_count; r := r || jsonb_build_object('seat_positions', n);

  -- Chỉ đổi chữ: tắt kiểm vị trí và sơ đồ để phiếu cũ không làm hỏng cả migration.
  alter table public.seat_requests disable trigger seat_requests_position_check;
  alter table public.seat_requests disable trigger seat_requests_org_check;
  update public.seat_requests set vi_tri_ap = app.position_new(vi_tri_ap), vi_tri_offer_vi = app.position_new(vi_tri_offer_vi)
   where status <> 'da_cap_ma' and (app.position_new(vi_tri_ap) <> vi_tri_ap or app.position_new(vi_tri_offer_vi) <> vi_tri_offer_vi);
  get diagnostics n = row_count; r := r || jsonb_build_object('seat_requests', n);
  alter table public.seat_requests enable trigger seat_requests_position_check;
  alter table public.seat_requests enable trigger seat_requests_org_check;

  -- hồ sơ: tăng row_version để form đang mở với tên cũ không ghi đè; không đụng updated_at
  update public.recruitment_records set position = app.position_new(position), row_version = row_version + 1
   where app.position_new(position) <> position;
  get diagnostics n = row_count; r := r || jsonb_build_object('recruitment_records', n);

  foreach t slice 1 in array array[
    ['applications', 'position'], ['targets', 'position'], ['hiring_operation', 'position'], ['hiring_requests', 'position'],
    ['interview_matrix', 'position'], ['ffm_positions', 'position'], ['ffm_transfers', 'from_position'], ['ffm_transfers', 'to_position'],
    ['ta_split_manual', 'position'], ['dc_staff', 'position'], ['dc_requests', 'position']] loop
    execute format('update public.%1$I set %2$I = app.position_new(%2$I) where app.position_new(%2$I) <> %2$I', t[1], t[2]);
    get diagnostics n = row_count; r := r || jsonb_build_object(t[1] || '.' || t[2], n);
  end loop;

  foreach t slice 1 in array array[['saved_views', 'config'], ['user_preferences', 'filters'], ['ta_split_settings', 'data']] loop
    execute format('update public.%1$I set %2$I = app.position_json(%2$I) where app.position_json(%2$I) <> %2$I', t[1], t[2]);
    get diagnostics n = row_count; r := r || jsonb_build_object(t[1], n);
  end loop;

  -- mốc so sánh của đồng bộ Sheet: không đổi thì lần sau tưởng web đã tự sửa vị trí
  update public.sheet_sync_state set vals = vals || jsonb_build_object('position', app.position_new(vals ->> 'position'))
   where app.position_new(vals ->> 'position') <> vals ->> 'position';
  get diagnostics n = row_count; r := r || jsonb_build_object('sheet_sync_state', n);
  raise notice '0111: %', r;
end $$;

-- ============ trigger: ghi tên cũ thì tự thành tên mới ============
do $$
declare t text[];
begin
  foreach t slice 1 in array array[
    ['recruitment_records', 'position'], ['applications', 'position'], ['targets', 'position'], ['hiring_operation', 'position'],
    ['hiring_requests', 'position'], ['interview_matrix', 'position'], ['ffm_positions', 'position'],
    ['ta_split_manual', 'position'], ['dc_staff', 'position'], ['dc_requests', 'position'], ['seat_requests', 'vi_tri_ap'], ['seat_requests', 'vi_tri_offer_vi']] loop
    execute format('drop trigger if exists %I on public.%I', case when t[2] = 'vi_tri_offer_vi' then 'aa_position_new_offer' else 'aa_position_new' end, t[1]);
    execute format('create trigger %3$I before insert or update of %2$I on public.%1$I for each row execute function app.tg_position_new(%2$L)', t[1], t[2],
      case when t[2] = 'vi_tri_offer_vi' then 'aa_position_new_offer' else 'aa_position_new' end);
  end loop;
end $$;
