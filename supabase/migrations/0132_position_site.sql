-- 0132_position_site.sql – Chức danh Việt – Anh và gắn chức danh với Site theo bảng FFM (yêu cầu 30/12/2026).
-- Nguồn tên: "Copy_of_Business_Title_Translated( 30.12).xlsx". Cột A–D là chuẩn mới (thêm vào droplist nếu chưa có), cột F–H chỉ bổ sung tên tiếng Anh.
-- Quy tắc Site: chức danh thuộc Site nào = có dòng nào ở Site đó trên bảng FFM năm mới nhất. Không có bảng quy tắc riêng.
--  - Thêm / đổi chức danh trên bảng FFM (từ 2027): droplist tự có chức danh đó.
--  - Thêm chức danh ở màn Drop-list (dd_add_position): chọn Site thì tạo luôn dòng FFM của Site đó, số 0.
--  - Đổi tên chức danh ở màn Drop-list: FFM, target, yêu cầu tuyển, đơn ứng tuyển, view đã lưu... đổi theo.
-- KHÔNG đổi chức danh của hồ sơ nào khi áp. Tên đã có thì giữ cách viết hoa đang dùng, tên đang "Ngừng sử dụng" thì vẫn ngừng.
-- Bỏ 2 dòng của file: "Nhân viên Kiểm soát Dữ liệu Kho vận" (0111 đã gộp vào "Số liệu"), "Phó phòng Quản lý Kho vận | 4A" (4A là Rank).
-- Hoàn tác: supabase/rollback/0132_position_site_rollback.sql.

alter table public.dropdown_options add column if not exists label_en text not null default '';

-- So tên chức danh: bỏ khác biệt hoa thường và khoảng trắng thừa.
create or replace function app.position_key(p text) returns text
language sql immutable set search_path = ''
as $$ select lower(btrim(regexp_replace(normalize(coalesce(p, ''), NFC), '\s+', ' ', 'g'))) $$;
revoke all on function app.position_key(text) from public, anon, authenticated;

