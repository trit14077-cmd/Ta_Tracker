-- Test 0082: DC gửi yêu cầu tuyển, admin duyệt, trang hub chỉ thấy dữ liệu của kho mình. Tự rollback.
\set ON_ERROR_STOP on
begin;
do $$
declare
  adm uuid := '00000000-0000-0000-0000-0000000000e0';
  ta  uuid := '00000000-0000-0000-0000-0000000000e1';
  dca uuid := '00000000-0000-0000-0000-0000000000e2';
  dcb uuid := '00000000-0000-0000-0000-0000000000e3';
  ha bigint; hb bigint; r1 bigint; r2 bigint; hr bigint; rec1 bigint; rec2 bigint; n int; v jsonb; bad text;
begin
  insert into auth.users (id) values (adm), (ta), (dca), (dcb);
  insert into public.pics (code, name) values ('HR-DC1', 'HR-DC1') on conflict do nothing;
  insert into public.profiles (id, username, role, pic_code, active) values
    (adm, 'dcq_admin', 'admin', null, true), (ta, 'dcq_ta', 'pic', 'HR-DC1', true);
  insert into public.dc_hubs (code, name, subdomain, ffm_site, enabled) values ('QA', 'Kho Test A', 'qa-a', 'Site A', true) returning id into ha;
  insert into public.dc_hubs (code, name, subdomain, ffm_site, enabled) values ('QB', 'Kho Test B', 'qa-b', 'Site B', true) returning id into hb;
  insert into public.dc_accounts (user_id, hub_id, username) values (dca, ha, 'test.qaa'), (dcb, hb, 'test.qab');
  insert into public.ffm_positions (year, dept, region, site, "position", pic, rank, ap, weeks) values
    (2026, 'Dept A', 'Vung A', 'Site A', 'Picker', 'PIC kin', '6A', 10, '{"10":{"request":10,"actual_end":8,"remark":"ghi chu kin"}}'),
    (2026, 'Dept B', 'Vung B', 'Site B', 'Picker', '', '6A', 5, '{}');
  insert into public.recruitment_records (candidate_code, pic, full_name, phone, r1_status, r1_date)
    values ('DCQ1', 'HR-DC1', 'Ung Vien Gan', '0900000001', 'Passed', '2026-07-02') returning id into rec1;
  insert into public.recruitment_records (candidate_code, pic, full_name, phone)
    values ('DCQ2', 'HR-DC1', 'Ung Vien Khong Gan', '0900000002') returning id into rec2;

  -- DC A gửi 2 yêu cầu; dữ liệu sai bị chặn
  execute 'set local role dc_viewer';
  perform set_config('request.jwt.claim.sub', dca::text, true);
  r1 := public.dc_request_add('{"position":"Picker","rank":"6a","hc":3,"need_by":"2099-01-31","note":"Ca đêm"}');
  r2 := public.dc_request_add('{"position":"Lái xe nâng","hc":1}');
  foreach bad in array array['{"position":"","hc":1}', '{"position":"X","hc":0}', '{"position":"X","hc":"a"}',
                             '{"position":"X","hc":1,"need_by":"2000-01-01"}', '{"position":"X","hc":1,"need_by":"abc"}'] loop
    begin
      perform public.dc_request_add(bad::jsonb);
      raise exception 'nhận dữ liệu sai: %', bad;
    exception when sqlstate 'PT422' then null;
    end;
  end loop;
  begin
    perform public.dc_request_decide(r1, true, '');
    raise exception 'DC tự duyệt được';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.dc_requests;
    raise exception 'DC đọc thẳng được bảng';
  exception when insufficient_privilege then null;
  end;

  -- DC B không thấy, không rút được yêu cầu của A
  perform set_config('request.jwt.claim.sub', dcb::text, true);
  begin
    perform public.dc_request_withdraw(r2);
    raise exception 'DC B rút được yêu cầu của A';
  exception when sqlstate 'PT404' then null;
  end;
  assert jsonb_array_length(public.dc_hub_view()->'requests') = 0, 'DC B thấy yêu cầu của A';
  execute 'reset role';

  -- TA thường không duyệt được
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', ta::text, true);
  begin
    perform public.dc_request_decide(r1, true, '');
    raise exception 'TA duyệt được';
  exception when sqlstate 'PT403' or insufficient_privilege then null;
  end;
  select count(*) into n from public.dc_requests;
  assert n = 0, 'TA đọc được dc_requests';

  -- Admin duyệt r1; từ chối r2 bắt buộc có lý do
  perform set_config('request.jwt.claim.sub', adm::text, true);
  begin
    perform public.dc_request_decide(r2, false, '');
    raise exception 'từ chối không lý do';
  exception when sqlstate 'PT422' then null;
  end;
  perform public.dc_request_decide(r2, false, 'Đủ người');
  hr := public.dc_request_decide(r1, true, '');
  assert (select site = 'Kho Test A' and dept = 'Dept A' and region = 'Vung A' and hc = 3 and rank = '6A'
            from public.hiring_requests where id = hr), 'dòng yêu cầu sinh ra sai';
  begin
    perform public.dc_request_decide(r1, true, '');
    raise exception 'duyệt hai lần';
  exception when sqlstate 'PT422' then null;
  end;

  -- TA gắn một hồ sơ vào yêu cầu
  perform set_config('request.jwt.claim.sub', ta::text, true);
  perform public.hiring_request_link(hr, array[rec1]);
  execute 'reset role';

  execute 'set local role dc_viewer';
  perform set_config('request.jwt.claim.sub', dca::text, true);
  v := public.dc_hub_view();
  assert jsonb_array_length(v->'requests') = 2, 'DC A thiếu yêu cầu';
  assert jsonb_array_length(v->'candidates') = 1 and v->'candidates'->0->>'name' = 'Ung Vien Gan', 'sai ứng viên: ' || (v->'candidates')::text;
  assert v::text not like '%0900000001%' and v::text not like '%DCQ1%', 'lộ SĐT / mã ứng viên';
  assert v::text not like '%Khong Gan%', 'lộ ứng viên chưa gắn';
  assert jsonb_array_length(v->'ffm'->'positions') = 1 and v->'ffm'->'positions'->0->>'dept' = 'Dept A', 'sai FFM';
  assert v::text not like '%ghi chu kin%' and v::text not like '%PIC kin%', 'lộ remark / PIC';
  perform set_config('request.jwt.claim.sub', dcb::text, true);
  v := public.dc_hub_view();
  assert jsonb_array_length(v->'candidates') = 0, 'DC B thấy ứng viên của A';
  execute 'reset role';

  -- Dán "thay toàn bộ" không xóa yêu cầu từ DC; admin xóa tay thì DC thấy "đã hủy"
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', adm::text, true);
  perform public.hiring_request_import('[{"position":"Y","request_date":"2026-07-01"}]'::jsonb, true);
  assert exists (select 1 from public.hiring_requests where id = hr), 'import thay toàn bộ xóa mất yêu cầu DC';
  delete from public.hiring_requests where id = hr;
  execute 'reset role';
  execute 'set local role dc_viewer';
  perform set_config('request.jwt.claim.sub', dca::text, true);
  v := public.dc_hub_view();
  assert (select x->>'state' from jsonb_array_elements(v->'requests') x where (x->>'id')::bigint = r1) = 'canceled', 'xóa rồi phải là canceled';
  assert jsonb_array_length(v->'candidates') = 0, 'xóa yêu cầu rồi vẫn thấy ứng viên';
  execute 'reset role';
end $$;
select 'DC_REQUESTS_TEST_PASSED';
rollback;
