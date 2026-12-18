-- Checklist WD (0051): quyền ghi (chỉ TA chủ hồ sơ), mốc thời gian, tự tính lại cột WD cũ, wd_progress.
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/wd_steps_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  c int := 0;
  a  uuid := '00000000-0000-4000-8000-0000000051a0';
  t1 uuid := '00000000-0000-4000-8000-0000000051b1';
  t2 uuid := '00000000-0000-4000-8000-0000000051b2';
  r1 bigint; r2 bigint; r_legacy bigint;
  rr public.recruitment_records;
  p record;
  v_done timestamptz;
  n int;
begin
  insert into auth.users (id) values (a), (t1), (t2);
  insert into public.pics (code, name) values ('WD-P1', 'WD-P1'), ('WD-P2', 'WD-P2') on conflict do nothing;
  insert into public.profiles (id, username, role, pic_code, active) values
    (a, 'wd_admin', 'admin', null, true), (t1, 'wd_t1', 'pic', 'WD-P1', true), (t2, 'wd_t2', 'pic', 'WD-P2', true);
  insert into public.recruitment_records (candidate_code, pic, full_name, ob_status) values ('WD01', 'WD-P1', 'Ứng viên WD 1', 'Joined') returning id into r1;
  insert into public.recruitment_records (candidate_code, pic, full_name, ob_status) values ('WD02', 'WD-P2', 'Ứng viên WD 2', 'Joined') returning id into r2;
  insert into public.recruitment_records (candidate_code, pic, full_name, ob_status, wd_status, wd_process, wd_step, pending_at)
    values ('WD03', 'WD-P1', 'Ứng viên WD 3', 'Joined', 'Done', 'Thuê tuyển', 'Thuê tuyển', 'Nhập tay cũ') returning id into r_legacy;

  assert (select count(*) from public.wd_step_catalog) = 37, 'danh mục 37 bước'; c := c + 1;
  assert (select count(*) from public.wd_step_catalog where core) = 5, '5 bước cốt lõi'; c := c + 1;

  -- hồ sơ chưa có bước: cột WD cũ giữ nguyên
  select * into rr from public.recruitment_records where id = r_legacy;
  assert rr.wd_status = 'Done' and rr.pending_at = 'Nhập tay cũ', 'chưa có bước thì không đụng cột cũ'; c := c + 1;

  -- ---------- TA chủ hồ sơ ghi được ----------
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', t1::text, true);
  insert into public.candidate_wd_steps (record_id, step_key, status, pending_at) values (r1, 'hire', 'In-Progress', 'Chị A');
  select * into rr from public.recruitment_records where id = r1;
  assert rr.wd_status = 'In-Progress' and rr.wd_step = 'Thuê tuyển' and rr.pending_at = 'Chị A', 'bước đang làm vào cột cũ: ' || rr.wd_step; c := c + 1;
  assert (select started_at is not null and done_at is null and updated_by = t1 from public.candidate_wd_steps where record_id = r1 and step_key = 'hire'), 'mốc thời gian'; c := c + 1;

  -- hai bước đang làm: lấy bước có thứ tự nhỏ nhất
  insert into public.candidate_wd_steps (record_id, step_key, status, pending_at) values (r1, 'contract', 'In-Progress', 'COE');
  select * into rr from public.recruitment_records where id = r1;
  assert rr.wd_step = 'Thuê tuyển' and rr.pending_at = 'Chị A', 'bước nhỏ nhất thắng'; c := c + 1;

  -- xong bước 1: bước hiện tại chuyển sang bước 9
  update public.candidate_wd_steps set status = 'Done' where record_id = r1 and step_key = 'hire';
  select * into rr from public.recruitment_records where id = r1;
  assert rr.wd_step = 'Duy trì hợp đồng của nhân viên' and rr.pending_at = 'COE', 'sang bước kế: ' || rr.wd_step; c := c + 1;
  select done_at into v_done from public.candidate_wd_steps where record_id = r1 and step_key = 'hire';
  assert v_done is not null, 'done_at khi Done'; c := c + 1;
  update public.candidate_wd_steps set note = 'ghi chú' where record_id = r1 and step_key = 'hire';
  assert (select done_at = v_done from public.candidate_wd_steps where record_id = r1 and step_key = 'hire'), 'done_at giữ nguyên khi chỉ sửa ghi chú'; c := c + 1;

  -- không còn bước đang làm, còn bước cốt lõi chưa xong: vẫn In-Progress, bước kế = bước cốt lõi đầu tiên chưa xong
  update public.candidate_wd_steps set status = 'Done' where record_id = r1 and step_key = 'contract';
  select * into rr from public.recruitment_records where id = r1;
  assert rr.wd_status = 'In-Progress' and rr.wd_step = 'Thay đổi chỉ định tổ chức' and rr.pending_at = '', 'bước cốt lõi kế tiếp: ' || rr.wd_step; c := c + 1;

  -- đủ 5 bước cốt lõi (một bước Cut-off): Done
  insert into public.candidate_wd_steps (record_id, step_key, status) values
    (r1, 'org_assignment', 'Done'), (r1, 'pay_group', 'Done'), (r1, 'probation', 'Cut-off');
  select * into rr from public.recruitment_records where id = r1;
  assert rr.wd_status = 'Done', 'xong cốt lõi = Done: ' || rr.wd_status; c := c + 1;
  assert rr.wd_step = 'Chỉ định nhóm lương', 'bước cuối theo thứ tự: ' || rr.wd_step; c := c + 1;

  -- 0100: bước xa nhất là Cut-off thì hồ sơ là Cut-off, dù các bước phía trên đã Done
  update public.candidate_wd_steps set status = 'Cut-off' where record_id = r1 and step_key = 'pay_group';
  select * into rr from public.recruitment_records where id = r1;
  assert rr.wd_status = 'Cut-off', 'bước cuối Cut-off = Cut-off: ' || rr.wd_status; c := c + 1;
  update public.candidate_wd_steps set status = 'Done' where record_id = r1 and step_key = 'pay_group';

  -- mở lại một bước: quay về In-Progress
  update public.candidate_wd_steps set status = 'In-Progress', pending_at = 'Manager B' where record_id = r1 and step_key = 'probation';
  select * into rr from public.recruitment_records where id = r1;
  assert rr.wd_status = 'In-Progress' and rr.pending_at = 'Manager B', 'mở lại'; c := c + 1;
  assert (select done_at is null from public.candidate_wd_steps where record_id = r1 and step_key = 'probation'), 'done_at xoá khi mở lại'; c := c + 1;

  -- wd_progress
  select * into p from public.wd_progress(array[r1]);
  assert p.record_id = r1 and p.done = 4 and p.in_progress = 1 and p.cut_off = 0 and p.cur_stage = 2, 'wd_progress: ' || p::text; c := c + 1;

  -- trạng thái sai bị chặn
  begin
    insert into public.candidate_wd_steps (record_id, step_key, status) values (r1, 'photo', 'Pending');
    assert false, 'phải chặn trạng thái sai';
  exception when check_violation then c := c + 1; end;
  -- bước không có trong danh mục bị chặn
  begin
    insert into public.candidate_wd_steps (record_id, step_key, status) values (r1, 'khong_co', 'Done');
    assert false, 'phải chặn bước lạ';
  exception when foreign_key_violation then c := c + 1; end;

  -- ---------- TA khác không ghi được; Admin ghi được (0098) ----------
  perform set_config('request.jwt.claim.sub', t2::text, true);
  begin
    insert into public.candidate_wd_steps (record_id, step_key, status) values (r1, 'photo', 'Done');
    assert false, 'TA khác không được ghi';
  exception when insufficient_privilege then c := c + 1; end;
  select count(*) into n from public.candidate_wd_steps;
  assert n = 0, 'TA khác không thấy checklist của người khác'; c := c + 1;
  update public.candidate_wd_steps set status = 'Cut-off' where record_id = r1;
  get diagnostics n = row_count;
  assert n = 0, 'TA khác không sửa được'; c := c + 1;

  perform set_config('request.jwt.claim.sub', a::text, true);
  select count(*) into n from public.candidate_wd_steps where record_id = r1;
  assert n = 5, 'Admin xem được'; c := c + 1;
  insert into public.candidate_wd_steps (record_id, step_key, status) values (r1, 'photo', 'Done');
  c := c + 1;
  delete from public.candidate_wd_steps where record_id = r1 and step_key = 'photo';
  get diagnostics n = row_count;
  assert n = 1, 'Admin xoá được'; c := c + 1;

  -- ---------- xoá hết bước: xoá tóm tắt ----------
  perform set_config('request.jwt.claim.sub', t1::text, true);
  delete from public.candidate_wd_steps where record_id = r1;
  select * into rr from public.recruitment_records where id = r1;
  assert rr.wd_status = '' and rr.wd_step = '' and rr.wd_process = '' and rr.pending_at = '', 'xoá hết bước thì xoá tóm tắt'; c := c + 1;

  execute 'reset role';
  raise notice 'WD_STEPS_TEST_PASSED: % check đạt', c;
end $$;
rollback;
