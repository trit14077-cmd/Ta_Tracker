-- Task 29 (0067): lưu bộ lọc – user_preferences.filters (riêng, tối đa 10), bộ lọc dùng chung (saved_views, chỉ Admin ghi),
-- view_delete không chặn bộ lọc dùng chung cuối cùng, list_candidates lọc nhóm lý do mất ứng viên / không tuyển lại.
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/saved_filters_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  c int := 0;
  td date := public.rr_today();
  a  uuid := '00000000-0000-4000-8000-0000000067a0';
  t1 uuid := '00000000-0000-4000-8000-0000000067b1';
  t2 uuid := '00000000-0000-4000-8000-0000000067b2';
  j jsonb;
  vid bigint;
  ok boolean;
  codes jsonb;
begin
  update public.recruitment_records set is_archived = true where not is_archived;
  insert into auth.users (id) values (a), (t1), (t2);
  insert into public.pics (code, name) values ('SF-P1', 'SF-P1'), ('SF-P2', 'SF-P2') on conflict do nothing;
  insert into public.profiles (id, username, role, pic_code, active) values
    (a, 'sf_admin', 'admin', null, true), (t1, 'sf_t1', 'pic', 'SF-P1', true), (t2, 'sf_t2', 'pic', 'SF-P2', true);

  insert into public.recruitment_records (candidate_code, pic, phone, r1_status, r1_sub_status, r1_date) values
    ('SF01', 'SF-P1', '0911000001', 'Failed', 'Thái độ', td - 5),              -- company
    ('SF02', 'SF-P1', '0911000002', 'Failed', '', td - 5),                     -- other (chưa ghi lý do)
    ('SF03', 'SF-P1', '0911000003', 'Không liên lạc được', '', td - 5),        -- contact
    ('SF04', 'SF-P1', '0911000004', 'Pending', '', td - 1),                    -- không mất
    ('SF06', 'SF-P2', '0911000006', 'Failed', 'Thái độ', td - 5);              -- company, PIC khác
  insert into public.recruitment_records (candidate_code, pic, phone, r1_status, r2_status, r2_sub_status, r2_date) values
    ('SF05', 'SF-P1', '0911000005', 'Passed', 'Canceled', 'Lương', td - 3);    -- candidate
  -- danh sách không tuyển lại: SF04 (SĐT, đang hiệu lực), SF05 (đã gỡ => không tính), SF06 (hiệu lực, nhưng PIC khác)
  insert into public.do_not_rehire (phone, reason_group, note, status) values
    ('911000004', 'Khác', 'test', 'active'), ('911000005', 'Khác', 'test', 'removed'), ('911000006', 'Khác', 'test', 'active');

  execute 'set local role authenticated';

  -- ---------- TA1 ----------
  perform set_config('request.jwt.claim.sub', t1::text, true);
  j := public.list_candidates(p_filters => '{"loss":"company"}');
  assert (j ->> 'total')::int = 1 and j -> 'items' -> 0 ->> 'candidate_code' = 'SF01', 'loss=company – ' || (j ->> 'total'); c := c + 1;
  j := public.list_candidates(p_filters => '{"loss":"candidate"}');
  assert (j ->> 'total')::int = 1 and j -> 'items' -> 0 ->> 'candidate_code' = 'SF05', 'loss=candidate (R2 Canceled)'; c := c + 1;
  j := public.list_candidates(p_filters => '{"loss":"contact"}');
  assert (j ->> 'total')::int = 1 and j -> 'items' -> 0 ->> 'candidate_code' = 'SF03', 'loss=contact'; c := c + 1;
  j := public.list_candidates(p_filters => '{"loss":"other"}');
  assert (j ->> 'total')::int = 1 and j -> 'items' -> 0 ->> 'candidate_code' = 'SF02', 'loss=other'; c := c + 1;
  j := public.list_candidates(p_filters => '{"loss":"xyz"}');
  assert (j ->> 'total')::int = 6 - 1, 'loss lạ bị bỏ qua (TA1 thấy 5)'; c := c + 1;
  j := public.list_candidates(p_filters => '{"rehire":"1"}');
  assert (j ->> 'total')::int = 1 and j -> 'items' -> 0 ->> 'candidate_code' = 'SF04', 'rehire: chỉ SF04 – ' || (j ->> 'total'); c := c + 1;
  assert public.rr_rehire_ids() = array[(select id from public.recruitment_records where candidate_code = 'SF04')],
    'rr_rehire_ids chỉ trả hồ sơ TA xem được'; c := c + 1;
  j := public.list_candidates(p_filters => '{"rehire":"1","loss":"company"}');
  assert (j ->> 'total')::int = 0, 'ghép 2 ô lọc'; c := c + 1;

  -- bộ lọc riêng: tối đa 10, chỉ dòng của mình
  insert into public.user_preferences (filters)
    values ('{"items":[{"id":"x1","name":"R1 Pending","filters":{"r1_status":"Pending"},"sortBy":"id","sortDir":"desc"}],"default":"p:x1"}');
  assert (select filters -> 'items' -> 0 ->> 'name' from public.user_preferences) = 'R1 Pending', 'lưu bộ lọc riêng'; c := c + 1;
  begin
    update public.user_preferences set filters = jsonb_build_object('items', (select jsonb_agg(jsonb_build_object('id', g)) from generate_series(1, 11) g));
    ok := false;
  exception when check_violation then ok := true;
  end;
  assert ok, 'quá 10 bộ lọc bị chặn'; c := c + 1;
  -- tạo bộ lọc dùng chung: TA bị chặn
  begin
    perform public.view_save(null, '{"name":"sf_shared_ta","config":{"kind":"candidate_filter","filters":{}}}');
    ok := false;
  exception when others then ok := true;
  end;
  assert ok, 'TA không tạo được bộ lọc dùng chung'; c := c + 1;

  -- ---------- Admin ----------
  perform set_config('request.jwt.claim.sub', a::text, true);
  j := public.view_save(null, '{"name":"sf_shared","config":{"kind":"candidate_filter","filters":{"r2_status":"Passed"},"sortBy":"r2_date","sortDir":"asc"}}');
  vid := (j ->> 'id')::bigint;
  j := public.list_candidates(p_filters => '{"rehire":"1"}');
  assert (j ->> 'total')::int = 2, 'Admin: rehire thấy SF04 + SF06'; c := c + 1;

  -- ---------- TA2 đọc được, không sửa được ----------
  perform set_config('request.jwt.claim.sub', t2::text, true);
  assert exists (select 1 from public.saved_views where id = vid and config ->> 'kind' = 'candidate_filter'), 'TA đọc bộ lọc dùng chung'; c := c + 1;
  update public.saved_views set name = 'hack' where id = vid;
  assert (select name from public.saved_views where id = vid) = 'sf_shared', 'TA không sửa được'; c := c + 1;
  assert not exists (select 1 from public.user_preferences), 'TA2 không thấy bộ lọc riêng của TA1'; c := c + 1;

  -- ---------- Admin xóa: bộ lọc dùng chung xóa được dù là view cuối; view hệ cũ cuối cùng vẫn được giữ ----------
  perform set_config('request.jwt.claim.sub', a::text, true);
  execute 'reset role';
  delete from public.saved_views where id <> vid;
  insert into public.saved_views (name, config) values ('sf_legacy', '{"filters":{}}');
  execute 'set local role authenticated';
  perform public.view_delete(vid);
  assert not exists (select 1 from public.saved_views where id = vid), 'xóa bộ lọc dùng chung'; c := c + 1;
  begin
    perform public.view_delete((select id from public.saved_views where name = 'sf_legacy'));
    ok := false;
  exception when others then ok := sqlerrm = 'LAST_VIEW';
  end;
  assert ok, 'view hệ cũ cuối cùng vẫn bị giữ'; c := c + 1;

  raise notice 'SAVED_FILTERS_TEST_PASSED (% assertions)', c;
end $$;
rollback;
