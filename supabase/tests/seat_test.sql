-- Quy trình 1 – mã ghế (0038 + 0039 + 0041): RLS theo TA, luồng trạng thái, cấp mã liên tiếp, bộ đếm, nhật ký, tổng hợp.
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/seat_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  c int := 0;
  a  uuid := '00000000-0000-4000-8000-0000000038a0';
  t1 uuid := '00000000-0000-4000-8000-0000000038b1';
  t2 uuid := '00000000-0000-4000-8000-0000000038b2';
  s1 bigint; s2 bigint; s3 bigint;
  n int;
  v_last bigint;
  codes text[];
begin
  insert into auth.users (id) values (a), (t1), (t2);
  insert into public.pics (code, name) values ('SEAT-P1', 'SEAT-P1'), ('SEAT-P2', 'SEAT-P2') on conflict do nothing;
  insert into public.profiles (id, username, role, pic_code, active) values
    (a, 'seat_admin', 'admin', null, true), (t1, 'seat_t1', 'pic', 'SEAT-P1', true), (t2, 'seat_t2', 'pic', 'SEAT-P2', true);
  update public.seat_code_counter set last_issued = 25597257 where id = 1;
  delete from public.audit_logs where action like 'SEAT_%';
  -- 0043: vị trí dùng trong fixture (danh mục thật không có các tên rút gọn này)
  insert into public.seat_positions (vi_tri, ranking) values ('NV', '6A'), ('Nhân viên kho', '6A'), ('Trưởng ca', '5B'), ('Lái xe nâng', '6B');

  -- ---------- TA1 tạo 2 dòng, TA2 tạo 1 dòng ----------
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', t1::text, true);
  insert into public.seat_requests (ban, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
  values ('Chuỗi Cung Ứng', 'Miền Nam', 'Rank 6', '6A', 'Nhân viên kho', 2, 'QL A') returning id into s1;
  insert into public.seat_requests (ban, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
  values ('Chuỗi Cung Ứng', 'Miền Bắc', 'Rank 5', '5B', 'Trưởng ca', 1, 'QL B') returning id into s2;
  assert (select owner_id from public.seat_requests where id = s1) = t1, 'owner = auth.uid()'; c := c + 1;
  begin
    insert into public.seat_requests (ban, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep, status)
    values ('Chuỗi Cung Ứng', 'Miền Nam', 'Rank 6', '6A', 'NV', 1, 'QL', 'gui');
    assert false, 'TA không được tạo thẳng trạng thái gui';
  exception when others then assert sqlstate = '42501', 'insert gui: ' || sqlstate; c := c + 1;
  end;
  begin
    insert into public.seat_requests (ban, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
    values ('Chuỗi Cung Ứng', 'Miền Tây', 'Rank 6', '6A', 'NV', 1, 'QL');
    assert false, 'vùng ngoài danh sách phải bị chặn';
  exception when others then assert sqlstate = '23514', 'vùng sai: ' || sqlstate; c := c + 1;
  end;

  perform set_config('request.jwt.claim.sub', t2::text, true);
  insert into public.seat_requests (ban, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
  values ('Chuỗi Cung Ứng', 'Miền Trung', 'Rank 6', '6B', 'Lái xe nâng', 1, 'QL C') returning id into s3;
  select count(*) into n from public.seat_requests where id in (s1, s2, s3);
  assert n = 1, 'TA2 chỉ thấy dòng của mình, thấy ' || n; c := c + 1;
  update public.seat_requests set note = 'sửa trộm' where id = s1;
  get diagnostics n = row_count;
  assert n = 0, 'TA2 không sửa được dòng TA1'; c := c + 1;
  delete from public.seat_requests where id = s1;
  get diagnostics n = row_count;
  assert n = 0, 'TA2 không xóa được dòng TA1'; c := c + 1;

  -- ---------- TA1 gửi HRBP ----------
  perform set_config('request.jwt.claim.sub', t1::text, true);
  update public.seat_requests set status = 'gui' where id in (s1, s2);
  assert (select ngay_gui from public.seat_requests where id = s1) = (now() at time zone 'Asia/Ho_Chi_Minh')::date, 'ngày gửi = hôm nay (VN)'; c := c + 1;
  update public.seat_requests set note = 'sửa sau gửi' where id = s1;
  get diagnostics n = row_count;
  assert n = 0, 'TA không sửa được dòng đã gửi'; c := c + 1;
  begin
    update public.seat_requests set status = 'nhap' where id = s1;
    get diagnostics n = row_count;
    assert n = 0, 'TA không tự kéo dòng đã gửi về nháp';
    c := c + 1;
  exception when others then assert sqlstate = '42501', 'kéo về: ' || sqlstate; c := c + 1;
  end;
  begin
    perform public.seat_issue_codes(array[s1]);
    assert false, 'TA không được cấp mã';
  exception when others then assert sqlstate = '42501', 'TA cấp mã: ' || sqlstate; c := c + 1;
  end;

  -- ---------- Admin: thấy tất cả, trả về, xác nhận, cấp mã ----------
  perform set_config('request.jwt.claim.sub', a::text, true);
  select count(*) into n from public.seat_requests where id in (s1, s2, s3);
  assert n = 3, 'admin thấy tất cả, thấy ' || n; c := c + 1;
  update public.seat_requests set status = 'nhap' where id = s2;
  assert (select status = 'nhap' and ngay_gui is null from public.seat_requests where id = s2), 'trả về TA xóa ngày gửi'; c := c + 1;
  begin
    update public.seat_requests set status = 'da_cap_ma', ma_ghe = array['12345678'] where id = s1;
    assert false, 'không được ghi mã ngoài RPC';
  exception when others then assert sqlstate in ('42501', 'P0001'), 'ghi mã tay: ' || sqlstate; c := c + 1;
  end;
  update public.seat_requests set status = 'xac_nhan' where id = s1;
  -- dòng s2 đang nháp: RPC bỏ qua, không cấp
  select array_agg(x) into codes from (select unnest(ma_ghe) x from public.seat_issue_codes(array[s1, s2])) q;
  assert codes = array['25597258', '25597259'], 'cấp 2 mã liên tiếp: ' || coalesce(codes::text, 'null'); c := c + 1;
  assert (select status from public.seat_requests where id = s2) = 'nhap', 'dòng chưa xác nhận không được cấp'; c := c + 1;
  assert public.seat_counter_get() = 25597259, 'bộ đếm = mã cuối'; c := c + 1;
  begin
    update public.seat_requests set note = 'sửa sau cấp' where id = s1;
    get diagnostics n = row_count;
    assert n = 0, 'dòng đã cấp mã bị khóa';
    c := c + 1;
  exception when others then assert sqlstate in ('42501', 'P0001'), 'sửa sau cấp: ' || sqlstate; c := c + 1;
  end;
  begin
    perform public.seat_counter_set(25597000);
    assert false, 'bộ đếm không được lùi';
  exception when others then assert sqlerrm like '%SEAT_COUNTER_NO_ROLLBACK%', 'lùi bộ đếm: ' || sqlerrm; c := c + 1;
  end;
  v_last := public.seat_counter_set(25597300);
  assert v_last = 25597300, 'đặt bộ đếm tiến'; c := c + 1;

  -- ---------- Nhật ký (0039) ----------
  execute 'reset role';
  assert (select count(*) from public.audit_logs where action = 'SEAT_CREATE') = 3, 'log tạo'; c := c + 1;
  assert (select count(*) from public.audit_logs where action = 'SEAT_SUBMIT') = 2, 'log gửi'; c := c + 1;
  assert exists (select 1 from public.audit_logs where action = 'SEAT_RETURN' and actor_username = 'seat_admin'
                 and (changes ->> 'seat_id')::bigint = s2), 'log trả về'; c := c + 1;
  assert exists (select 1 from public.audit_logs where action = 'SEAT_CONFIRM' and (changes ->> 'seat_id')::bigint = s1), 'log xác nhận'; c := c + 1;
  assert exists (select 1 from public.audit_logs where action = 'SEAT_ISSUE' and (changes ->> 'seat_id')::bigint = s1
                 and changes -> 'ma_ghe' -> 'new' = '["25597258","25597259"]'::jsonb), 'log cấp mã có mã'; c := c + 1;
  assert (select count(*) from public.audit_logs where action = 'SEAT_COUNTER') = 1, 'chỉ log lần đặt bộ đếm tay'; c := c + 1;
  assert not exists (select 1 from public.audit_logs where action = 'SEAT_UPDATE'), 'không có log sửa rỗng'; c := c + 1;

  -- ---------- Tổng hợp ----------
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', a::text, true);
  select coalesce(sum(so_ghe), 0) into n from public.seat_summary();
  assert n = 4, 'admin: tổng 4 ghế, được ' || n; c := c + 1;
  select coalesce(sum(so_ghe), 0) into n from public.seat_summary() where status = 'da_cap_ma';
  assert n = 2, 'admin: 2 ghế đã cấp'; c := c + 1;
  perform set_config('request.jwt.claim.sub', t2::text, true);
  select coalesce(sum(so_ghe), 0) into n from public.seat_summary();
  assert n = 1, 'TA2 chỉ thấy số của mình, được ' || n; c := c + 1;
  -- TA2 xóa được dòng nháp của mình (ghi log SEAT_DELETE)
  delete from public.seat_requests where id = s3;
  execute 'reset role';
  assert exists (select 1 from public.audit_logs where action = 'SEAT_DELETE' and (changes ->> 'seat_id')::bigint = s3), 'log xóa'; c := c + 1;

  -- ---------- 0041: dropdown phụ thuộc Ban → Đơn vị → Phòng → Đội → Tổ ----------
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', t1::text, true);
  insert into public.seat_requests (ban, don_vi, phong, doi, to_nhom, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
  values ('Chuỗi Cung Ứng', 'Ambient Logistics', 'Kho Ambient', 'Kho Bắc Ninh', 'Inbound', 'Miền Bắc', 'Rank 6', '6A', 'NV', 1, 'QL')
  returning id into s2;
  c := c + 1;  -- nhánh đầy đủ hợp lệ
  insert into public.seat_requests (ban, don_vi, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
  values ('Chuỗi Cung Ứng', 'Ambient Logistics', 'Miền Bắc', 'Rank 6', '6A', 'NV', 1, 'QL');
  c := c + 1;  -- dừng ở giữa nhánh: hợp lệ
  begin
    insert into public.seat_requests (ban, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
    values ('Ban không có', 'Miền Bắc', 'Rank 6', '6A', 'NV', 1, 'QL');
    assert false, 'ban ngoài danh mục phải bị chặn';
  exception when others then assert sqlerrm = 'SEAT_ORG_INVALID:ban', 'ban sai: ' || sqlerrm; c := c + 1;
  end;
  begin
    insert into public.seat_requests (ban, don_vi, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
    values ('Chuỗi Cung Ứng', 'C&B', 'Miền Bắc', 'Rank 6', '6A', 'NV', 1, 'QL');
    assert false, 'đơn vị không thuộc ban phải bị chặn';
  exception when others then assert sqlerrm = 'SEAT_ORG_INVALID:don_vi', 'đơn vị sai ban: ' || sqlerrm; c := c + 1;
  end;
  begin
    insert into public.seat_requests (ban, doi, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
    values ('Chuỗi Cung Ứng', 'Kho Phúc Long – Bình Dương', 'Miền Nam', 'Rank 6', '6A', 'NV', 1, 'QL');
    assert false, 'bỏ trống cấp giữa phải bị chặn';
  exception when others then assert sqlerrm = 'SEAT_ORG_HOLE:don_vi', 'lỗ hổng: ' || sqlerrm; c := c + 1;
  end;
  update public.seat_requests set to_nhom = 'Pick Pack', doi = 'Kho Cần Thơ', vung = 'Miền Nam' where id = s2;  -- đổi sang nhánh khác hợp lệ (0042: Cần Thơ = Miền Nam)
  c := c + 1;
  begin
    update public.seat_requests set to_nhom = 'Không có tổ này' where id = s2;
    assert false, 'tổ ngoài nhánh phải bị chặn';
  exception when others then assert sqlerrm = 'SEAT_ORG_INVALID:to_nhom', 'tổ sai: ' || sqlerrm; c := c + 1;
  end;
  update public.seat_requests set note = 'không đổi tổ chức' where id = s2;  -- không đụng 5 cột: không kiểm lại
  c := c + 1;
  -- ---------- 0042: Vùng khóa theo Đội ----------
  begin
    insert into public.seat_requests (ban, don_vi, phong, doi, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
    values ('Chuỗi Cung Ứng', 'Ambient Logistics', 'Kho Ambient', 'Kho Bắc Ninh', 'Miền Nam', 'Rank 6', '6A', 'NV', 1, 'QL');
    assert false, 'Kho Bắc Ninh + Miền Nam phải bị chặn';
  exception when others then assert sqlerrm = 'SEAT_VUNG_LOCKED', 'vùng sai: ' || sqlerrm; c := c + 1;
  end;
  begin
    insert into public.seat_requests (ban, don_vi, phong, doi, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
    values ('Chuỗi Cung Ứng', 'Ambient – MCH Logistics', 'Kho Ambient MCH', 'Trung Tâm Phân Phối Nghệ An', 'Miền Bắc', 'Rank 6', '6A', 'NV', 1, 'QL');
    assert false, 'Nghệ An phải là Miền Trung';
  exception when others then assert sqlerrm = 'SEAT_VUNG_LOCKED', 'Nghệ An: ' || sqlerrm; c := c + 1;
  end;
  insert into public.seat_requests (ban, don_vi, phong, doi, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
  values ('Chuỗi Cung Ứng', 'Ambient – MCH Logistics', 'Kho Ambient MCH', 'Trung Tâm Phân Phối Nghệ An', 'Miền Trung', 'Rank 6', '6A', 'NV', 1, 'QL');
  c := c + 1;  -- đúng vùng
  insert into public.seat_requests (ban, don_vi, phong, doi, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
  values ('Chuỗi Cung Ứng', 'Ambient – MCH Logistics', 'Kho Ambient MCH', 'Trung Tâm Phân Phối Suối Mơ', 'Miền Nam', 'Rank 6', '6A', 'NV', 1, 'QL');
  c := c + 1;  -- Đội chưa có vùng: chọn tự do
  insert into public.seat_requests (ban, don_vi, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
  values ('Chuỗi Cung Ứng', 'Ambient Logistics', 'Miền Trung', 'Rank 6', '6A', 'NV', 1, 'QL');
  c := c + 1;  -- dừng ở Đơn vị có nhiều vùng: chọn tự do
  insert into public.seat_requests (ban, don_vi, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
  values ('Phát triển Nguồn Nhân lực', 'Tuyển dụng', 'Miền Bắc', 'Rank 6', '6A', 'NV', 1, 'QL');
  c := c + 1;  -- khối văn phòng: chọn tự do
  begin
    update public.seat_requests set vung = 'Miền Bắc' where id = s2;  -- s2 đang ở Kho Cần Thơ
    assert false, 'đổi vùng sai Đội phải bị chặn';
  exception when others then assert sqlerrm = 'SEAT_VUNG_LOCKED', 'đổi vùng: ' || sqlerrm; c := c + 1;
  end;
  -- ---------- 0043: Ranking theo Vị trí ----------
  insert into public.seat_requests (ban, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
  values ('Pháp chế', 'Miền Nam', 'Rank 6', '6B', 'Nhân viên Lái xe nâng', 1, 'QL') returning id into s3;
  c := c + 1;  -- vị trí thật, 1 trong 2 ranking của vị trí
  begin
    insert into public.seat_requests (ban, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
    values ('Pháp chế', 'Miền Nam', 'Rank 5', '5A', 'Nhân viên Lái xe nâng', 1, 'QL');
    assert false, 'ranking ngoài vị trí phải bị chặn';
  exception when others then assert sqlerrm = 'SEAT_POS_RANKING', 'ranking sai: ' || sqlerrm; c := c + 1;
  end;
  begin
    insert into public.seat_requests (ban, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
    values ('Pháp chế', 'Miền Nam', 'Rank 6', '6A', 'Vị trí chưa có', 1, 'QL');
    assert false, 'vị trí ngoài danh mục phải bị chặn';
  exception when others then assert sqlerrm = 'SEAT_POS_UNKNOWN', 'vị trí sai: ' || sqlerrm; c := c + 1;
  end;
  begin
    update public.seat_requests set ranking_ap = '4C' where id = s3;
    assert false, 'đổi ranking sai vị trí phải bị chặn';
  exception when others then assert sqlerrm = 'SEAT_POS_RANKING', 'đổi ranking: ' || sqlerrm; c := c + 1;
  end;
  update public.seat_requests set ranking_ap = '6A' where id = s3;
  c := c + 1;  -- đổi sang ranking khác của cùng vị trí
  begin
    insert into public.seat_positions (vi_tri, ranking) values ('TA không được thêm', '6A');
    assert false, 'TA không được sửa danh mục vị trí';
  exception when others then assert sqlstate = '42501', 'TA sửa vị trí: ' || sqlstate; c := c + 1;
  end;
  begin
    insert into public.seat_org_paths (ban) values ('TA không được thêm');
    assert false, 'TA không được sửa danh mục';
  exception when others then assert sqlstate = '42501', 'TA sửa danh mục: ' || sqlstate; c := c + 1;
  end;
  select count(*) into n from public.seat_org_paths;
  assert n >= 107, 'TA đọc được danh mục, được ' || n; c := c + 1;
  execute 'reset role';
  -- Admin tắt nhánh -> không chọn được nữa; dòng cũ vẫn sửa được các cột khác
  update public.seat_org_paths set active = false where ban = 'Pháp chế';
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', t1::text, true);
  begin
    insert into public.seat_requests (ban, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
    values ('Pháp chế', 'Miền Bắc', 'Rank 6', '6A', 'NV', 1, 'QL');
    assert false, 'nhánh đã tắt phải bị chặn';
  exception when others then assert sqlerrm = 'SEAT_ORG_INVALID:ban', 'nhánh tắt: ' || sqlerrm; c := c + 1;
  end;
  -- Màn hình admin "Cây đơn vị" ghi bằng role authenticated: TA update/delete bị RLS lọc còn 0 dòng
  update public.seat_org_paths set active = true where ban = 'Pháp chế';
  get diagnostics n = row_count;
  assert n = 0, 'TA không bật được nhánh, đổi ' || n; c := c + 1;
  delete from public.seat_org_paths where ban = 'Chuỗi Cung Ứng';
  get diagnostics n = row_count;
  assert n = 0, 'TA không xóa được nhánh, xóa ' || n; c := c + 1;
  -- Admin (authenticated + is_admin): thêm, đổi tên hàng loạt, tắt, xóa; DB chặn trùng và lỗ hổng
  perform set_config('request.jwt.claim.sub', a::text, true);
  insert into public.seat_org_paths (ban, don_vi) values ('Ban thử admin', 'Đơn vị A'), ('Ban thử admin', 'Đơn vị B');
  update public.seat_org_paths set ban = 'Ban thử admin 2' where ban = 'Ban thử admin';
  get diagnostics n = row_count;
  assert n = 2, 'admin đổi tên 2 nhánh, đổi ' || n; c := c + 1;
  begin
    update public.seat_org_paths set don_vi = 'Đơn vị A' where ban = 'Ban thử admin 2' and don_vi = 'Đơn vị B';
    assert false, 'đổi tên gây trùng phải bị chặn';
  exception when others then assert sqlstate = '23505', 'trùng: ' || sqlstate; c := c + 1;
  end;
  begin
    insert into public.seat_org_paths (ban, phong) values ('Ban thử admin 2', 'Phòng không có đơn vị');
    assert false, 'nhánh có lỗ hổng phải bị chặn';
  exception when others then assert sqlstate = '23514', 'lỗ hổng nhánh: ' || sqlstate; c := c + 1;
  end;
  update public.seat_org_paths set active = true where ban = 'Pháp chế';
  get diagnostics n = row_count;
  assert n >= 1, 'admin bật lại nhánh'; c := c + 1;
  delete from public.seat_org_paths where ban = 'Ban thử admin 2';
  get diagnostics n = row_count;
  assert n = 2, 'admin xóa 2 nhánh, xóa ' || n; c := c + 1;
  insert into public.seat_positions (vi_tri, ranking) values ('Vị trí admin thêm', '4A');
  update public.seat_positions set active = false where vi_tri = 'Vị trí admin thêm';
  get diagnostics n = row_count;
  assert n = 1, 'admin tắt vị trí'; c := c + 1;
  begin
    insert into public.seat_positions (vi_tri, ranking) values ('Vị trí admin thêm', '7A');
    assert false, 'ranking ngoài 2A–6C phải bị chặn';
  exception when others then assert sqlstate = '23514', 'ranking sai dạng: ' || sqlstate; c := c + 1;
  end;
  perform set_config('request.jwt.claim.sub', t1::text, true);
  begin
    insert into public.seat_requests (ban, vung, nhom_chuc_danh, ranking_ap, vi_tri_ap, so_luong, quan_ly_truc_tiep)
    values ('Pháp chế', 'Miền Nam', 'Rank 4', '4A', 'Vị trí admin thêm', 1, 'QL');
    assert false, 'vị trí đã tắt phải bị chặn';
  exception when others then assert sqlerrm = 'SEAT_POS_UNKNOWN', 'vị trí tắt: ' || sqlerrm; c := c + 1;
  end;
  perform set_config('request.jwt.claim.sub', a::text, true);
  delete from public.seat_positions where vi_tri = 'Vị trí admin thêm';
  get diagnostics n = row_count;
  assert n = 1, 'admin xóa vị trí, xóa ' || n; c := c + 1;
  select count(*) into n from public.seat_positions where vi_tri not in ('NV', 'Nhân viên kho', 'Trưởng ca', 'Lái xe nâng');
  assert n = 63, '0043, 0111: 63 cặp vị trí – ranking, được ' || n; c := c + 1;
  execute 'reset role';
  select count(distinct doi) into n from public.seat_org_paths where vung <> '';
  assert n = 28, '0042: 28 Đội có vùng, được ' || n; c := c + 1;
  assert app.seat_vung_required('Chuỗi Cung Ứng', 'Coolchain Logistics', 'Kho Coolchain', '', '') is null, 'Coolchain nhiều vùng'; c := c + 1;
  assert not exists (select 1 from public.seat_org_paths p where p::text ~* 'cold\s*chain|cool\s+chain'), 'so do Seat con ten Coldchain / Cool Chain'; c := c + 1;
  assert app.seat_vung_required('Chuỗi Cung Ứng', 'Ambient Logistics', 'Kho Ambient', 'Kho Vinh - Nghệ An', 'Inbound') = 'Miền Trung', 'Kho Vinh'; c := c + 1;
  begin
    insert into public.seat_org_paths (ban, vung) values ('Ban thử vùng', 'Miền Tây');
    assert false, 'vùng ngoài 3 miền phải bị chặn';
  exception when others then assert sqlstate = '23514', 'vùng nhánh: ' || sqlstate; c := c + 1;
  end;
  assert app.seat_org_error('Chuỗi Cung Ứng', 'Ambient Logistics', 'Kho Ambient', '', 'Inbound') = 'SEAT_ORG_HOLE:doi', 'hole doi'; c := c + 1;
  assert app.seat_org_error(' Chuỗi Cung Ứng ', '', '', '', '') is null, 'cắt khoảng trắng'; c := c + 1;

  raise notice 'SEAT_TEST_PASSED: % check đạt', c;
end $$;
rollback;
