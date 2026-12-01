-- 0053_hiring_operation (task 17, tab "Hiring Operation"): nơi lưu JD và điều kiện từng vị trí theo site.
-- Nguồn: sheet "Hiring Operation" (A:W). Mỗi dòng = 1 vị trí tại 1 site: địa chỉ, link JD, ranking, mức lương, phụ cấp,
-- thời gian làm việc, BHXH, tăng ca, quy trình phỏng vấn, yêu cầu, title SAP/WD, chính sách Referral / Sign-on.
-- Dữ liệu KHÔNG seed trong SQL: admin dán từ Google Sheets bằng màn hình (hàm hiring_operation_import).
-- Quyền như 0052: mọi tài khoản đăng nhập được xem, chỉ admin sửa.

create table public.hiring_operation (
  id bigint generated always as identity primary key,
  dept text not null default '',
  region text not null default '',
  site text not null default '',
  address text not null default '',
  map_link text not null default '',
  position text not null check (length(btrim(position)) > 0),
  jd_link text not null default '',
  ranking text not null default '',
  peer_salary text not null default '',
  salary text not null default '',
  lcb text not null default '',
  meal_allowance text not null default '',
  attraction_allowance text not null default '',
  seniority_allowance text not null default '',
  work_time text not null default '',
  insurance text not null default '',
  overtime text not null default '',
  interview_process text not null default '',
  requirements text not null default '',
  title_sap text not null default '',
  referral text not null default '',
  signon text not null default '',
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
create index hiring_operation_lookup on public.hiring_operation (site, position);
create trigger hiring_operation_touch before update on public.hiring_operation
  for each row execute function public.tg_interview_touch();

alter table public.hiring_operation enable row level security;
create policy ho_read on public.hiring_operation for select to authenticated using (true);
create policy ho_admin on public.hiring_operation for all to authenticated
  using ((select app.is_admin())) with check ((select app.is_admin()));
revoke all on public.hiring_operation from anon, authenticated;
grant select, insert, update, delete on public.hiring_operation to authenticated;
grant all on public.hiring_operation to service_role;

-- Nhập hàng loạt, một giao dịch. p_replace = true: xóa hết rồi nạp lại. Trả về số dòng đã nạp.
create or replace function public.hiring_operation_import(p_rows jsonb, p_replace boolean default false)
returns int language plpgsql set search_path = '' as $$
declare n int;
begin
  if not (select app.is_admin()) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'p_rows must be a JSON array' using errcode = 'P0001';
  end if;
  if p_replace then
    delete from public.hiring_operation where true;
  end if;
  insert into public.hiring_operation
    (dept, region, site, address, map_link, position, jd_link, ranking, peer_salary, salary, lcb, meal_allowance,
     attraction_allowance, seniority_allowance, work_time, insurance, overtime, interview_process, requirements,
     title_sap, referral, signon)
  select btrim(coalesce(x->>'dept', '')), btrim(coalesce(x->>'region', '')), btrim(coalesce(x->>'site', '')),
         btrim(coalesce(x->>'address', '')), btrim(coalesce(x->>'map_link', '')), btrim(x->>'position'),
         btrim(coalesce(x->>'jd_link', '')), btrim(coalesce(x->>'ranking', '')), btrim(coalesce(x->>'peer_salary', '')),
         btrim(coalesce(x->>'salary', '')), btrim(coalesce(x->>'lcb', '')), btrim(coalesce(x->>'meal_allowance', '')),
         btrim(coalesce(x->>'attraction_allowance', '')), btrim(coalesce(x->>'seniority_allowance', '')),
         btrim(coalesce(x->>'work_time', '')), btrim(coalesce(x->>'insurance', '')), btrim(coalesce(x->>'overtime', '')),
         btrim(coalesce(x->>'interview_process', '')), btrim(coalesce(x->>'requirements', '')),
         btrim(coalesce(x->>'title_sap', '')), btrim(coalesce(x->>'referral', '')), btrim(coalesce(x->>'signon', ''))
  from jsonb_array_elements(p_rows) x
  where length(btrim(coalesce(x->>'position', ''))) > 0;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.hiring_operation_import(jsonb, boolean) from public, anon;
grant execute on function public.hiring_operation_import(jsonb, boolean) to authenticated, service_role;