do $$
declare n int; m int;
begin
  create temporary table t_title (value text, en text, add_new boolean, i int generated always as identity) on commit drop;
  insert into t_title (value, en, add_new) values
    ('Country COO cum CFO', 'Country COO cum CFO', true),
    ('Công nhân Kho', 'Warehouse Worker', true),
    ('Cộng tác viên Nhân sự', 'WFM Contractor', true),
    ('CV Kiểm Soát Số Liệu Kho Vận Cấp Cao', 'Senior Logistics Data Control Executive', true),
    ('CV Phân Tích Dữ Liệu Nhân Sự', 'Workforce Business Intelligence Analyst', true),
    ('Chuyên gia An Ninh Nội Bộ', 'Internal Security Executive', true),
    ('Chuyên viên An ninh', 'Security Executive', true),
    ('Chuyên viên Dữ liệu Kho', 'Warehouse Data Executive', true),
    ('Chuyên viên Đào tạo Cấp cao', 'Senior Training Executive', true),
    ('Chuyên viên Điều phối & Kiểm soát Số liệu', 'Data Coordination & Control Executive', true),
    ('Chuyên viên Điều phối Giao vận', 'Transport Executive / Transport Planner Executive', true),
    ('Chuyên viên Điều phối Kho vận', 'Warehouse Logistics Executive', true),
    ('Chuyên viên Đối tác Nhân sự', 'HR Business Partner', true),
    ('Chuyên viên Giám sát Camera', 'CCTV Monitoring Executive', true),
    ('Chuyên viên Hành chính', 'Administration Executive', true),
    ('Chuyên viên Hỗ trợ Vận hành', 'IT Support Executive', true),
    ('Chuyên Viên iOT', 'IoT Executive', true),
    ('Chuyên Viên Kế Toán', 'Accounting Executive', true),
    ('Chuyên viên Kiểm Soát Số Liệu Kho Vận', 'Logistics Data Control Executive', true),
    ('Chuyên viên Kiểm soát tồn kho', 'Inventory Control Executive', true),
    ('Chuyên viên Kiểm soát thanh quyết toán', 'Payment Control Executive', true),
    ('Chuyên viên Mua hàng', 'Procurement Executive', true),
    ('Chuyên viên Mua hàng Cấp cao', 'Senior Procurement Executive', true),
    ('Chuyên viên Phát triển sản phẩm', 'Product Development Executive', true),
    ('Chuyên viên Phát triển Sản phẩm về IOT', 'IoT Product Development Executive', true),
    ('Chuyên Viên Phân Tích Hiệu Suất Kho Vận', 'Warehouse Logistics Performance Analyst', true),
    ('Chuyên viên Phân tích Hiệu suất Vận tải', 'Transport Performance Analyst', true),
    ('Chuyên viên Quản lý Chất lượng Cấp cao', 'Senior Quality Management Executive', true),
    ('Chuyên Viên Quản Lý Kho', 'Warehouse Management Executive', true),
    ('Chuyên Viên Quản Lý Kho Cấp Cao', 'Senior Warehouse Management Executive', true),
    ('Chuyên viên Tiền lương và Phúc lợi', 'Compensation & Benefits Executive', true),
    ('Chuyên Viên Tối Ưu Vận Hành', 'Operational Excellence Analyst / Operational Excellence Specialist', true),
    ('Chuyên viên Tuyển dụng', 'Talent Acquisition Executive', true),
    ('Chuyên viên Triển khai giải pháp', 'Solution Implementation Executive', true),
    ('Chuyên viên Vận hành ứng dụng', 'Application Operations Executive', true),
    ('Giám đốc cấp cao Sản phẩm và Chiến lược', 'Senior Product & Strategy Director', true),
    ('Giám Đốc Kho vận', 'Warehouse & Logistics Director', true),
    ('Giám đốc Nhân sự', 'Human Resources Director', true),
    ('Giám đốc P. Kế Hoạch & Kho Vận Toàn Quốc', 'National Planning & Logistics Director', true),
    ('Giám đốc Vận tải', 'Transportation Director', true),
    ('Giám Sát An Toàn, Sức Khỏe Và Môi Trường', 'SHE Supervisor', true),
    ('Giám sát Đào tạo', 'Training Supervisor', true),
    ('Giám Sát Hoạch định Nguồn lực Thuê Ngoài', 'Workforce Management Supervisor', true),
    ('Giám sát Kế hoạch Kho vận', 'Planning Supervisor', true),
    ('Giám Sát Kiểm Soát Số Liệu Kho Vận', 'Logistics Data Control Supervisor', true),
    ('Giám Sát Kho', 'Warehouse Supervisor', true),
    ('Giám Sát Mua hàng', 'Category Procurement Supervisor', true),
    ('Giám sát Pháp chế', 'Legal Supervisor', true),
    ('Giám Sát Phát Triển Sản Phẩm', 'Product Operations Supervisor', true),
    ('Giám Sát Phân tích Dữ liệu Nhân sự', 'Workforce Business Intelligence Supervisor', true),
    ('Giám sát Phân tích Hiệu Suất Kho vận', 'Warehouse Logistics Performance Analysis Supervisor', true),
    ('Giám sát Phân tích Hiệu suất Vận tải', 'Transport Performance Analysis Supervisor', true),
    ('Giám Sát Phân Tích Sản Phẩm', 'Product Analysis Supervisor', true),
    ('Giám Sát Tài Chính', 'Finance Supervisor', true),
    ('Giám sát Tiền lương & Phúc lợi', 'Compensation & Benefits Supervisor', true),
    ('Giám sát Tối ưu Vận hành', 'Operational Excellence Supervisor', true),
    ('Giám sát Truyền thông Nội bộ', 'Internal Communications Supervisor', true),
    ('Nhân viên dữ liệu kho', 'Warehouse Data Staff', true),
    ('Nhân Viên Kiểm Soát Số Liệu Kho Vận', 'Logistics Data Control Staff', true),
    ('Nhân Viên kho', 'Warehouse Staff', true),
    ('Nhân Viên Lái Xe', 'Driver Staff', true),
    ('Nhân viên Lái xe nâng', 'Forklift Driver Staff / Reachtruck Driver Staff', true),
    ('Nhân viên Tuyển dụng', 'Talent Acquisition Staff', true),
    ('Nhân viên Trà nước & Tạp vụ', 'Pantry & General Services Staff', true),
    ('Nhân Viên Vận Hành Kho', 'Warehouse Operations Staff', true),
    ('Nhân Viên Vận Hành Kho MCH', 'MCH Warehouse Operations Staff', true),
    ('Phó Giám Đốc Công Nghệ Thông Tin', 'Deputy IT Director', true),
    ('Phó phòng An Ninh', 'Deputy Security Manager', true),
    ('Phó phòng Điều Phối Giao vận', 'Deputy Transport Manager', true),
    ('Phó phòng Kế Hoạch Kho Vận', 'Deputy Logistics Planning Manager', true),
    ('Phó phòng Kiểm Soát Số Liệu Kho Vận', 'Deputy Logistics Data Control Manager', true),
    ('Phó phòng Mua hàng', 'Deputy Procurement Manager', true),
    ('Phó phòng Phân tích Hiệu suất Kho vận', 'Deputy Manager Logistics Performance Analytics', true),
    ('Phó phòng Quản lý Kho vận', 'Deputy Warehouse Logistics Manager', true),
    ('Phó phòng Tiền Lương Phúc Lợi', 'Deputy Compensation & Benefits Manager', true),
    ('Phó phòng Tối Ưu Vận hành', 'Deputy Operational Excellence Manager', true),
    ('Phó Phòng Triển Khai Giải Pháp', 'Deputy Solution Implementation Manager', true),
    ('Phó TBP Tuyển dụng và Đối tác nhân sự', 'Deputy Talent Acquisition & HRBP Manager', true),
    ('Tổ phó Nhập - Xuất kho', 'Deputy Inbound - Outbound Team Leader', true),
    ('Thủ kho', 'Warehouse Keeper', true),
    ('Thực tập sinh Mua hàng', 'MPO Intern', true),
    ('Thực tập sinh Tuyển dụng', 'Talent Acquisition Intern', true),
    ('Thực tập sinh Vận hành', 'FMCG Intern', true),
    ('Trưởng bộ phận An ninh, An toàn', 'Security & Safety Manager', true),
    ('Trưởng ca Điều phối Kho vận', 'Warehouse Logistics Shift Leader', true),
    ('Trưởng kho', 'Warehouse Manager', true),
    ('Trưởng nhóm Điều phối Giao vận', 'Transport Team Leader', true),
    ('Trưởng nhóm Điều phối kho vận', 'Warehouse Logistics Team Leader', true),
    ('Trưởng nhóm Nhập - Xuất kho', 'Inbound - Outbound Team Leader', true),
    ('Trưởng nhóm Vận Hành Kho', 'Warehouse Operations Team Leader', true),
    ('Trưởng phòng Ambient Logistics', 'Ambient Logistics Manager', true),
    ('Trưởng phòng Kế hoạch Kho vận', 'DRP, Logistics & Transportation Planning Manager', true),
    ('Trưởng Phòng Mua hàng', 'Procurement Manager', true),
    ('Trưởng phòng Pháp chế', 'Legal Manager', true),
    ('Trưởng Phòng Phát Triển Sản Phẩm', 'Senior Product Manager', true),
    ('Trưởng phòng Phát triển Sản phẩm Cấp cao', 'Senior Product Development Manager', true),
    ('Trưởng phòng Quản lý Dự án', 'Project Manager', true),
    ('Trưởng Phòng Quản Lý Kho Vận', 'Warehouse Logistics Manager', true),
    ('Trưởng phòng Quản Lý Kho Vận Cấp Cao', 'Senior Warehouse Logistics Manager', true),
    ('Trưởng phòng Tài chính Quản trị', 'Management Accounting Manager', true),
    ('Trưởng phòng Tối ưu Vận hành', 'Operational Excellence Manager', true),
    ('Trưởng phòng Tuyển dụng', 'Talent Acquisition Manager', true),
    ('Workforce Management Manager - 3PLs', 'Workforce Management Manager - 3PLs', true),
    ('Giám sát kho vận', 'Inventory Supervisor', false),
    ('Phó Trưởng Bộ Phận Kho Vận', 'Deputy Warehouse & Logistics Manager', false),
    ('Chuyên viên Kiểm Soát Số Liệu Kho Vận Cấp Cao', 'Senior Logistics Data Control Executive', false),
    ('Trưởng Bộ Phận Quản Lý Kho Vận Cấp Cao', 'Senior Warehouse & Logistics Manager', false),
    ('Phó Trưởng BP Kiểm Soát Số Liệu Kho Vận', 'Deputy Logistics Data Control Manager', false),
    ('CV An Toàn, Sức Khỏe, Môi Trường', 'SHE Specialist', false),
    ('Trưởng Bộ Phận Trung Tâm Phân Phối', 'Distribution Center Manager', false),
    ('CV An Toàn, Sức Khỏe, Môi Trường Cấp Cao', 'Senior SHE Specialist', false),
    ('Phó Trưởng Bộ Phận Kho', 'Deputy Warehouse Manager', false),
    ('Nhân viên Quản lý Kho', 'Warehouse Management Staff', false),
    ('Trưởng phòng An toàn Sức khỏe và Môi trường', 'SHE Manager', false),
    ('Chuyên viên Tiền lương & Phúc lợi', 'HRIS & HRSS Executive', false),
    ('Phó phòng Tiền lương & Phúc lợi', 'Compensation & Benefits Manager', false),
    ('Chuyên Viên Đào tạo', 'Operations Training Executive', false),
    ('Chuyên viên Truyền thông Nội bộ', 'Employee Engagement Executive', false),
    ('Trưởng Phòng Đào tạo và Phát triển Tổ chức', 'LnD & EE Manager', false),
    ('Trưởng phòng Tài chính', 'Finance Manager', false),
    ('Chuyên viên Pháp chế', 'Legal Executive', false),
    ('Giám Sát An Toàn Sức Khỏe Và Môi Trường', 'HSE Supervisor', false),
    ('Business Intelligence & Performance Manager', 'Business Intelligence & Performance Manager', false),
    ('Giám sát Quản trị Cơ sở Dữ liệu', 'Data Platform Administrator', false);
  update public.dropdown_options o set label_en = t.en from t_title t
   where o.list_key = 'position' and app.position_key(o.value) = app.position_key(t.value) and o.label_en is distinct from t.en;
  get diagnostics m = row_count;
  insert into public.dropdown_options (list_key, value, active, sort_order, label_en)
  select 'position', t.value, true, (select coalesce(max(sort_order), 0) from public.dropdown_options where list_key = 'position') + row_number() over (order by t.i), t.en
    from t_title t
   where t.add_new and not exists (select 1 from public.dropdown_options o where o.list_key = 'position' and app.position_key(o.value) = app.position_key(t.value));
  get diagnostics n = row_count;
  if n > 0 then
    insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
    values (null, 'system', 'admin', 'DROPDOWN', null, '', jsonb_build_object('position', jsonb_build_object('old', '', 'new', 'Thêm ' || n || ' chức danh theo file Business Title 30/12/2026')));
  end if;
  raise notice '0132: them % chuc danh, cap nhat % ten tieng Anh', n, m;
