-- Task 20 (0063): report_loss_reasons / report_loss_reason_rows + danh mục lý do mới.
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/loss_reasons_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
-- thứ tự giữa các lý do cùng số phụ thuộc collation: so tập phần tử (@> hai chiều, cùng độ dài)
do $$
declare
  res jsonb;
  rows_ jsonb;
  t1 uuid := '00000000-0000-4000-8000-0000000063b1';
  t2 uuid := '00000000-0000-4000-8000-0000000063b2';
begin
  -- ---------- danh mục ----------
  if (select count(*) from public.dropdown_options where list_key = 'r1_sub_status' and active) <> 32 then
    raise exception 'r1_sub_status phải có 32 lý do đang dùng, có %', (select count(*) from public.dropdown_options where list_key = 'r1_sub_status' and active);
  end if;
  if (select count(*) from public.dropdown_options where list_key = 'ob_sub_status' and active) <> 30 then
    raise exception 'ob_sub_status phải có 30 lý do đang dùng';
  end if;
  if exists (select 1 from public.dropdown_options where list_key = 'r2_sub_status' and value = 'Xa nhà' and active) then
    raise exception 'tên cũ "Xa nhà" phải tắt';
  end if;
  if not exists (select 1 from public.dropdown_options where list_key = 'r2_status' and value = 'Noshow' and active)
     or exists (select 1 from public.dropdown_options where list_key = 'r2_status' and value = 'KIV' and active)
     or exists (select 1 from public.dropdown_options where list_key = 'ob_status' and value = 'Accepted' and active) then
    raise exception '0087: trạng thái R2 / OB chưa theo file';
  end if;
  if (select count(*) from public.dropdown_options where list_key = 'attrition_reason' and active) <> 25 then
    raise exception '0087: attrition_reason phải có 25 lý do';
  end if;
  if public.rr_loss_group('Đã đủ định biên') <> 'company' or public.rr_loss_group('Khoảng cách quá xa nơi ở') <> 'candidate'
     or public.rr_loss_group('Không đến PV / Hủy lịch (Không lý do chính đáng)') <> 'contact' or public.rr_loss_group('Lương') <> 'candidate' then
    raise exception '0087: rr_loss_group sai';
  end if;

  -- ---------- dữ liệu ----------
  update public.recruitment_records set is_archived = true where not is_archived;
  insert into auth.users (id) values (t1), (t2);
  insert into public.pics (code, name) values ('LR-P1', 'LR-P1'), ('LR-P2', 'LR-P2') on conflict do nothing;
  insert into public.profiles (id, username, role, pic_code, active) values
    (t1, 'lr_t1', 'pic', 'LR-P1', true), (t2, 'lr_t2', 'pic', 'LR-P2', true);
  insert into public.recruitment_records (candidate_code, pic, full_name, site,
      r1_date, r1_status, r1_sub_status, r2_date, r2_status, r2_sub_status, r2_note, ob_date, ob_status, ob_sub_status) values
    ('LR01', 'LR-P1', 'A', 'K1', '2026-10-01', 'Failed', 'Không đạt chuyên môn', null, '', '', '', null, '', ''),
    ('LR02', 'LR-P1', 'B', 'K1', '2026-10-02', 'Failed', '', null, '', '', '', null, '', ''),
    ('LR03', 'LR-P1', 'C', 'K2', '2026-10-03', 'Passed', '', '2026-10-05', 'Canceled', 'Lương', 'xin 12tr', null, '', ''),
    ('LR04', 'LR-P2', 'D', 'K1', '2026-10-03', 'Passed', '', '2026-10-06', 'Passed', '', '', '2026-10-10', 'Noshow', ''),
    ('LR05', 'LR-P2', 'E', 'K1', '2026-10-04', 'KIV', 'Lương', null, '', '', '', null, '', ''),            -- KIV: không tính
    ('LR06', 'LR-P2', 'F', 'K1', '2026-10-04', 'Không liên lạc được', '', null, '', '', '', null, '', ''),
    ('LR07', 'LR-P1', 'G', 'K1', '2026-08-01', 'Failed', 'Thái độ', null, '', '', '', null, '', ''),      -- ngoài kỳ
    ('LR08', 'LR-P1', 'H', 'K1', '2026-10-02', 'Passed', '', '2026-10-07', 'Failed', 'Không đạt chuyên môn', '', null, '', ''),
    ('LR09', 'LR-P1', 'I', 'K3', '2026-11-02', 'Passed', '', '2026-11-07', 'Noshow', 'Hủy lịch PV do sự cố bất khả kháng', '', null, '', '');

  res := public.report_loss_reasons('2026-10-01', '2026-10-31', '{}'::jsonb);
  if not (res @> '[["r1", "(Chưa ghi lý do)", 1], ["r1", "Không đạt chuyên môn", 1], ["r2", "Không đạt chuyên môn", 1], ["ob", "Không đến", 1], ["r1", "Không liên lạc được", 1], ["r2", "Lương", 1]]'::jsonb and '[["r1", "(Chưa ghi lý do)", 1], ["r1", "Không đạt chuyên môn", 1], ["r2", "Không đạt chuyên môn", 1], ["ob", "Không đến", 1], ["r1", "Không liên lạc được", 1], ["r2", "Lương", 1]]'::jsonb @> res and jsonb_array_length(res) = jsonb_array_length('[["r1", "(Chưa ghi lý do)", 1], ["r1", "Không đạt chuyên môn", 1], ["r2", "Không đạt chuyên môn", 1], ["ob", "Không đến", 1], ["r1", "Không liên lạc được", 1], ["r2", "Lương", 1]]'::jsonb)) then
    raise exception 'report_loss_reasons sai: %', res;
  end if;

  res := public.report_loss_reasons('2026-11-01', '2026-11-30', '{}'::jsonb);
  if res <> '[["r2", "Hủy lịch PV do sự cố bất khả kháng", 1]]'::jsonb then raise exception 'R2 Noshow phải tính là mất ứng viên: %', res; end if;
  if (select board_col || '/' || coalesce(board_sub, '') from public.v_records where candidate_code = 'LR09') <> 'r2/r2_canceled' then
    raise exception 'R2 Noshow phải nằm ở ô R2 (Canceled / Noshow)';
  end if;

  res := public.report_loss_reasons('2026-10-01', '2026-10-31', '{"site":"K2"}'::jsonb);
  if res <> '[["r2", "Lương", 1]]'::jsonb then raise exception 'lọc theo kho sai: %', res; end if;

  rows_ := public.report_loss_reason_rows('2026-10-01', '2026-10-31', '{}'::jsonb, 'Không đạt chuyên môn');
  if jsonb_array_length(rows_) <> 2 or rows_ -> 0 ->> 'code' <> 'LR08' or rows_ -> 0 ->> 'stage' <> 'r2' then
    raise exception 'report_loss_reason_rows sai: %', rows_;
  end if;
  rows_ := public.report_loss_reason_rows('2026-10-01', '2026-10-31', '{}'::jsonb, 'Lương');
  if rows_ -> 0 ->> 'note' <> 'xin 12tr' or rows_ -> 0 ->> 'status' <> 'Canceled' then
    raise exception 'danh sách phải kèm ghi chú: %', rows_;
  end if;

  -- RLS: TA chỉ thấy hồ sơ của PIC mình (security invoker)
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', t2::text, true);
  res := public.report_loss_reasons('2026-10-01', '2026-10-31', '{}'::jsonb);
  if not (res @> '[["ob", "Không đến", 1], ["r1", "Không liên lạc được", 1]]'::jsonb and '[["ob", "Không đến", 1], ["r1", "Không liên lạc được", 1]]'::jsonb @> res and jsonb_array_length(res) = jsonb_array_length('[["ob", "Không đến", 1], ["r1", "Không liên lạc được", 1]]'::jsonb)) then
    raise exception 'RLS: TA2 chỉ thấy hồ sơ của mình, có %', res;
  end if;
  rows_ := public.report_loss_reason_rows('2026-10-01', '2026-10-31', '{}'::jsonb, 'Không đạt chuyên môn');
  if jsonb_array_length(rows_) <> 0 then raise exception 'RLS: TA2 không được thấy hồ sơ TA1'; end if;
  execute 'reset role';

  raise notice 'LOSS_REASONS_TEST_PASSED';
end $$;
rollback;
