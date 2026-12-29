-- Kiểm thử 0117: đếm OB (Joined), Incoming (Accepted) theo tuần ISO. Hồ sơ giả năm 2099, ROLLBACK ở cuối.
begin;
do $$
declare
  r jsonb;
begin
  insert into public.recruitment_records (candidate_code, full_name, region, site, "position", "rank", ob_date, ob_status, is_archived) values
    ('ZZTEST1', 'TEST 1', 'Miền Nam', 'KHO TEST', 'Thủ kho', '6A', '2099-01-05', 'Joined', false),
    ('ZZTEST2', 'TEST 2', 'Miền Nam', 'KHO TEST', 'Thủ kho', '6A', '2099-01-11', 'Joined', false),
    ('ZZTEST3', 'TEST 3', 'Miền Nam', 'KHO TEST', 'Thủ kho', '6A', '2099-01-08', 'Accepted', false),
    ('ZZTEST4', 'TEST 4', 'Miền Nam', 'KHO TEST', 'Thủ kho', '6A', '2099-01-08', 'Canceled', false),
    ('ZZTEST5', 'TEST 5', 'Miền Nam', 'KHO TEST', 'Thủ kho', '6A', '2099-01-08', 'Joined', true),
    ('ZZTEST6', 'TEST 6', 'Miền Nam', 'KHO TEST', 'Thủ kho', '6A', '2099-01-01', 'Joined', false);
  assert public.ffm_auto_counts(2099) = '[]'::jsonb, 'chưa đăng nhập thì không có số';
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  r := public.ffm_auto_counts(2099);
  -- 01/01/2099 là thứ Năm: thuộc tuần 1 năm 2099; 05–11/01 là tuần 2.
  assert jsonb_array_length(r) = 2, 'hai tuần: ' || r::text;
  assert (r->0->>'week')::int = 1 and (r->0->>'ob')::int = 1, 'tuần 1: ' || r::text;
  assert (r->1->>'week')::int = 2 and (r->1->>'ob')::int = 2 and (r->1->>'incoming')::int = 1, 'tuần 2: ' || r::text;
  assert not has_function_privilege('anon', 'public.ffm_auto_counts(int)', 'execute'), 'anon không được gọi';
end $$;
select 'FFM_AUTO_OB_TEST_PASSED' as result;
rollback;
