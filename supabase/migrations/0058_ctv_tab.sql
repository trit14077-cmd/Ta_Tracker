-- 0058_ctv_tab (task 18): tab CTV. Dùng lại bảng CTV của Bonus Freelancer (0049) làm danh sách duy nhất, không tạo bảng thứ hai.
--  - bonus_freelancers thêm: pic (TA phụ trách), ngân hàng, số tài khoản, mã số thuế.
--  - Phân quyền: admin thấy / sửa tất cả. TA chỉ thấy và sửa CTV có pic = PIC của mình (CTV mới do TA tạo tự gán pic của TA đó).
--    TA cũng đọc được bonus_freelancer_records của CTV mình (để xem hiệu quả). Ghi hồ sơ → CTV (popup ở form hồ sơ) làm ở bước sau.
--  - ctv_files: hồ sơ đính kèm (hợp đồng, CCCD...) – bucket riêng tư "ctv-docs", đường dẫn <id CTV>/<tên>. Admin và TA phụ trách tải lên / xóa.
--  - ctv_payments: ghi nhận trả tiền theo kỳ (đã trả / chưa trả, ngày trả, ghi chú). Chỉ admin ghi; TA phụ trách chỉ đọc.
-- Quy tắc tính tiền vẫn ở Bonus Freelancer (0049), migration này không đổi.

alter table public.bonus_freelancers
  add column pic          text not null default '' check (length(pic) <= 50),
  add column bank_name    text not null default '' check (length(bank_name) <= 100),
  add column bank_account text not null default '' check (length(bank_account) <= 50),
  add column tax_code     text not null default '' check (length(tax_code) <= 30);
create index bonus_freelancers_pic_idx on public.bonus_freelancers (pic);

