-- 0079: ffm_churn_import – chỉ admin ghi, nhập lại thì thay số của năm đó.
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/ffm_churn_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  a  uuid := '00000000-0000-4000-8000-0000000079a0';
  t1 uuid := '00000000-0000-4000-8000-0000000079b1';
  r jsonb := '[{"month":1,"dept":"D","region":"R","dc":"A","ord":1,"actual_begin":10,"actual_end":9,"ob":0,"churn":1}]';
  ok boolean;
begin
  insert into auth.users (id) values (a), (t1);
  insert into public.pics (code, name) values ('CH-P1', 'CH-P1') on conflict do nothing;
  insert into public.profiles (id, username, full_name, role, pic_code, active) values
    (a, 'ch_admin', 'Admin Test', 'admin', null, true),
    (t1, 'ch_t1', 'TA Một', 'pic', 'CH-P1', true);

  execute 'set local role authenticated';

  perform set_config('request.jwt.claim.sub', t1::text, true);
  ok := false;
  begin perform public.ffm_churn_import(2026, r); exception when others then ok := true; end;
  assert ok, 'TA không nhập được';

  perform set_config('request.jwt.claim.sub', a::text, true);
  assert public.ffm_churn_import(2026, r) = 1, 'admin nhập được';
  perform public.ffm_churn_import(2026, jsonb_set(r, '{0,dc}', '"B"'));
  assert (select count(*) = 1 and min(dc) = 'B' from public.ffm_churn where year = 2026), 'nhập lại thì thay';

  ok := false;
  begin perform public.ffm_churn_import(2026, '[]'); exception when sqlstate 'PT422' then ok := true; end;
  assert ok, 'danh sách rỗng bị chặn, không xóa mất số cũ';
  raise notice 'FFM_CHURN_TEST_PASSED';
end $$;
rollback;
