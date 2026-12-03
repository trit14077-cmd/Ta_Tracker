-- Task 27 (0066): Kanban – số ngày ở bước / cờ kẹt trên thẻ, lọc Nguồn, lọc "chỉ hồ sơ kẹt / treo".
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/board_stuck_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  c int := 0;
  td date := public.rr_today();
  a  uuid := '00000000-0000-4000-8000-0000000066a0';
  t1 uuid := '00000000-0000-4000-8000-0000000066b1';
  j jsonb;
  card jsonb;
  n int;
begin
  update public.recruitment_records set is_archived = true where not is_archived;
  insert into auth.users (id) values (a), (t1);
  insert into public.pics (code, name) values ('BK-P1', 'BK-P1'), ('BK-P2', 'BK-P2') on conflict do nothing;
  insert into public.profiles (id, username, role, pic_code, active) values
    (a, 'bk_admin', 'admin', null, true), (t1, 'bk_t1', 'pic', 'BK-P1', true);

  insert into public.recruitment_records (candidate_code, pic, source, r1_status, r1_date) values
    ('BK01', 'BK-P1', 'Facebook', 'Pending', td - 10),   -- ô r1, kẹt 10
    ('BK02', 'BK-P1', 'Facebook', 'Pending', td - 3),    -- ô r1, 3 ngày, chưa kẹt
    ('BK03', 'BK-P1', 'Referral', 'Pending', td - 20),   -- ô r1, kẹt 20
    ('BK04', 'BK-P1', 'Referral', 'Pending', td - 120),  -- ô r1, treo
    ('BK05', 'BK-P1', 'Facebook', 'KIV', td - 50),       -- KIV: không có số ngày
    ('BK06', 'BK-P2', 'Facebook', 'Pending', td - 15);   -- PIC khác, kẹt 15
  insert into public.recruitment_records (candidate_code, pic, source, r1_status, r2_status, r2_date) values
    ('BK07', 'BK-P1', 'Facebook', 'Passed', 'Passed', td - 16);  -- ô r2, đạt R2 chờ OB, kẹt 16 > 14
  insert into public.recruitment_records (candidate_code, pic, source) values
    ('BK08', 'BK-P1', 'Facebook');                        -- lead: không có số ngày

  execute 'set local role authenticated';

  -- ---------- TA1 ----------
  perform set_config('request.jwt.claim.sub', t1::text, true);
  j := public.board_page('{}', '');
  select e into card from jsonb_array_elements(j -> 'columns' -> 'r1') e where e ->> 'candidate_code' = 'BK01';
  assert card ->> 'stuck_state' = 'r1_pending' and (card ->> 'stuck_days')::int = 10 and (card ->> 'stuck_limit')::int = 7
     and card ->> 'stuck_level' = 'stuck' and card ->> 'source' = 'Facebook', 'thẻ BK01 – ' || coalesce(card::text, 'null'); c := c + 1;
  select e into card from jsonb_array_elements(j -> 'columns' -> 'r1') e where e ->> 'candidate_code' = 'BK02';
  assert (card ->> 'stuck_days')::int = 3 and card -> 'stuck_level' = 'null'::jsonb, 'thẻ BK02 chưa kẹt – ' || card::text; c := c + 1;
  select e into card from jsonb_array_elements(j -> 'columns' -> 'r1') e where e ->> 'candidate_code' = 'BK04';
  assert card ->> 'stuck_level' = 'treo', 'thẻ BK04 treo – ' || card::text; c := c + 1;
  select e into card from jsonb_array_elements(j -> 'columns' -> 'r1') e where e ->> 'candidate_code' = 'BK05';
  assert card -> 'stuck_state' = 'null'::jsonb and card -> 'stuck_days' = 'null'::jsonb, 'thẻ KIV không có số ngày – ' || card::text; c := c + 1;
  select e into card from jsonb_array_elements(j -> 'columns' -> 'lead') e where e ->> 'candidate_code' = 'BK08';
  assert card -> 'stuck_days' = 'null'::jsonb, 'thẻ lead không có số ngày – ' || card::text; c := c + 1;
  select e into card from jsonb_array_elements(j -> 'columns' -> 'r2') e where e ->> 'candidate_code' = 'BK07';
  assert card ->> 'stuck_state' = 'r2_passed' and card ->> 'stuck_level' = 'stuck', 'thẻ BK07 kẹt chờ OB – ' || card::text; c := c + 1;
  assert (j -> 'counts' -> 'r1' ->> 'total')::int = 5, 'TA thấy 5 thẻ r1 – ' || (j -> 'counts')::text; c := c + 1;

  -- lọc chỉ hồ sơ kẹt: BK03 (20), BK01 (10) ở r1, BK07 ở r2; kẹt lâu nhất lên đầu
  j := public.board_page('{"stuck":"stuck"}', '');
  n := (select sum((v ->> 'total')::int) from jsonb_each(j -> 'counts') x(k, v));
  assert n = 3, 'lọc kẹt: 3 thẻ – ' || (j -> 'counts')::text; c := c + 1;
  assert (select jsonb_agg(e ->> 'candidate_code') from jsonb_array_elements(j -> 'columns' -> 'r1') e) = '["BK03","BK01"]'::jsonb,
    'lọc kẹt: xếp theo số ngày giảm dần – ' || (j -> 'columns' -> 'r1')::text; c := c + 1;
  assert public.board_cards('r1', 0, '{"stuck":"stuck"}', '') -> 'cards' = j -> 'columns' -> 'r1'
     and (public.board_cards('r1', 0, '{"stuck":"stuck"}', '') ->> 'total')::int = 2, 'board_cards lọc kẹt = trang đầu'; c := c + 1;
  assert (select array_agg(e ->> 'candidate_code') from jsonb_array_elements(public.board_cards('r1', 1, '{"stuck":"stuck"}', '') -> 'cards') e)
     = array['BK01'], 'board_cards lọc kẹt offset 1'; c := c + 1;

  -- lọc treo
  j := public.board_page('{"stuck":"treo"}', '');
  assert (j -> 'counts' -> 'r1' ->> 'total')::int = 1 and j -> 'columns' -> 'r1' -> 0 ->> 'candidate_code' = 'BK04', 'lọc treo – ' || (j -> 'counts')::text; c := c + 1;

  -- giá trị lọc kẹt lạ: bỏ qua
  n := (select sum((v ->> 'total')::int) from jsonb_each(public.board_page('{"stuck":"abc"}', '') -> 'counts') x(k, v));
  assert n = 7, 'lọc kẹt lạ bị bỏ qua – ' || n; c := c + 1;

  -- lọc Nguồn
  n := (select sum((v ->> 'total')::int) from jsonb_each(public.board_page('{"source":"Referral"}', '') -> 'counts') x(k, v));
  assert n = 2, 'lọc Nguồn Referral – ' || n; c := c + 1;
  n := (select sum((v ->> 'total')::int) from jsonb_each(public.board_page('{"source":"Facebook","stuck":"stuck"}', '') -> 'counts') x(k, v));
  assert n = 2, 'Nguồn Facebook + kẹt (BK01, BK07) – ' || n; c := c + 1;

  -- ---------- Admin: thấy cả PIC khác ----------
  perform set_config('request.jwt.claim.sub', a::text, true);
  n := (select sum((v ->> 'total')::int) from jsonb_each(public.board_page('{"stuck":"stuck"}', '') -> 'counts') x(k, v));
  assert n = 4, 'Admin lọc kẹt: 4 thẻ – ' || n; c := c + 1;
  assert (select jsonb_agg(e ->> 'candidate_code') from jsonb_array_elements(public.board_page('{"stuck":"stuck"}', '') -> 'columns' -> 'r1') e)
     = '["BK03","BK06","BK01"]'::jsonb, 'Admin: xếp 20, 15, 10'; c := c + 1;

  execute 'reset role';
  assert not has_function_privilege('anon', 'public.rr_board_stuck_filter(jsonb)', 'execute'), 'anon không gọi rr_board_stuck_filter'; c := c + 1;

  raise notice 'BOARD_STUCK_TEST_PASSED: % check đạt', c;
end $$;
rollback;