end $$;

-- ============ FFM → droplist ============
create or replace function app.tg_ffm_position_to_dropdown() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.year < 2027 or btrim(new."position") = '' then return null; end if;
  if exists (select 1 from public.dropdown_options where list_key = 'position' and app.position_key(value) = app.position_key(new."position")) then return null; end if;
  insert into public.dropdown_options (list_key, value, active, sort_order)
  values ('position', btrim(new."position"), true, coalesce((select max(sort_order) from public.dropdown_options where list_key = 'position'), 0) + 1)
  on conflict do nothing;
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (null, 'system', 'admin', 'DROPDOWN', null, '', jsonb_build_object('position', jsonb_build_object('old', '', 'new', 'Thêm từ bảng FFM (' || new.site || '): "' || btrim(new."position") || '"')));
  return null;
end $$;
revoke all on function app.tg_ffm_position_to_dropdown() from public, anon, authenticated;

drop trigger if exists ffm_position_to_dropdown_ins on public.ffm_positions;
create trigger ffm_position_to_dropdown_ins after insert on public.ffm_positions
  for each row execute function app.tg_ffm_position_to_dropdown();
drop trigger if exists ffm_position_to_dropdown_upd on public.ffm_positions;
create trigger ffm_position_to_dropdown_upd after update of "position" on public.ffm_positions
  for each row when (old."position" is distinct from new."position") execute function app.tg_ffm_position_to_dropdown();

