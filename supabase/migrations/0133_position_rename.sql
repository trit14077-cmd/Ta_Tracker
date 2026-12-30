-- 0133_position_rename.sql – Đổi chức danh cũ sang tên chuẩn trong file Business Title 30/12/2026 (user duyệt bảng ghép v2 ngày 30/12/2026).
-- Cần 0132 trước. Tên mới phải có sẵn và đang dùng trong Drop-list, thiếu thì dừng, không đổi gì.
-- "Chuyên viên Điều phối Kho vận/Giao vận/Claim" và "Nhân viên Điều phối Kho vận" tách làm hai theo bảng FFM:
--   người có Mã NV đang là Điều phối Giao vận (bảng tạm t_giao_van do script cài nạp, không lưu mã trong repo) và Coolchain ngoài Hà Nam → Giao vận; còn lại → Kho vận.
-- Số trên FFM giữ nguyên: trùng tên với dòng có sẵn cùng Site thì để hai dòng (đổi line), không cộng số.
-- Không đổi: 7 chức danh chưa có tên trong file; danh sách Vị trí – Ranking của mã ghế; nhật ký;
--   4 tên chi tiết (Kho Pick/Pack, Kho Fix, Lái xe nâng Forklift/Reachtruck) trong hiring_operation vì mỗi tên có mô tả riêng.
-- Tên cũ của từng dòng nằm ở app.position_change_0133. Hoàn tác: supabase/rollback/0133_position_rename_rollback.sql. Chạy lại không đổi gì thêm.

create table if not exists app.position_change_0133 (
  tbl text not null, row_id text not null, col text not null, old text not null, new text not null, extra jsonb not null default '{}', at timestamptz not null default now(),
  primary key (tbl, row_id, col)
);
revoke all on app.position_change_0133 from public, anon, authenticated;

create temporary table t_ghep (k text primary key, new text not null, kind text not null, sub text not null default '');
insert into t_ghep (k, new, kind, sub)
select app.position_key(o), n, kd, s from (values
  ('TA Intern', 'Thực tập sinh Tuyển dụng', 'moi', ''),
  ('HRBP Specialist', 'Chuyên viên Đối tác Nhân sự', 'moi', ''),
  ('Opex Analyst', 'Chuyên Viên Tối Ưu Vận Hành', 'moi', ''),
  ('Opex Specialist', 'Chuyên Viên Tối Ưu Vận Hành', 'moi', ''),
  ('Opex Assistant Manager', 'Phó phòng Tối Ưu Vận hành', 'moi', ''),
  ('HSE Manager', 'Trưởng phòng An toàn Sức khỏe và Môi trường', 'moi', ''),
  ('SHE', 'Giám Sát An Toàn, Sức Khỏe Và Môi Trường', 'moi', ''),
  ('L&D & EE Manager', 'Trưởng Phòng Đào tạo và Phát triển Tổ chức', 'moi', ''),
  ('L&D Manager', 'Trưởng Phòng Đào tạo và Phát triển Tổ chức', 'moi', ''),
  ('C&B Manager', 'Phó phòng Tiền lương & Phúc lợi', 'moi', ''),
  ('C&B Supervisor', 'Giám sát Tiền lương & Phúc lợi', 'moi', ''),
  ('C&B Executive', 'Chuyên viên Tiền lương và Phúc lợi', 'moi', ''),
  ('Admin Executive', 'Chuyên viên Hành chính', 'moi', ''),
  ('Operation Training Specialist', 'Chuyên Viên Đào tạo', 'moi', ''),
  ('Employee Engagement Specialist', 'Chuyên viên Truyền thông Nội bộ', 'moi', ''),
  ('PMO Manager', 'Trưởng phòng Quản lý Dự án', 'moi', ''),
  ('Transport Director', 'Giám đốc Vận tải', 'moi', ''),
  ('Transport Planner', 'Chuyên viên Điều phối Giao vận', 'moi', ''),
  ('DRP-Logistics and Transportation Planning Manager', 'Trưởng phòng Kế hoạch Kho vận', 'moi', ''),
  ('MFCG Intern', 'Thực tập sinh Vận hành', 'moi', ''),
  ('Product Operation Lead', 'Giám Sát Phát Triển Sản Phẩm', 'moi', ''),
  ('Category Procurement', 'Giám Sát Mua hàng', 'moi', ''),
  ('Transportation Category Procurement', 'Chuyên viên Mua hàng Cấp cao', 'moi', ''),
  ('Nhân viên Kho Pick/Pack', 'Nhân viên Kho', 'role', 'Pick Pack'),
  ('Nhân viên Kho Fix', 'Nhân viên Kho', 'role', ''),
  ('Nhân viên lái xe nâng Reachtruck', 'Nhân viên Lái xe nâng', 'role', 'Reachtruck'),
  ('Nhân viên lái xe nâng Readtruck', 'Nhân viên Lái xe nâng', 'role', 'Reachtruck'),
  ('Nhân viên Lái xe nâng Forklift', 'Nhân viên Lái xe nâng', 'role', 'Forklift'),
  ('Chuyên viên Điều phối Kho vận/Giao vận/Claim', 'Chuyên viên Điều phối Kho vận', 'tach', ''),
  ('Nhân viên Điều phối Kho vận', 'Chuyên viên Điều phối Kho vận', 'tach', ''),
  ('Chuyên viên QL Kho', 'Chuyên viên Quản lý Kho', 'ffm', ''),
  ('Chuyên viên Điều phối & Kiểm soát Dữ liệ', 'Chuyên viên Điều phối & Kiểm soát Số liệu', 'ffm', ''),
  ('Giám Sát Phân tích Số liệu Nhân sự', 'Giám Sát Phân tích Dữ liệu Nhân sự', 'ffm', ''),
  ('CV Phân Tích Số Liệu Nhân Sự', 'CV Phân Tích Dữ Liệu Nhân Sự', 'ffm', ''),
  ('Trưởng phòng Quản lý Lực lượng Lao động - 3PLs', 'Workforce Management Manager - 3PLs', 'ffm', ''),
  ('Chuyên viên Quản lý Chất lượng', 'Chuyên viên Quản lý Chất lượng Cấp cao', 'ffm', ''),
  ('Tổng giám đốc vận hành kiêm giám đốc tài chính', 'Country COO cum CFO', 'ffm', ''),
  ('Trưởng phòng', 'Trưởng phòng Ambient Logistics', 'ffm_hung_yen', '')
) v(o, n, kd, s);
insert into t_ghep (k, new, kind) values ('*giao van*', 'Chuyên viên Điều phối Giao vận', 'dich');
do $$ begin
  if to_regclass('pg_temp.t_giao_van') is null then create temporary table t_giao_van (emp_id text primary key); end if;
