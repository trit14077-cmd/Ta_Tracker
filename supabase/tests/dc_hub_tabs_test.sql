-- Test 0088: mục đã tắt thì DC không nhận được dữ liệu của mục đó; chỉ admin đổi được. Tự rollback.
\set ON_ERROR_STOP on
begin;
do $$
declare
  adm uuid := '00000000-0000-0000-0000-0000000000f0';
  ta  uuid := '00000000-0000-0000-0000-0000000000f1';
  dca uuid := '00000000-0000-0000-0000-0000000000f2';
  ha bigint; req bigint; hr bigint; rec bigint; v jsonb;
begin
  insert into auth.users (id) values (adm), (ta), (dca);
  insert into public.pics (code, name) values ('HR-DC8', 'HR-DC8') on conflict do nothing;
  insert into public.profiles (id, username, role, pic_code, active) values
    (adm, 'dct_admin', 'admin', null, true), (ta, 'dct_ta', 'pic', 'HR-DC8', true);
  insert into public.dc_hubs (code, name, subdomain, ffm_site, enabled) values ('QT', 'Kho Test T', 'qa-t', 'Site T', true) returning id into ha;
  insert into public.dc_accounts (user_id, hub_id, username) values (dca, ha, 'test.qat');
  insert into public.dc_staff (hub_id, emp_code, full_name, "position", rank, start_date, start_kind)
    values (ha, 'T001', 'Nhan Vien T', 'Picker', '6A', '2026-01-05', 'hire');
  insert into public.ffm_positions (year, dept, region, site, "position", pic, rank, ap, weeks)
    values (2026, 'Dept T', 'Vung T', 'Site T', 'Picker', '', '6A', 10, '{"10":{"request":10}}');
  insert into public.recruitment_records (candidate_code, pic, full_name, phone)
    values ('DCT1', 'HR-DC8', 'Ung Vien T', '0900000009') returning id into rec;

  execute 'set local role dc_viewer';
  perform set_config('request.jwt.claim.sub', dca::text, true);
  req := public.dc_request_add('{"position":"Picker","hc":2,"note":"ghi chu"}');
  v := public.dc_hub_view();
  assert v->'hub'->'hidden_tabs' = '[]'::jsonb, 'mặc định phải thấy hết';
  assert jsonb_array_length(v->'staff') = 1 and jsonb_array_length(v->'ffm'->'positions') = 1, 'mặc định thiếu dữ liệu';
  begin
    perform public.dc_hub_set_tabs(ha, '{}');
    raise exception 'DC tự đổi được mục được xem';
  exception when insufficient_privilege then null;
  end;
  begin
    perform app.dc_hub_view_all();
    raise exception 'DC gọi được hàm chưa lọc';
  exception when insufficient_privilege then null;
  end;
  execute 'reset role';

  perform set_config('request.jwt.claim.sub', ta::text, true);
  execute 'set local role authenticated';
  begin
    perform public.dc_hub_set_tabs(ha, array['ffm']);
    raise exception 'TA đổi được mục được xem';
  exception when insufficient_privilege or sqlstate 'PT403' then null;
  end;
  execute 'reset role';

  -- admin duyệt và gắn một ứng viên
  perform set_config('request.jwt.claim.sub', adm::text, true);
  execute 'set local role authenticated';
  perform public.dc_request_decide(req, true, '');
  execute 'reset role';
  select request_id into hr from public.dc_requests where id = req;
  insert into public.hiring_request_links (request_id, record_id) values (hr, rec);

  execute 'set local role authenticated';
  perform public.dc_hub_set_tabs(ha, array['ffm','interviews']);
  begin
    perform public.dc_hub_set_tabs(ha, array['bogus']);
    raise exception 'nhận tên mục sai';
  exception when sqlstate 'PT422' then null;
  end;
  execute 'reset role';

  perform set_config('request.jwt.claim.sub', dca::text, true);
  execute 'set local role dc_viewer';
  v := public.dc_hub_view();
  assert jsonb_array_length(v->'ffm'->'positions') = 0, 'tắt FFM mà vẫn có số';
  assert jsonb_array_length(v->'candidates') = 1 and v->'candidates'->0->>'name' = '', 'tắt Phỏng vấn mà vẫn lộ tên ứng viên';
  execute 'reset role';

  update public.dc_hubs set hidden_tabs = array['staff','inout','transfers','promotions','requests','interviews'] where id = ha;
  execute 'set local role dc_viewer';
  v := public.dc_hub_view();
  assert jsonb_array_length(v->'staff') = 0, 'tắt cả bốn mục nhân sự mà vẫn có nhân viên';
  assert jsonb_array_length(v->'requests') = 0 and jsonb_array_length(v->'candidates') = 0, 'tắt yêu cầu + phỏng vấn mà vẫn có dữ liệu';
  begin
    perform public.dc_request_add('{"position":"Picker","hc":1}');
    raise exception 'tắt Yêu cầu tuyển mà DC vẫn gửi được';
  exception when sqlstate 'PT403' then null;
  end;
  execute 'reset role';

  raise notice 'DC_HUB_TABS_TEST_PASSED';
end $$;
rollback;
