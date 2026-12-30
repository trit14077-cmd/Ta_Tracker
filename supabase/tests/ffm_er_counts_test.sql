-- Kiểm thử 0129: đếm ER (Joined và Active) theo tuần ISO. Hồ sơ giả năm 2099 và tuần 53/2026, ROLLBACK ở cuối.
begin;
do $$
declare
  r jsonb;
begin
  insert into public.recruitment_records (candidate_code, full_name, region, site, "position", "rank", ob_date, ob_status, emp_status, is_archived) values
    ('ZZTEST1', 'TEST 1', 'Miền Nam', 'KHO TEST', 'Thủ kho', '6A', '2099-01-05', 'Joined', 'Active', false),
    ('ZZTEST2', 'TEST 2', 'Miền Nam', 'KHO TEST', 'Thủ kho', '6A', '2099-01-11', 'Joined', 'Active', false),
    ('ZZTEST3', 'TEST 3', 'Miền Nam', 'KHO TEST', 'Thủ kho', '6A', '2099-01-08', 'Joined', 'Resigned', false),
    ('ZZTEST4', 'TEST 4', 'Miền Nam', 'KHO TEST', 'Thủ kho', '6A', '2099-01-08', 'Accepted', 'Active', false),
    ('ZZTEST5', 'TEST 5', 'Miền Nam', 'KHO TEST', 'Thủ kho', '6A', '2099-01-08', 'Joined', 'Active', true),
    ('ZZTEST6', 'TEST 6', 'Miền Nam', 'KHO TEST', 'Thủ kho', '6A', '2026-12-30', 'Joined', 'Active', false);
  assert public.ffm_er_counts(2099) = '[]'::jsonb, 'chưa đăng nhập thì không có số';
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  r := public.ffm_er_counts(2099);
  assert jsonb_array_length(r) = 1 and (r->0->>'week')::int = 2 and (r->0->>'er')::int = 2, 'tuần 2: ' || r::text;
  -- 30/12/2026 thuộc tuần 53/2026: nằm ở khóa 0 của bảng 2027 và tuần 53 của bảng 2026.
  select jsonb_agg(x) into r from jsonb_array_elements(public.ffm_er_counts(2027)) x where x->>'site' = 'KHO TEST';
  assert jsonb_array_length(r) = 1 and (r->0->>'week')::int = 0, 'tuần 0 của 2027: ' || r::text;
  select jsonb_agg(x) into r from jsonb_array_elements(public.ffm_er_counts(2026)) x where x->>'site' = 'KHO TEST';
  assert (r->0->>'week')::int = 53, 'tuần 53 của 2026: ' || r::text;
  assert not has_function_privilege('anon', 'public.ffm_er_counts(int)', 'execute'), 'anon không được gọi';
end $$;
select 'FFM_ER_COUNTS_TEST_PASSED' as result;
rollback;