end $$;

-- lấy đúng cách viết hoa đang dùng trong Drop-list
do $$
declare thieu text;
begin
  select string_agg(distinct g.new, '; ') into thieu from t_ghep g
   where not exists (select 1 from public.dropdown_options o where o.list_key = 'position' and o.active and app.position_key(o.value) = app.position_key(g.new));
  if thieu is not null then raise exception '0133: titles missing or inactive in dropdown_options, run 0132 first: %', thieu; end if;
  update t_ghep g set new = (select o.value from public.dropdown_options o where o.list_key = 'position' and o.active and app.position_key(o.value) = app.position_key(g.new) order by o.sort_order limit 1);
end $$;

-- Tên mới của một chức danh; tên không nằm trong bảng ghép thì trả lại nguyên văn. p_ffm: đang đổi bảng FFM.
create function pg_temp.ten_moi(p text, p_site text, p_emp text, p_ffm boolean) returns text language sql stable as $$
  select coalesce((select case
      when g.kind = 'tach' and (p_emp in (select emp_id from pg_temp.t_giao_van)
        or (app.position_key(p_site) ~ '^cool ?chain' and app.position_key(p_site) !~ 'hà nam')) then (select new from pg_temp.t_ghep where kind = 'dich')
      else g.new end
    from pg_temp.t_ghep g
   where g.k = app.position_key(p) and g.kind <> 'dich'
     and (g.kind not like 'ffm%' or p_ffm) and (g.kind <> 'ffm_hung_yen' or app.position_key(p_site) = 'retail hưng yên')), p)