-- ---------------------------------------------------------------- quyền
create or replace function app.can_manage_ctv(p_id bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select app.is_admin() or exists (
    select 1 from public.bonus_freelancers f
     where f.id = p_id and f.pic <> '' and f.pic = app.my_pic())
$$;
revoke all on function app.can_manage_ctv(bigint) from public, anon;
grant execute on function app.can_manage_ctv(bigint) to authenticated;

drop policy bonus_freelancers_read on public.bonus_freelancers;
create policy bonus_freelancers_read on public.bonus_freelancers for select to authenticated
  using ((select app.is_admin()) or (pic <> '' and pic = (select app.my_pic())));

drop policy bonus_freelancer_records_read on public.bonus_freelancer_records;
create policy bonus_freelancer_records_read on public.bonus_freelancer_records for select to authenticated
  using ((select app.is_admin()) or (freelancer_id is not null and app.can_manage_ctv(freelancer_id)));

-- ---------------------------------------------------------------- ctv_save
-- p: {id?, name?, phone?, region?, note?, active?, bank_name?, bank_account?, tax_code?, pic?}; không có id = tạo mới; khóa thiếu = giữ giá trị cũ.
-- TA: chỉ tạo / sửa CTV của mình, pic luôn là PIC của TA (bỏ qua pic gửi lên). Admin: đặt pic tùy ý (trống hoặc mã trong bảng pics).
create or replace function public.ctv_save(p jsonb)
returns public.bonus_freelancers
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles;
  o public.bonus_freelancers;
  n public.bonus_freelancers;
begin
  select * into v_actor from public.profiles where id = auth.uid() and active;
  if v_actor.id is null or v_actor.role not in ('admin', 'pic') or (v_actor.role = 'pic' and coalesce(v_actor.pic_code, '') = '') then
    raise exception 'FORBIDDEN' using errcode = 'PT403', detail = 'Chỉ Admin hoặc TA được thực hiện thao tác này.';
  end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'body'; end if;
  if p ? 'active' and jsonb_typeof(p -> 'active') <> 'boolean' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'active'; end if;
  if p ? 'id' and jsonb_typeof(p -> 'id') <> 'null' then
    if jsonb_typeof(p -> 'id') <> 'number' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'id'; end if;
    select * into o from public.bonus_freelancers where id = (p ->> 'id')::bigint for update;
    if o.id is null then raise exception 'NOT_FOUND' using errcode = 'PT404'; end if;
    if v_actor.role = 'pic' and o.pic is distinct from v_actor.pic_code then
      raise exception 'FORBIDDEN' using errcode = 'PT403', detail = 'CTV không thuộc TA này.';
    end if;
  end if;

  n.name := btrim(coalesce(p ->> 'name', o.name, ''));
  n.phone := btrim(coalesce(p ->> 'phone', o.phone, ''));
  n.region := btrim(coalesce(p ->> 'region', o.region, ''));
  n.note := btrim(coalesce(p ->> 'note', o.note, ''));
  n.active := coalesce((p ->> 'active')::boolean, o.active, true);
  n.bank_name := btrim(coalesce(p ->> 'bank_name', o.bank_name, ''));
  n.bank_account := btrim(coalesce(p ->> 'bank_account', o.bank_account, ''));
  n.tax_code := btrim(coalesce(p ->> 'tax_code', o.tax_code, ''));
  n.pic := case when v_actor.role = 'pic' then v_actor.pic_code else btrim(coalesce(p ->> 'pic', o.pic, '')) end;
  if length(n.name) not between 1 and 200 then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'name'; end if;
  if n.region not in ('', 'North', 'South') then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'region'; end if;
  if length(n.phone) > 30 or length(n.note) > 500 or length(n.bank_name) > 100 or length(n.bank_account) > 50 or length(n.tax_code) > 30 then
    raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'length';
  end if;
  if n.pic <> '' and not exists (select 1 from public.pics x where x.code = n.pic) then
    raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'pic';
  end if;
  if exists (select 1 from public.bonus_freelancers x
              where lower(btrim(x.name)) = lower(n.name) and x.phone = n.phone and x.id is distinct from o.id) then
    raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'duplicate';
  end if;

  if o.id is null then
    insert into public.bonus_freelancers (name, phone, region, note, active, pic, bank_name, bank_account, tax_code, updated_at, updated_by)
    values (n.name, n.phone, n.region, n.note, n.active, n.pic, n.bank_name, n.bank_account, n.tax_code, now(), v_actor.id) returning * into n;
  else
    update public.bonus_freelancers set name = n.name, phone = n.phone, region = n.region, note = n.note, active = n.active,
           pic = n.pic, bank_name = n.bank_name, bank_account = n.bank_account, tax_code = n.tax_code,
           updated_at = now(), updated_by = v_actor.id
     where id = o.id returning * into n;
  end if;

  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (v_actor.id, v_actor.username, v_actor.role, 'CTV_SAVE', null, '',
          jsonb_build_object('old', coalesce(to_jsonb(o), '{}'::jsonb) - 'updated_at' - 'updated_by' - 'bank_account',
                             'new', to_jsonb(n) - 'updated_at' - 'updated_by' - 'bank_account'));
  return n;
end $$;

-- ---------------------------------------------------------------- ctv_files
create table public.ctv_files (
  id            bigint generated always as identity primary key,
  freelancer_id bigint not null references public.bonus_freelancers (id) on delete cascade,
  name          text not null check (length(btrim(name)) > 0),
  path          text not null unique check (length(path) > 0),
  size          bigint not null default 0 check (size >= 0),
  mime          text not null default '',
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now()
);
create index ctv_files_fl on public.ctv_files (freelancer_id, id);

alter table public.ctv_files enable row level security;
create policy ctv_files_read on public.ctv_files for select to authenticated using (app.can_manage_ctv(freelancer_id));
create policy ctv_files_write on public.ctv_files for all to authenticated
  using (app.can_manage_ctv(freelancer_id)) with check (app.can_manage_ctv(freelancer_id));
revoke all on public.ctv_files from anon, authenticated;
grant select, insert, update, delete on public.ctv_files to authenticated;
grant all on public.ctv_files to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ctv-docs', 'ctv-docs', false, 10485760,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv', 'text/plain', 'image/png', 'image/jpeg'
  ]
)
on conflict (id) do nothing;

-- Thư mục đầu của đường dẫn là id CTV; không phải số thì coi như không có quyền (null → chỉ admin).
create policy ctv_docs_read on storage.objects for select to authenticated
  using (bucket_id = 'ctv-docs' and app.can_manage_ctv(case when (storage.foldername(name))[1] ~ '^[0-9]{1,18}$' then ((storage.foldername(name))[1])::bigint end));
