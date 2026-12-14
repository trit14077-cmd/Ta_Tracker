-- Test 0081: tài khoản DC chỉ xem được hub của mình và không đụng được gì khác. Tự rollback.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000d1'), ('00000000-0000-0000-0000-0000000000d2');
insert into public.dc_hubs (code, name, subdomain, enabled) values ('TA', 'DC A', 'dca', true), ('TB', 'DC B', 'dcb', true), ('TC', 'DC C', 'dcc', true);
insert into public.dc_accounts (user_id, hub_id, username) values
  ('00000000-0000-0000-0000-0000000000d1', (select id from public.dc_hubs where code = 'TA'), 'test.dca');
-- E1 làm ở A rồi chuyển sang B và nghỉ ở B; E2 chỉ ở C.
insert into public.dc_staff (hub_id, emp_code, full_name, "position", start_date, start_kind, end_date, end_kind)
  select id, 'E1', 'Test One', 'Picker', '2026-01-01', 'hire', '2026-02-01', 'transfer' from public.dc_hubs where code = 'TA';
insert into public.dc_staff (hub_id, emp_code, full_name, "position", start_date, start_kind, end_date, end_kind, end_reason, prev_id)
  select h.id, 'E1', 'Test One', 'Picker', '2026-02-01', 'transfer', '2026-03-01', 'resign', 'Thu nhập', s.id
    from public.dc_hubs h, public.dc_staff s where h.code = 'TB' and s.emp_code = 'E1';
insert into public.dc_staff (hub_id, emp_code, full_name, "position", start_date, start_kind)
  select id, 'E2', 'Test Two', 'Picker', '2026-01-01', 'hire' from public.dc_hubs where code = 'TC';

set local role dc_viewer;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);
do $$
declare v jsonb := public.dc_hub_view(); t text;
begin
  if v->'hub'->>'code' <> 'TA' then raise exception 'sai hub'; end if;
  if jsonb_array_length(v->'staff') <> 2 then raise exception 'sai số dòng: %', v->'staff'; end if;
  if v::text like '%Test Two%' or v::text like '%DC C%' then raise exception 'lộ dữ liệu DC khác'; end if;
  if v::text like '%Thu nhập%' then raise exception 'lộ lý do nghỉ ở DC khác'; end if;
  foreach t in array array['dc_staff', 'dc_hubs', 'dc_accounts', 'recruitment_records', 'profiles', 'pics', 'hiring_requests', 'ffm_positions'] loop
    begin
      execute format('select 1 from public.%I limit 1', t);
      raise exception 'dc_viewer đọc được %', t;
    exception when insufficient_privilege then null;
    end;
  end loop;
  begin
    perform public.dc_hub_save('{}'::jsonb);
    raise exception 'dc_viewer gọi được dc_hub_save';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Tài khoản chưa gán DC, bị khóa, hoặc hub tắt: từ chối.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d2"}', true);
do $$ begin perform public.dc_hub_view(); raise exception 'người lạ xem được'; exception when sqlstate 'PT403' then null; end $$;
reset role;
update public.dc_accounts set active = false where username = 'test.dca';
set local role dc_viewer;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1"}', true);
do $$ begin perform public.dc_hub_view(); raise exception 'tài khoản khóa xem được'; exception when sqlstate 'PT403' then null; end $$;
reset role;
update public.dc_accounts set active = true where username = 'test.dca';
update public.dc_hubs set enabled = false where code = 'TA';
set local role dc_viewer;
do $$ begin perform public.dc_hub_view(); raise exception 'hub tắt vẫn xem được'; exception when sqlstate 'PT403' then null; end $$;
reset role;
select 'DC_HUB_TEST_PASSED';
rollback;