$$;
-- Bộ lọc, view đã lưu: đổi mọi khóa và chuỗi; danh sách có hai tên cũ về cùng một tên thì giữ một.
create function pg_temp.json_moi(p jsonb) returns jsonb language plpgsql stable as $$
begin
  case jsonb_typeof(p)
    when 'string' then return to_jsonb(pg_temp.ten_moi(p #>> '{}', '', '', false));
    when 'array' then return (select coalesce(jsonb_agg(v order by i), '[]') from (
      select v, i, jsonb_typeof(v) = 'string' and v <> x and exists (select 1 from jsonb_array_elements(p) with ordinality b(y, n) where n <> i and pg_temp.json_moi(y) = v and (y = v or n < i)) bo
        from (select x, i, pg_temp.json_moi(x) v from jsonb_array_elements(p) with ordinality a(x, i)) c) d where not bo);
    when 'object' then return (select coalesce(jsonb_object_agg(pg_temp.ten_moi(k, '', '', false), pg_temp.json_moi(v)), '{}') from jsonb_each(p) t(k, v));
    else return p;
  end case;
end $$;

do $$
declare t text[]; n int; r jsonb := '{}'; f record; v text; ln int; x bigint; hai int := 0;
begin
  -- hồ sơ: tăng row_version để form đang mở với tên cũ không ghi đè; không đụng updated_at
  insert into app.position_change_0133 (tbl, row_id, col, old, new, extra)
  select 'recruitment_records', id::text, 'position', position, m, jsonb_build_object('sub_position', sub_position)
    from (select id, position, sub_position, pg_temp.ten_moi(position, site, emp_id, false) m from public.recruitment_records) a where m <> position
  on conflict (tbl, row_id, col) do update set old = excluded.old, new = excluded.new, extra = excluded.extra, at = now();
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  select null, 'system', 'admin', 'DROPDOWN', null, '', jsonb_build_object('position', jsonb_build_object('old', a.position, 'new', a.m || ' (chuẩn tên 30/12/2026; ' || count(*) || ' hồ sơ)'))
    from (select position, pg_temp.ten_moi(position, site, emp_id, false) m from public.recruitment_records) a where a.m <> a.position group by a.position, a.m;
  update public.recruitment_records rr set position = pg_temp.ten_moi(rr.position, rr.site, rr.emp_id, false), row_version = rr.row_version + 1,
         sub_position = case when rr.sub_position = '' then coalesce((select g.sub from t_ghep g where g.k = app.position_key(rr.position)), '') else rr.sub_position end
   where pg_temp.ten_moi(rr.position, rr.site, rr.emp_id, false) <> rr.position;
  get diagnostics n = row_count; r := r || jsonb_build_object('recruitment_records', n);

  -- FFM: chỉ đổi tên, số giữ nguyên; ca thuyên chuyển đổi theo nhờ trigger 0078
  n := 0;
  for f in select * from public.ffm_positions p where pg_temp.ten_moi(p."position", p.site, '', true) <> p."position" order by p.id loop
    v := pg_temp.ten_moi(f."position", f.site, '', true);
    ln := f.line;
    if exists (select 1 from public.ffm_positions p where p.year = f.year and p.dept = f.dept and p.region = f.region and p.site = f.site and p."position" = v and p.line = ln) then
      select max(p.line) + 1 into ln from public.ffm_positions p where p.year = f.year and p.dept = f.dept and p.region = f.region and p.site = f.site and p."position" = v;
      hai := hai + 1;
      raise notice '0133: FFM % / %: "%" thành dòng thứ hai của "%"', f.year, f.site, f."position", v;
    end if;
    insert into app.position_change_0133 (tbl, row_id, col, old, new, extra) values ('ffm_positions', f.id::text, 'position', f."position", v, jsonb_build_object('line', f.line))
    on conflict (tbl, row_id, col) do update set old = excluded.old, new = excluded.new, extra = excluded.extra, at = now();
    update public.ffm_positions set "position" = v, line = ln where id = f.id;
    n := n + 1;
  end loop;
  r := r || jsonb_build_object('ffm_positions', n, 'ffm_hai_dong_cung_ten', hai);

  -- bảng có khóa duy nhất theo chức danh: hai tên cũ về một tên thì cộng số
  n := 0;
  for f in select * from public.targets q where pg_temp.ten_moi(q."position", '', '', false) <> q."position" order by q.id loop
    v := pg_temp.ten_moi(f."position", '', '', false);
    select q.id into x from public.targets q where q.period_type = f.period_type and q.period_key = f.period_key and q.pic is not distinct from f.pic
      and q.dept is not distinct from f.dept and q."position" = v;
    if found then
      update public.targets set value = value + f.value where id = x;
      delete from public.targets where id = f.id;
    else update public.targets set "position" = v where id = f.id; end if;
    insert into app.position_change_0133 (tbl, row_id, col, old, new, extra) values ('targets', f.id::text, 'position', f."position", v, jsonb_build_object('gop_vao', case when x is not null then x end, 'dong', to_jsonb(f)))
    on conflict (tbl, row_id, col) do nothing;
    x := null; n := n + 1;
  end loop;
  r := r || jsonb_build_object('targets', n);
  n := 0;
  for f in select * from public.ta_split_manual q where pg_temp.ten_moi(q."position", q.site, '', false) <> q."position" order by q.id loop
    v := pg_temp.ten_moi(f."position", f.site, '', false);
    select q.id into x from public.ta_split_manual q where q.year = f.year and q.week = f.week and q.site = f.site and q.pic = f.pic and q."position" = v;
    if found then
      update public.ta_split_manual set value = value + f.value where id = x;
      delete from public.ta_split_manual where id = f.id;
    else update public.ta_split_manual set "position" = v where id = f.id; end if;
    insert into app.position_change_0133 (tbl, row_id, col, old, new, extra) values ('ta_split_manual', f.id::text, 'position', f."position", v, jsonb_build_object('gop_vao', case when x is not null then x end, 'dong', to_jsonb(f)))
    on conflict (tbl, row_id, col) do nothing;
    x := null; n := n + 1;
  end loop;
  r := r || jsonb_build_object('ta_split_manual', n);

  -- bảng, cột chức danh, biểu thức lấy Site, điều kiện thêm
  foreach t slice 1 in array array[
    ['applications', 'position', '''''', 'true'], ['hiring_requests', 'position', 'q.site', 'true'], ['interview_matrix', 'position', '''''', 'true'],
    ['dc_staff', 'position', '''''', 'true'], ['dc_requests', 'position', '''''', 'true'],
    ['hiring_operation', 'position', 'q.site', 'not exists (select 1 from pg_temp.t_ghep g where g.kind = ''role'' and g.k = app.position_key(q."position"))'],
    ['ffm_transfers', 'from_position', 'q.from_site', 'true'], ['ffm_transfers', 'to_position', 'q.to_site', 'true']] loop
    execute format('insert into app.position_change_0133 (tbl, row_id, col, old, new)
      select %1$L, q.id::text, %2$L, q.%2$I, pg_temp.ten_moi(q.%2$I, %3$s, '''', false) from public.%1$I q where pg_temp.ten_moi(q.%2$I, %3$s, '''', false) <> q.%2$I and %4$s
      on conflict (tbl, row_id, col) do update set old = excluded.old, new = excluded.new, at = now()', t[1], t[2], t[3], t[4]);
    execute format('update public.%1$I q set %2$I = pg_temp.ten_moi(q.%2$I, %3$s, '''', false) where pg_temp.ten_moi(q.%2$I, %3$s, '''', false) <> q.%2$I and %4$s', t[1], t[2], t[3], t[4]);
    get diagnostics n = row_count; r := r || jsonb_build_object(t[1] || '.' || t[2], n);
  end loop;

  foreach t slice 1 in array array[['saved_views', 'config'], ['user_preferences', 'filters'], ['ta_split_settings', 'data']] loop
    execute format('update public.%1$I set %2$I = pg_temp.json_moi(%2$I) where %2$I is not null and pg_temp.json_moi(%2$I) <> %2$I', t[1], t[2]);
    get diagnostics n = row_count; r := r || jsonb_build_object(t[1], n);
  end loop;

  -- mốc so sánh của đồng bộ Sheet, như 0111
  update public.sheet_sync_state set vals = vals || jsonb_build_object('position', pg_temp.ten_moi(vals ->> 'position', coalesce(vals ->> 'site', ''), coalesce(vals ->> 'emp_id', ''), false))
   where pg_temp.ten_moi(vals ->> 'position', coalesce(vals ->> 'site', ''), coalesce(vals ->> 'emp_id', ''), false) <> vals ->> 'position';
  get diagnostics n = row_count; r := r || jsonb_build_object('sheet_sync_state', n);

  -- Drop-list: bỏ tên cũ. Tên lệch của FFM chỉ bỏ khi không còn hồ sơ nào dùng.
  delete from public.dropdown_options o using t_ghep g
   where o.list_key = 'position' and g.kind in ('moi', 'role', 'tach', 'ffm') and g.k = app.position_key(o.value) and app.position_key(g.new) <> g.k
     and not exists (select 1 from public.recruitment_records q where app.position_key(q.position) = g.k);
  get diagnostics n = row_count; r := r || jsonb_build_object('dropdown_options', n);
  raise notice '0133: %', r;
end $$;

drop function pg_temp.json_moi(jsonb);
drop function pg_temp.ten_moi(text, text, text, boolean);
drop table t_ghep;
drop table t_giao_van;
