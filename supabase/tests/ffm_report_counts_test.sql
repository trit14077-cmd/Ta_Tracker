-- Kiểm thử 0131: phễu theo tuần ISO và tháng. Hồ sơ giả năm 2099 và tuần 53/2026, ROLLBACK ở cuối.
begin;
do $$
declare
  r jsonb;
  k jsonb;
begin
  insert into public.recruitment_records (candidate_code, full_name, region, site, "position", "rank", created_at, r1_date, r1_status, r2_date, r2_status, ob_date, ob_status, emp_status, attrition_date, is_archived) values
    -- 04/01/2099 18:00 UTC là 05/01 giờ VN (thứ Hai, tuần 2).
    ('ZZTEST1', 'TEST 1', 'Miền Nam', 'KHO TEST', 'Thủ kho', '6A', '2099-01-04 18:00+00', '2099-01-06', 'Passed', '2099-01-07', 'Passed', '2099-01-08', 'Joined', 'Active', null, false),
    ('ZZTEST2', 'TEST 2', 'Miền Nam', 'KHO TEST', 'Thủ kho', '6A', '2099-01-05 03:00+00', '2099-01-06', 'Failed', '2099-01-07', 'Failed', '2099-01-08', 'Joined', 'Resigned', '2099-02-07', false),
    ('ZZTEST3', 'TEST 3', 'Miền Nam', 'KHO TEST', 'Thủ kho', '6A', '2099-01-05 03:00+00', '2099-01-06', 'Passed', '2099-01-07', 'Canceled', '2099-01-08', 'Accepted', '', null, false),
    ('ZZTEST4', 'TEST 4', 'Miền Nam', 'KHO TEST', 'Thủ kho', '6A', '2099-01-05 03:00+00', null, '', null, '', '2099-01-08', 'Joined', 'Resigned', '2099-01-20', false),
    ('ZZTEST5', 'TEST 5', 'Miền Nam', 'KHO TEST', 'Thủ kho', '6A', '2099-01-05 03:00+00', null, '', null, '', null, '', '', null, true),
    ('ZZTEST6', 'TEST 6', 'Miền Nam', 'KHO TEST', 'Thủ kho', '6A', '2026-12-30 03:00+00', null, '', null, '', null, '', '', null, false);
  assert public.ffm_report_counts(2099) = '[]'::jsonb, 'chưa đăng nhập thì không có số';
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  r := public.ffm_report_counts(2099);
  assert jsonb_array_length(r) = 1, 'một dòng: ' || r::text;
  assert r->0->'c' = '[["m",1,4,2,3,2,1,3,1,1,2,1],["w",2,4,2,3,2,1,3,1,1,2,1]]'::jsonb, 'số đếm: ' || r::text;
  -- 30/12/2026: tuần 0 của bảng 2027, tháng 12 của năm 2026.
  select x->'c' into k from jsonb_array_elements(public.ffm_report_counts(2027)) x where x->>'site' = 'KHO TEST';
  assert k = '[["w",0,1,0,0,0,0,0,0,0,0,0]]'::jsonb, 'tuần 0 của 2027: ' || k::text;
  select x->'c' into k from jsonb_array_elements(public.ffm_report_counts(2026)) x where x->>'site' = 'KHO TEST';
  assert k = '[["m",12,1,0,0,0,0,0,0,0,0,0],["w",53,1,0,0,0,0,0,0,0,0,0]]'::jsonb, 'tháng 12/2026: ' || k::text;
  assert not has_function_privilege('anon', 'public.ffm_report_counts(int)', 'execute'), 'anon không được gọi';
end $$;
select 'FFM_REPORT_COUNTS_TEST_PASSED' as result;
rollback;
