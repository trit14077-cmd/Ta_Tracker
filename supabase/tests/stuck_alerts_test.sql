-- Task 28 (0065): hồ sơ kẹt ở một bước quá lâu – 5 trạng thái chờ, ngưỡng app_settings, treo > 90 ngày, RLS,
-- stuck_summary + lọc / sắp xếp / cột kẹt của list_candidates.
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/stuck_alerts_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  c int := 0;
  td date := public.rr_today();
  a  uuid := '00000000-0000-4000-8000-0000000065a0';
  t1 uuid := '00000000-0000-4000-8000-0000000065b1';
  t2 uuid := '00000000-0000-4000-8000-0000000065b2';
  s6 bigint; s13 bigint;
  j jsonb;
  n int;
begin
  update public.recruitment_records set is_archived = true where not is_archived;
  insert into auth.users (id) values (a), (t1), (t2);
  insert into public.pics (code, name) values ('ST-P1', 'ST-P1'), ('ST-P2', 'ST-P2') on conflict do nothing;
  insert into public.profiles (id, username, role, pic_code, active) values
    (a, 'st_admin', 'admin', null, true), (t1, 'st_t1', 'pic', 'ST-P1', true), (t2, 'st_t2', 'pic', 'ST-P2', true);

  insert into public.recruitment_records (candidate_code, pic, r1_status, r1_date) values
    ('ST01', 'ST-P1', 'Pending', td - 10),   -- kẹt 10 > 7
    ('ST02', 'ST-P1', 'Pending', td - 5);    -- chưa
  insert into public.recruitment_records (candidate_code, pic, r1_status, r1_date, r2_date) values
    ('ST03', 'ST-P1', 'Passed', td - 20, null),    -- đạt R1 chờ R2: kẹt 20
    ('ST04', 'ST-P1', 'Passed', td - 20, td + 2);  -- đã hẹn R2 sau 2 ngày: chưa
  insert into public.recruitment_records (candidate_code, pic, r1_status, r2_status, r2_date) values
    ('ST05', 'ST-P1', 'Passed', 'Pending', td - 8);   -- R2 Pending: kẹt 8
  insert into public.recruitment_records (candidate_code, pic, r1_status, r2_status, r2_date) values
    ('ST06', 'ST-P1', 'Passed', 'Passed', td - 10) returning id into s6;   -- đạt R2 chờ OB: 10 <= 14, chưa
  insert into public.recruitment_records (candidate_code, pic, r1_status, r2_status, r2_date) values
    ('ST07', 'ST-P1', 'Passed', 'Passed', td - 15);   -- kẹt 15 > 14
  insert into public.recruitment_records (candidate_code, pic, r2_status, ob_status, ob_date) values
    ('ST08', 'ST-P1', 'Passed', 'Accepted', td - 8),  -- OB chờ: kẹt 8
    ('ST09', 'ST-P1', 'Passed', 'Pending', td + 3);   -- OB chưa tới: chưa
  insert into public.recruitment_records (candidate_code, pic, r1_status, r1_date) values
    ('ST10', 'ST-P1', 'Pending', td - 100),  -- treo
    ('ST11', 'ST-P1', 'KIV', td - 50);       -- KIV: không tính
  insert into public.recruitment_records (candidate_code, pic, r1_status, r1_date, is_archived) values
    ('ST12', 'ST-P1', 'Pending', td - 30, true);  -- lưu trữ: không tính
  insert into public.recruitment_records (candidate_code, pic, r1_status, r1_date) values
    ('ST13', 'ST-P1', 'Pending', td - 30) returning id into s13;  -- vừa đổi trạng thái hôm nay: chưa
  insert into public.status_history (record_id, kind, field_key, from_value, to_value) values (s13, 'STATUS', 'r1_status', '', 'Pending');
  insert into public.recruitment_records (candidate_code, pic, r1_status, r1_date) values
    ('ST14', 'ST-P2', 'Pending', td - 12);   -- PIC khác: chỉ Admin thấy
  insert into public.recruitment_records (candidate_code, pic, r1_status, created_at) values
    ('ST15', 'ST-P1', 'Pending', now() - interval '20 days');  -- không có ngày R1: tính từ ngày tạo

  -- ngưỡng mặc định
  assert public.stuck_rules() = '{"r1_pending":7,"r1_passed":7,"r2_pending":7,"r2_passed":14,"ob_wait":7,"stale_after":90}'::jsonb,
    'ngưỡng mặc định – ' || public.stuck_rules()::text; c := c + 1;

  execute 'set local role authenticated';

  -- ---------- TA1 ----------
  perform set_config('request.jwt.claim.sub', t1::text, true);
  j := public.stuck_summary(td);
  assert (j ->> 'stuck')::int = 6 and (j ->> 'treo')::int = 1, 'TA: 6 kẹt, 1 treo – ' || (j - 'items')::text; c := c + 1;
  assert j -> 'by_state' = '{"r1_pending":2,"r1_passed":1,"r2_pending":1,"r2_passed":1,"ob_wait":1}'::jsonb,
    'theo trạng thái – ' || (j -> 'by_state')::text; c := c + 1;
  assert j -> 'by_pic' = '[]'::jsonb, 'TA không có số theo TA'; c := c + 1;
  assert (select string_agg(e ->> 'candidate_code', ',' order by o) from jsonb_array_elements(j -> 'items') with ordinality x(e, o))
         = 'ST03,ST15,ST07,ST01,ST05,ST08', 'xếp kẹt lâu nhất trước – ' || (j -> 'items')::text; c := c + 1;
  assert (j -> 'items' -> 0 ->> 'days')::int = 20 and j -> 'items' -> 0 ->> 'state' = 'r1_passed' and (j -> 'items' -> 0 ->> 'limit')::int = 7,
    'mục đầu: số ngày, trạng thái, ngưỡng'; c := c + 1;

  j := public.list_candidates(1, 25, 'stuck_days', 'desc', '', '{"stuck":"stuck"}');
  assert (j ->> 'total')::int = 6, 'lọc kẹt: 6 – ' || (j ->> 'total'); c := c + 1;
  assert (select jsonb_agg((e ->> 'stuck_days')::int order by o) from jsonb_array_elements(j -> 'items') with ordinality x(e, o)) = '[20,20,15,10,8,8]'::jsonb,
    'sắp theo số ngày kẹt'; c := c + 1;
  assert (select bool_and(e ->> 'stuck_level' = 'stuck') from jsonb_array_elements(j -> 'items') e), 'mọi dòng là kẹt'; c := c + 1;
  assert (public.list_candidates(1, 25, 'id', 'desc', '', '{"stuck":"treo"}') -> 'items' -> 0 ->> 'candidate_code') = 'ST10', 'lọc treo'; c := c + 1;

  j := public.list_candidates(1, 25);
  assert (j ->> 'total')::int = 13, 'không lọc: 13 hồ sơ của TA1 – ' || (j ->> 'total'); c := c + 1;
  assert (select e ->> 'stuck_state' = 'r2_passed' and (e ->> 'stuck_days')::int = 10 and e -> 'stuck_level' = 'null'::jsonb
            from jsonb_array_elements(j -> 'items') e where (e ->> 'id')::bigint = s6), 'dòng chưa kẹt vẫn có số ngày'; c := c + 1;
  assert (select e -> 'stuck_state' = 'null'::jsonb and e -> 'stuck_days' = 'null'::jsonb
            from jsonb_array_elements(j -> 'items') e where e ->> 'candidate_code' = 'ST11'), 'KIV: không có trạng thái chờ'; c := c + 1;
  assert (select (e ->> 'stuck_days')::int = 0 from jsonb_array_elements(j -> 'items') e where (e ->> 'id')::bigint = s13),
    'lịch sử đổi trạng thái hôm nay => 0 ngày'; c := c + 1;

  -- TA không sửa được ngưỡng
  update public.app_settings set value = '{"r1_pending":1}' where key = 'stuck_rules';
  get diagnostics n = row_count;
  assert n = 0, 'TA không sửa ngưỡng'; c := c + 1;

  -- ---------- Admin ----------
  perform set_config('request.jwt.claim.sub', a::text, true);
  j := public.stuck_summary(td);
  assert (j ->> 'stuck')::int = 7, 'Admin: 7 kẹt (thêm PIC khác)'; c := c + 1;
  assert j -> 'by_pic' = '[{"pic":"ST-P1","stuck":6,"treo":1},{"pic":"ST-P2","stuck":1,"treo":0}]'::jsonb,
    'Admin: số theo TA – ' || (j -> 'by_pic')::text; c := c + 1;

  -- Admin đổi ngưỡng: đạt R2 chờ OB còn 9 ngày => ST06 thành kẹt; giá trị sai bị bỏ qua
  update public.app_settings set value = '{"r1_pending":"abc","r1_passed":7,"r2_pending":0,"r2_passed":9,"ob_wait":7,"stale_after":90}'
   where key = 'stuck_rules';
  assert public.stuck_rules() = '{"r1_pending":7,"r1_passed":7,"r2_pending":7,"r2_passed":9,"ob_wait":7,"stale_after":90}'::jsonb,
    'giá trị sai giữ mặc định – ' || public.stuck_rules()::text; c := c + 1;
  assert (public.stuck_summary(td) ->> 'stuck')::int = 8, 'ngưỡng mới áp ngay'; c := c + 1;
  assert (public.list_candidates(1, 25, 'id', 'desc', '', '{"stuck":"stuck","pic":"ST-P1"}') ->> 'total')::int = 7, 'lọc kẹt + PIC'; c := c + 1;

  execute 'reset role';
  assert not has_function_privilege('anon', 'public.stuck_summary(date)', 'execute'), 'anon không gọi stuck_summary'; c := c + 1;
  assert not has_function_privilege('anon', 'public.stuck_rules()', 'execute'), 'anon không gọi stuck_rules'; c := c + 1;
  raise notice 'STUCK_ALERTS_TEST_PASSED: % check đạt', c;
end $$;
rollback;
