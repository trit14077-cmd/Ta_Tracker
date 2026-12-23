-- 0103: phạm vi Tổng quan theo vai trò và Nhắc việc. 1 giao dịch, ROLLBACK ở cuối.
begin;
do $$
declare
  a  uuid := '00000000-0000-4000-8000-0000000103a0';
  m  uuid := '00000000-0000-4000-8000-0000000103b1';
  t1 uuid := '00000000-0000-4000-8000-0000000103b2';
  o  uuid := '00000000-0000-4000-8000-0000000103b3';
  j jsonb; n int; v_id bigint;
  td date := public.rr_today();
begin
  insert into auth.users (id) values (a), (m), (t1), (o);
  insert into public.pics (code, name) values ('OV-M', 'OV-M'), ('OV-T', 'OV-T'), ('OV-O', 'OV-O'), ('OV-X', 'OV-X') on conflict do nothing;
  insert into public.profiles (id, username, full_name, role, pic_code, active) values
    (a, 'ov_admin', 'Admin', 'admin', null, true), (m, 'ov_m', 'Quản lý', 'pic', 'OV-M', true),
    (t1, 'ov_t', 'Thành viên', 'pic', 'OV-T', true), (o, 'ov_o', 'Ngoài nhóm', 'pic', 'OV-O', true);
  insert into public.pic_delegations (manager_pic, managed_pic) values ('OV-M', 'OV-T'), ('OV-M', 'OV-X');
  insert into public.recruitment_records (candidate_code, pic, full_name, r1_date, r1_status) values
    ('OV-1', 'OV-T', 'Người Kẹt', td - 30, 'Passed'), ('OV-2', 'OV-O', 'Người Ngoài', td - 30, 'Passed');
  insert into public.tasks (title, due, owner_id, created_by) values ('việc trễ của T', td - 2, t1, t1), ('việc của O', td - 2, o, o), ('việc của M', td, m, m);

  execute 'set local role authenticated';
  -- quản lý: chỉ nhóm mình
  perform set_config('request.jwt.claim.sub', m::text, true);
  j := public.overview_team();
  assert (select array_agg(x ->> 'pic' order by x ->> 'pic') from jsonb_array_elements(j -> 'members') x) = array['OV-M', 'OV-T'], j ->> 'members';
  assert jsonb_array_length(j -> 'tasks') = 2, j ->> 'tasks';
  assert not (j::text like '%OV-O%' or j::text like '%Người Ngoài%' or j::text like '%việc của O%'), 'lộ người ngoài nhóm';
  assert (select (x ->> 'can_edit')::boolean from jsonb_array_elements(j -> 'tasks') x where x ->> 'title' = 'việc trễ của T') = false, 'việc riêng của thành viên chỉ xem';
  assert (select (x ->> 'overdue')::int from jsonb_array_elements(j -> 'task_counts') x where x ->> 'pic' = 'OV-T') = 1, j ->> 'task_counts';
  assert j -> 'stuck' -> 0 ->> 'candidate_code' = 'OV-1', j ->> 'stuck';
  assert j -> 'missing' -> 0 ->> 'candidate_code' = 'OV-1', j ->> 'missing';

  assert public.nudge_send('OV-T'), 'nhắc lần đầu';
  assert not public.nudge_send('OV-T'), 'một ngày một lần';
  assert public.overview_team() -> 'nudged' = '["OV-T"]'::jsonb, 'đánh dấu đã nhắc';
  begin perform public.nudge_send('OV-O'); assert false, 'ngoài nhóm'; exception when others then assert sqlerrm = 'FORBIDDEN', sqlerrm; end;
  begin perform public.nudge_send('OV-M'); assert false, 'tự nhắc'; exception when others then assert sqlerrm = 'FORBIDDEN', sqlerrm; end;
  begin perform public.nudge_send('OV-X'); assert false, 'không có tài khoản'; exception when others then assert sqlerrm = 'NUDGE_NO_ACCOUNT', sqlerrm; end;
  assert public.nudge_mine() = '[]'::jsonb, 'người gửi không nhận';

  -- thành viên: chỉ mình; nhận được lượt nhắc, người khác không đánh dấu hộ được
  perform set_config('request.jwt.claim.sub', t1::text, true);
  j := public.overview_team();
  assert jsonb_array_length(j -> 'members') = 1 and jsonb_array_length(j -> 'tasks') = 1, j::text;
  j := public.nudge_mine();
  assert jsonb_array_length(j) = 1 and (j -> 0 ->> 'overdue')::int = 1 and (j -> 0 ->> 'stuck')::int = 1 and j -> 0 ->> 'from' = 'Quản lý', j::text;
  v_id := (j -> 0 ->> 'id')::bigint;
  begin perform public.nudge_send('OV-M'); assert false, 'TA không nhắc quản lý'; exception when others then assert sqlerrm = 'FORBIDDEN', sqlerrm; end;
  begin select count(*) into n from public.team_nudges; assert false, 'không đọc thẳng bảng'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub', o::text, true);
  perform public.nudge_seen(array[v_id]);
  assert public.nudge_mine() = '[]'::jsonb, 'người khác không thấy';
  perform set_config('request.jwt.claim.sub', t1::text, true);
  assert jsonb_array_length(public.nudge_mine()) = 1, 'còn nguyên';
  perform public.nudge_seen(array[v_id]);
  assert public.nudge_mine() = '[]'::jsonb, 'đã xem';

  -- admin thấy hết
  perform set_config('request.jwt.claim.sub', a::text, true);
  j := public.overview_team();
  assert (select count(*) from jsonb_array_elements(j -> 'members') x where x ->> 'pic' like 'OV-%') = 3, j ->> 'members';
  assert public.nudge_send('OV-O'), 'admin nhắc được mọi PIC';

  execute 'reset role';
  raise notice 'OVERVIEW_ROLES_TEST_PASSED';
end $$;
rollback;