-- ============ droplist → FFM: thêm chức danh kèm Site ============
-- p_dept trống: lấy Unit nhiều dòng nhất của từng Site. Chức danh đã có thì chỉ gắn thêm Site và cập nhật tên tiếng Anh.
create or replace function public.dd_add_position(p_value text, p_label_en text default '', p_sites text[] default '{}',
                                                 p_rank text default '', p_dept text default '', p_sub_dept text default '')
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me public.profiles := app.require_admin();
  v text := app.position_new(btrim(regexp_replace(normalize(coalesce(p_value, ''), NFC), '\s+', ' ', 'g')));
  en text := btrim(coalesce(p_label_en, ''));
  cur public.dropdown_options;
  y int;
  s text;
  w record;
  added text[] := '{}';
  created boolean := false;
begin
  if v = '' or length(v) > 200 or length(en) > 200 then
    raise exception 'INVALID_INPUT' using errcode = 'PT400', detail = 'Nhập tên chức danh (tối đa 200 ký tự).';
  end if;
  select * into cur from public.dropdown_options where list_key = 'position' and app.position_key(value) = app.position_key(v)
   order by active desc, sort_order limit 1;
  if cur.value is null and cardinality(coalesce(p_sites, '{}')) = 0 then
    raise exception 'INVALID_INPUT' using errcode = 'PT400', detail = 'Chọn ít nhất một Site cho chức danh mới.';
  end if;

  if cur.value is null then
    insert into public.dropdown_options (list_key, value, active, sort_order, label_en)
    values ('position', v, true, coalesce((select max(sort_order) from public.dropdown_options where list_key = 'position'), 0) + 1, en);
    created := true;
    perform app.audit(me, 'DROPDOWN', 'position', '', 'Thêm tùy chọn: "' || v || '"');
  else
    v := cur.value;
    if not cur.active or (en <> '' and en <> cur.label_en) then
      update public.dropdown_options set active = true, label_en = case when en <> '' then en else label_en end where list_key = 'position' and value = v;
      perform app.audit(me, 'DROPDOWN', 'position', v, case when cur.active then '' else 'Kích hoạt lại. ' end || 'Tên tiếng Anh: "' || coalesce(nullif(en, ''), cur.label_en) || '"');
    end if;
  end if;

  select max(year) into y from public.ffm_positions;
  foreach s in array coalesce(p_sites, '{}') loop
    if y is null or y < 2027 then
      raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'Chưa có bảng FFM từ năm 2027 nên chưa gắn được Site.';
    end if;
    select f.region, f.location, f.dept into w from public.ffm_positions f
     where f.year = y and f.site = s
     group by f.region, f.location, f.dept order by count(*) desc, f.dept limit 1;
    if not found then
      raise exception 'NOT_FOUND' using errcode = 'PT404', detail = 'Site "' || s || '" chưa có trên bảng FFM ' || y || '.';
    end if;
    continue when exists (select 1 from public.ffm_positions f where f.year = y and f.site = s and app.position_key(f."position") = app.position_key(v));
    perform public.ffm_position_add(y, jsonb_build_object('region', w.region, 'location', w.location, 'site', s, 'position', v,
      'dept', coalesce(nullif(btrim(p_dept), ''), w.dept), 'sub_dept', btrim(coalesce(p_sub_dept, '')), 'rank', btrim(coalesce(p_rank, ''))));
    added := added || s;
  end loop;
  return jsonb_build_object('value', v, 'created', created, 'sites_added', to_jsonb(added));
