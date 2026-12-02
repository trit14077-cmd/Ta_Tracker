-- Tab CTV (0058): TA chỉ thấy / sửa CTV của mình, admin thấy tất cả, ghi trả tiền chỉ admin, file hồ sơ theo quyền CTV.
-- Chạy:  psql -v ON_ERROR_STOP=1 -f supabase/tests/ctv_test.sql   (1 giao dịch, ROLLBACK ở cuối)
begin;
do $$
declare
  c int := 0;
  a  uuid := '00000000-0000-4000-8000-0000000058a0';
  t1 uuid := '00000000-0000-4000-8000-0000000058b1';
  t2 uuid := '00000000-0000-4000-8000-0000000058b2';
  f1 public.bonus_freelancers;
  f2 public.bonus_freelancers;
  f3 public.bonus_freelancers;
  pay public.ctv_payments;
  n int;
begin
  insert into auth.users (id) values (a), (t1), (t2);
  insert into public.pics (code, name) values ('CTV-P1', 'CTV-P1'), ('CTV-P2', 'CTV-P2') on conflict do nothing;
  insert into public.profiles (id, username, role, pic_code, active) values
    (a, 'ctv_admin', 'admin', null, true), (t1, 'ctv_t1', 'pic', 'CTV-P1', true), (t2, 'ctv_t2', 'pic', 'CTV-P2', true);

  -- ---------- TA 1 tạo CTV: pic luôn là PIC của TA (bỏ qua pic gửi lên) ----------
  execute 'set local role authenticated';
  perform set_config('request.jwt.claim.sub', t1::text, true);
  f1 := public.ctv_save('{"name":"CTV Một","phone":"0911","pic":"CTV-P2","bank_name":"VCB","bank_account":"123456789"}');
  assert f1.id is not null and f1.pic = 'CTV-P1' and f1.bank_name = 'VCB', 'TA tạo CTV, pic bị ép về PIC của TA: ' || f1.pic; c := c + 1;
  f1 := public.ctv_save(jsonb_build_object('id', f1.id, 'note', 'ghi chú', 'pic', 'CTV-P2'));
  assert f1.pic = 'CTV-P1' and f1.note = 'ghi chú' and f1.bank_account = '123456789', 'TA sửa một phần, không đổi pic'; c := c + 1;
  begin
    perform public.ctv_save('{"name":"  "}');
    assert false, 'tên trống';
  exception when others then assert sqlerrm = 'INVALID_INPUT', 'tên trống: ' || sqlerrm; c := c + 1;
  end;
  begin
    perform public.ctv_save('{"name":"ctv một","phone":"0911"}');
    assert false, 'trùng';
  exception when others then assert sqlerrm = 'INVALID_INPUT', 'trùng tên + SĐT: ' || sqlerrm; c := c + 1;
  end;

  -- ---------- TA 2 không thấy / không sửa CTV của TA 1 ----------
  perform set_config('request.jwt.claim.sub', t2::text, true);
  select count(*) into n from public.bonus_freelancers;
  assert n = 0, 'TA 2 không thấy CTV của TA 1: ' || n; c := c + 1;
  begin
    perform public.ctv_save(jsonb_build_object('id', f1.id, 'note', 'hack'));
    assert false, 'TA 2 sửa CTV người khác';
  exception when others then assert sqlerrm = 'FORBIDDEN', 'TA 2 sửa: ' || sqlerrm; c := c + 1;
  end;
  begin
    insert into public.ctv_files (freelancer_id, name, path) values (f1.id, 'x.pdf', f1.id || '/zz-x.pdf');
    assert false, 'TA 2 thêm file';
  exception when others then assert sqlstate = '42501', 'TA 2 thêm file: ' || sqlerrm; c := c + 1;
  end;
  f2 := public.ctv_save('{"name":"CTV Hai"}');
  assert f2.pic = 'CTV-P2', 'TA 2 tạo CTV của mình'; c := c + 1;

  -- ---------- TA 1: file + trả tiền ----------
  perform set_config('request.jwt.claim.sub', t1::text, true);
  insert into public.ctv_files (freelancer_id, name, path, size, mime) values (f1.id, 'hd.pdf', f1.id || '/aa-hd.pdf', 10, 'application/pdf');
  select count(*) into n from public.ctv_files;
  assert n = 1, 'TA 1 thấy file của CTV mình: ' || n; c := c + 1;
  begin
    perform public.ctv_payment_save(f1.id, '2026-11', '{"amount":700000,"paid":true}');
    assert false, 'TA ghi trả tiền';
  exception when others then assert sqlerrm = 'FORBIDDEN', 'TA ghi trả tiền: ' || sqlerrm; c := c + 1;
  end;

  -- ---------- admin ----------
  perform set_config('request.jwt.claim.sub', a::text, true);
  select count(*) into n from public.bonus_freelancers where id in (f1.id, f2.id);
  assert n = 2, 'admin thấy mọi CTV: ' || n; c := c + 1;
  f3 := public.ctv_save(jsonb_build_object('id', f2.id, 'pic', 'CTV-P1'));
  assert f3.pic = 'CTV-P1', 'admin đổi TA phụ trách'; c := c + 1;
  begin
    perform public.ctv_save(jsonb_build_object('id', f2.id, 'pic', 'KHONG-CO'));
    assert false, 'pic lạ';
  exception when others then assert sqlerrm = 'INVALID_INPUT', 'pic lạ: ' || sqlerrm; c := c + 1;
  end;
  pay := public.ctv_payment_save(f1.id, '2026-11', '{"amount":630000,"paid":true,"paid_date":"2026-12-01","note":"CK"}');
  assert pay.paid and pay.amount = 630000 and pay.paid_date = '2026-12-01', 'ghi đã trả'; c := c + 1;
  pay := public.ctv_payment_save(f1.id, '2026-11', '{"paid":false}');
  assert not pay.paid and pay.paid_date is null and pay.amount = 630000 and pay.note = 'CK', 'bỏ đã trả: xóa ngày, giữ số tiền + ghi chú'; c := c + 1;
  begin
    perform public.ctv_payment_save(f1.id, '2026-13', '{}');
    assert false, 'kỳ sai';
  exception when others then assert sqlerrm = 'INVALID_INPUT', 'kỳ sai: ' || sqlerrm; c := c + 1;
  end;

  -- ---------- TA 1 đọc khoản trả của CTV mình, TA 2 (CTV đã chuyển sang TA 1) không thấy ----------
  perform set_config('request.jwt.claim.sub', t1::text, true);
  select count(*) into n from public.ctv_payments;
  assert n = 1, 'TA 1 thấy khoản trả của CTV mình: ' || n; c := c + 1;
  perform set_config('request.jwt.claim.sub', t2::text, true);
  select count(*) into n from public.ctv_payments;
  assert n = 0, 'TA 2 không thấy khoản trả: ' || n; c := c + 1;

  execute 'reset role';
  assert (select count(*) from public.audit_logs where action = 'CTV_SAVE') >= 4
     and (select count(*) from public.audit_logs where action = 'CTV_PAYMENT') >= 2, 'nhật ký'; c := c + 1;
  assert not exists (select 1 from public.audit_logs where action = 'CTV_SAVE' and changes::text like '%123456789%'), 'nhật ký không chứa số tài khoản'; c := c + 1;
  raise notice 'CTV_TEST_PASSED: % check đạt', c;
end $$;
rollback;