create policy ctv_docs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'ctv-docs' and app.can_manage_ctv(case when (storage.foldername(name))[1] ~ '^[0-9]{1,18}$' then ((storage.foldername(name))[1])::bigint end));
create policy ctv_docs_update on storage.objects for update to authenticated
  using (bucket_id = 'ctv-docs' and app.can_manage_ctv(case when (storage.foldername(name))[1] ~ '^[0-9]{1,18}$' then ((storage.foldername(name))[1])::bigint end))
  with check (bucket_id = 'ctv-docs' and app.can_manage_ctv(case when (storage.foldername(name))[1] ~ '^[0-9]{1,18}$' then ((storage.foldername(name))[1])::bigint end));
create policy ctv_docs_delete on storage.objects for delete to authenticated
  using (bucket_id = 'ctv-docs' and app.can_manage_ctv(case when (storage.foldername(name))[1] ~ '^[0-9]{1,18}$' then ((storage.foldername(name))[1])::bigint end));

-- ---------------------------------------------------------------- ctv_payments
create table public.ctv_payments (
  id            bigint generated always as identity primary key,
  freelancer_id bigint not null references public.bonus_freelancers (id) on delete cascade,
  period_key    text not null check (period_key ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  amount        bigint not null default 0 check (amount >= 0),
  paid          boolean not null default false,
  paid_date     date,
  note          text not null default '' check (length(note) <= 500),
  updated_at    timestamptz not null default now(),
  updated_by    uuid references public.profiles (id),
  unique (freelancer_id, period_key),
  constraint ctv_paid_date check (paid or paid_date is null)
);

alter table public.ctv_payments enable row level security;
create policy ctv_payments_read on public.ctv_payments for select to authenticated using (app.can_manage_ctv(freelancer_id));
revoke all on public.ctv_payments from anon, authenticated;
grant select on public.ctv_payments to authenticated;
grant all on public.ctv_payments to service_role;

-- p: {amount?, paid?, paid_date?, note?}; một dòng cho mỗi (CTV, kỳ). Chỉ admin.
create or replace function public.ctv_payment_save(p_freelancer_id bigint, p_period_key text, p jsonb)
returns public.ctv_payments
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := app.require_admin();
  o public.ctv_payments;
  n public.ctv_payments;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'body'; end if;
  if p_period_key is null or p_period_key !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'period_key'; end if;
  if not exists (select 1 from public.bonus_freelancers where id = p_freelancer_id) then raise exception 'NOT_FOUND' using errcode = 'PT404'; end if;
  if p ? 'paid' and jsonb_typeof(p -> 'paid') <> 'boolean' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'paid'; end if;
  if p ? 'amount' and jsonb_typeof(p -> 'amount') <> 'number' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'amount'; end if;
  select * into o from public.ctv_payments where freelancer_id = p_freelancer_id and period_key = p_period_key for update;

  n.freelancer_id := p_freelancer_id;
  n.period_key := p_period_key;
  n.amount := coalesce(round((p ->> 'amount')::numeric)::bigint, o.amount, 0);
  n.paid := coalesce((p ->> 'paid')::boolean, o.paid, false);
  n.paid_date := case when not n.paid then null
                      when p ? 'paid_date' then nullif(p ->> 'paid_date', '')::date
                      else coalesce(o.paid_date, current_date) end;
  n.note := btrim(coalesce(p ->> 'note', o.note, ''));
  if n.amount < 0 then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'amount'; end if;
  if length(n.note) > 500 then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'note'; end if;

  insert into public.ctv_payments as c (freelancer_id, period_key, amount, paid, paid_date, note, updated_at, updated_by)
  values (n.freelancer_id, n.period_key, n.amount, n.paid, n.paid_date, n.note, now(), v_actor.id)
  on conflict (freelancer_id, period_key) do update set
    amount = excluded.amount, paid = excluded.paid, paid_date = excluded.paid_date, note = excluded.note,
    updated_at = now(), updated_by = v_actor.id
  returning * into n;

  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (v_actor.id, v_actor.username, v_actor.role, 'CTV_PAYMENT', null, '',
          jsonb_build_object('old', coalesce(to_jsonb(o), '{}'::jsonb) - 'updated_at' - 'updated_by',
                             'new', to_jsonb(n) - 'updated_at' - 'updated_by'));
  return n;
end $$;

revoke all on function public.ctv_save(jsonb) from public, anon;
revoke all on function public.ctv_payment_save(bigint, text, jsonb) from public, anon;
grant execute on function public.ctv_save(jsonb) to authenticated, service_role;
grant execute on function public.ctv_payment_save(bigint, text, jsonb) to authenticated, service_role;