end $$;
revoke all on function public.dd_add_position(text, text, text[], text, text, text) from public, anon;
grant execute on function public.dd_add_position(text, text, text[], text, text, text) to authenticated, service_role;

-- ============ đổi tên chức danh: các bảng khác đổi theo ============
create or replace function app.json_swap_text(p jsonb, p_old text, p_new text) returns jsonb
language plpgsql immutable set search_path = ''
as $$
begin
  if p is null then return null; end if;
  case jsonb_typeof(p)
    when 'string' then return case when p #>> '{}' = p_old then to_jsonb(p_new) else p end;
    when 'array' then return (select coalesce(jsonb_agg(app.json_swap_text(x, p_old, p_new) order by i), '[]') from jsonb_array_elements(p) with ordinality t(x, i));
    when 'object' then return (select coalesce(jsonb_object_agg(case when k = p_old then p_new else k end, app.json_swap_text(v, p_old, p_new)), '{}') from jsonb_each(p) t(k, v));
    else return p;
  end case;
end $$;

-- Hồ sơ và droplist do dd_update_option đổi. Danh sách Vị trí – Ranking của mã ghế quản lý riêng, không đổi ở đây.
create or replace function app.position_rename(p_old text, p_new text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare t text; n int; r jsonb := '{}';
begin
  -- FFM: khớp cả khi khác hoa thường; ca thuyên chuyển đổi theo nhờ trigger 0078
  update public.ffm_positions set "position" = p_new where app.position_key("position") = app.position_key(p_old) and "position" <> p_new;
  get diagnostics n = row_count; r := r || jsonb_build_object('ffm_positions', n);
  foreach t in array array['applications', 'targets', 'hiring_operation', 'hiring_requests', 'interview_matrix', 'ta_split_manual', 'dc_staff', 'dc_requests'] loop
    execute format('update public.%I set "position" = $1 where "position" = $2', t) using p_new, p_old;
    get diagnostics n = row_count; r := r || jsonb_build_object(t, n);
  end loop;
  update public.saved_views set config = app.json_swap_text(config, p_old, p_new) where app.json_swap_text(config, p_old, p_new) <> config;
  update public.user_preferences set filters = app.json_swap_text(filters, p_old, p_new) where app.json_swap_text(filters, p_old, p_new) <> filters;
  update public.ta_split_settings set data = app.json_swap_text(data, p_old, p_new) where app.json_swap_text(data, p_old, p_new) <> data;
  return r;
exception when unique_violation then
  raise exception 'DUPLICATE' using errcode = 'PT409', detail = 'Chức danh "' || p_new || '" đã có dòng riêng ở FFM, target hoặc yêu cầu tuyển. Cần gộp số trước khi đổi tên.';
end $$;
revoke all on function app.json_swap_text(jsonb, text, text), app.position_rename(text, text) from public, anon, authenticated;

-- = 0020, thêm một dòng gọi app.position_rename khi đổi tên chức danh.
create or replace function public.dd_update_option(p_list text, p_old text, p_new text default null, p_active boolean default null,
                                                   p_columns text[] default '{}')
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me public.profiles := app.require_admin();
  l text := btrim(coalesce(p_list, ''));
  o text := btrim(normalize(coalesce(p_old, ''), NFC));
  n text := btrim(normalize(coalesce(p_new, p_old, ''), NFC));
  col text;
  cnt int;
  touched int := 0;
begin
  if l = '' or o = '' or n = '' then
    raise exception 'INVALID_INPUT' using errcode = 'PT400', detail = 'Thiếu thông tin tùy chọn cần cập nhật.';
  end if;
  if o <> n then
    if l = 'pic' then
      if exists (select 1 from public.pics where code = n) then
        raise exception 'DUPLICATE' using errcode = 'PT409', detail = 'Giá trị "' || n || '" đã có trong danh mục.';
      end if;
      update public.pics set code = n, name = case when name = o or name = '' then n else name end where code = o;  -- FK cascade
    else
      if exists (select 1 from public.dropdown_options where list_key = l and value = n) then
        raise exception 'DUPLICATE' using errcode = 'PT409', detail = 'Giá trị "' || n || '" đã có trong danh mục.';
      end if;
      update public.dropdown_options set value = n where list_key = l and value = o;
      foreach col in array coalesce(p_columns, '{}') loop
        if not (col = any (public.rr_writable_columns())) then
          raise exception 'INVALID_FIELD' using errcode = 'PT422', detail = col;
        end if;
        execute format('update public.recruitment_records set %1$I = $1, row_version = row_version + 1, updated_at = now() where %1$I = $2', col)
          using n, o;
        get diagnostics cnt = row_count;
        touched := touched + cnt;
      end loop;
      if l = 'sub_source' then
        update public.sub_source_map set sub_source = n where sub_source = o;
      elsif l = 'region' then
        update public.hierarchy set parent_value = n where parent_type = 'region' and parent_value = o;
      elsif l = 'location' then
        update public.hierarchy set child_value = n where parent_type = 'region' and child_value = o;
        update public.hierarchy set parent_value = n where parent_type = 'location' and parent_value = o;
      elsif l = 'site' then
        update public.hierarchy set child_value = n where parent_type = 'location' and child_value = o;
      end if;
    end if;
    if l = 'position' then perform app.position_rename(o, n); end if;
    perform app.audit(me, 'DROPDOWN', l, o, 'Đổi tên thành "' || n || '"');
  end if;
  if p_active is not null then
    if l = 'pic' then update public.pics set active = p_active where code = n;
    else update public.dropdown_options set active = p_active where list_key = l and value = n;
    end if;
    perform app.audit(me, 'DROPDOWN', l, n, case when p_active then 'Kích hoạt lại' else 'Ngừng sử dụng (Deactivated)' end);
  end if;
  return jsonb_build_object('records_updated', touched);
end $$;
