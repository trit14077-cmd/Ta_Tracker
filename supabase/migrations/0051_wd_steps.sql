-- 0051_wd_steps.sql – checklist quy trình Workday (WD) cho từng ứng viên: mỗi bước một trạng thái In-Progress / Done / Cut-off.
-- Không có dòng = chưa bắt đầu. TA (chủ hồ sơ) tự bấm từng bước; Admin chỉ xem (như Follow WD).
-- Các cột cũ wd_status / wd_process / wd_step / pending_at của recruitment_records được TỰ TÍNH LẠI từ checklist (app.wd_refresh),
-- khi hồ sơ đã có ít nhất một bước. Hồ sơ chưa có bước nào giữ nguyên giá trị nhập tay cũ.
-- Danh mục bước phải khớp shared/wdFlow.ts (tests/shared/wdFlow.test.ts so sánh); quy tắc tóm tắt khớp summarizeWd().

-- ============ danh mục bước (chỉ đọc với người dùng) ============
create table public.wd_step_catalog (
  step_key text primary key,
  stage    smallint not null check (stage between 1 and 4),
  ord      smallint not null unique,
  process  text not null,
  step     text not null,
  owner    text not null,
  core     boolean not null default false
);
insert into public.wd_step_catalog (step_key, stage, ord, process, step, owner, core) values
  ('hire', 1, 1, 'Thuê tuyển', 'Thuê tuyển', 'BU HR/TA', true),
  ('wd_account', 1, 2, 'Thuê tuyển', 'Dịch vụ: Tạo tài khoản Workday', 'Hệ thống', false),
  ('personal_info', 1, 3, 'Thay đổi thông tin cá nhân', 'Thay đổi thông tin cá nhân', 'Nhân viên', false),
  ('personal_info_review', 1, 4, 'Thay đổi thông tin cá nhân', 'Phê duyệt bởi BU HRBP hoặc Talent Aquisition Partner (TA)', 'BU HRBP/TA', false),
  ('id_doc', 1, 5, 'Sửa giấy tờ tùy thân do chính phủ cấp', 'Sửa giấy tờ tùy thân do chính phủ cấp', 'Nhân viên', false),
  ('id_doc_review', 1, 6, 'Sửa giấy tờ tùy thân do chính phủ cấp', 'Xem lại sự kiện sửa giấy tờ tùy thân do chính phủ cấp', 'Group COE', false),
  ('org_assignment', 1, 7, 'Thuê tuyển', 'Thay đổi chỉ định tổ chức', 'BU HR', true),
  ('pay_group', 1, 8, 'Thuê tuyển', 'Chỉ định nhóm lương', 'BU HR', true),
  ('contract', 1, 9, 'Thuê tuyển', 'Duy trì hợp đồng của nhân viên', 'Group COE', true),
  ('probation', 1, 10, 'Thuê tuyển', 'Thêm khoảng thời gian thử việc', 'BU HR', true),
  ('questionnaire', 1, 11, 'Thuê tuyển', 'Hoàn thành bảng câu hỏi', 'Nhân viên', false),
  ('comp_propose', 2, 12, 'Đề xuất lương thưởng cho quy trình tuyển dụng', 'Đề xuất lương thưởng cho quy trình tuyển dụng', 'BU HR/TA', false),
  ('comp_review', 2, 13, 'Đề xuất lương thưởng cho quy trình tuyển dụng', 'Đánh giá lương thưởng cho quy trình tuyển dụng', 'BU HR', false),
  ('comp_head', 2, 14, 'Đề xuất lương thưởng cho quy trình tuyển dụng', 'Phê duyệt bởi Head of Category/Location/Function', 'Head of Category/Location/Function', false),
  ('comp_hrbp', 2, 15, 'Đề xuất lương thưởng cho quy trình tuyển dụng', 'Phê duyệt bởi BU HRBP RANK 2+', 'BU HRBP Rank 2+', false),
  ('comp_hrd', 2, 16, 'Đề xuất lương thưởng cho quy trình tuyển dụng', 'Phê duyệt bởi BU HRD', 'BU HRD', false),
  ('schedule', 3, 17, 'Thuê tuyển', 'Chỉ định lịch trình làm việc', 'Manager', false),
  ('onboarding_setup', 3, 18, 'Thiết lập đào tạo nhập môn', 'Thiết lập đào tạo nhập môn', 'Manager', false),
  ('otp', 3, 19, 'Thuê tuyển', 'Yêu cầu khoản thanh toán một lần', 'Group COE', false),
  ('upd_personal', 3, 20, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Update Personal Information Change', 'Nhân viên', false),
  ('upd_dependent', 3, 21, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Update Dependent Information', 'Nhân viên', false),
  ('upd_education', 3, 22, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Update Education', 'Nhân viên', false),
  ('emergency_contact', 3, 23, 'Đào tạo nhập môn', 'Thay đổi người liên hệ khẩn cấp', 'Nhân viên', false),
  ('photo', 3, 24, 'Đào tạo nhập môn', 'Thay đổi ảnh của tôi', 'Nhân viên', false),
  ('payment_method', 3, 25, 'Đào tạo nhập môn', 'Quản lý lựa chọn thanh toán', 'Nhân viên', false),
  ('review_docs', 3, 26, 'Đào tạo nhập môn', 'Xem lại tài liệu', 'Nhân viên', false),
  ('add_contact', 3, 27, 'Thuê tuyển', 'Nhiệm vụ cần làm: Bổ sung thông tin liên hệ', 'Nhân viên', false),
  ('maintain_contract', 4, 28, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Maintain Contract - Edit', 'Group COE', false),
  ('benefits', 4, 29, 'Đào tạo nhập môn', 'Thay đổi lựa chọn phúc lợi', 'Nhân viên', false),
  ('hide_check', 4, 30, 'Thuê tuyển', 'Dịch vụ: Ẩn điểm kiểm tra dữ liệu cho hệ thống bên thứ ba', 'Hệ thống', false),
  ('sec_gate', 4, 31, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Bộ phận An ninh: Cập nhật danh sách nhân viên ra vào cổng', 'Bộ phận An ninh', false),
  ('meals', 4, 32, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Bộ phận Hành chính: Đặt suất ăn cho nhân viên mới', 'Bộ phận Hành chính', false),
  ('training_qa', 4, 33, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Bộ phận Đào tạo: QA, SHE', 'Bộ phận Đào tạo', false),
  ('badge', 4, 34, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Chuẩn bị bảng tên cho nhân viên mới', 'Bộ phận Hành chính', false),
  ('orientation', 4, 35, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Group orientation (mission, values, Masan culture)', 'Bộ phận Đào tạo', false),
  ('workday_guide', 4, 36, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Hướng dẫn sử dụng hệ thống Workday (bảng chấm công, nghỉ phép, đánh giá hiệu suất)', 'Bộ phận Đào tạo', false),
  ('meet_manager', 4, 37, 'Đào tạo nhập môn', 'Nhiệm vụ cần làm: Trao đổi, gặp gỡ quản lý trực tiếp', 'Manager', false);

-- ============ trạng thái từng bước của từng ứng viên ============
create table public.candidate_wd_steps (
  record_id  bigint not null references public.recruitment_records(id) on delete cascade,
  step_key   text   not null references public.wd_step_catalog(step_key),
  status     text   not null check (status in ('In-Progress', 'Done', 'Cut-off')),
  pending_at text   not null default '',          -- đang chờ ai xử lý bước này (TA tự gõ)
  note       text   not null default '',
  started_at timestamptz,                          -- lần đầu bước được đánh dấu (trigger đặt)
  done_at    timestamptz,                          -- lúc chuyển sang Done / Cut-off (trigger đặt)
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now(),
  primary key (record_id, step_key)
);
create index candidate_wd_steps_status_idx on public.candidate_wd_steps (status, record_id);

-- Mốc thời gian và người sửa do server đặt, không tin client.
create or replace function public.tg_wd_step_stamp() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce((select auth.uid()), new.updated_by);
  if tg_op = 'INSERT' then
    new.started_at := now();
  else
    new.started_at := old.started_at;
  end if;
  if new.status in ('Done', 'Cut-off') then
    new.done_at := case when tg_op = 'UPDATE' and old.status = new.status and old.done_at is not null then old.done_at else now() end;
  else
    new.done_at := null;
  end if;
  return new;
end $$;
revoke all on function public.tg_wd_step_stamp() from public, anon, authenticated;
create trigger candidate_wd_steps_stamp before insert or update on public.candidate_wd_steps
  for each row execute function public.tg_wd_step_stamp();

-- ============ tóm tắt checklist vào các cột WD cũ (khớp summarizeWd trong shared/wdFlow.ts) ============
create or replace function app.wd_refresh(p_record bigint) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_n int;
  v_status text := '';
  v_process text := '';
  v_step text := '';
  v_pending text := '';
begin
  select count(*) into v_n from public.candidate_wd_steps where record_id = p_record;
  if v_n > 0 then
    if exists (select 1 from public.candidate_wd_steps where record_id = p_record and status = 'In-Progress') then
      -- còn bước đang làm: lấy bước có thứ tự nhỏ nhất
      v_status := 'In-Progress';
      select c.process, c.step, s.pending_at into v_process, v_step, v_pending
        from public.candidate_wd_steps s join public.wd_step_catalog c on c.step_key = s.step_key
       where s.record_id = p_record and s.status = 'In-Progress'
       order by c.ord limit 1;
    elsif exists (
      select 1 from public.wd_step_catalog c
       where c.core and not exists (
         select 1 from public.candidate_wd_steps s
          where s.record_id = p_record and s.step_key = c.step_key and s.status in ('Done', 'Cut-off'))
    ) then
      -- chưa xong bước cốt lõi nào đó: vẫn In-Progress, bước hiện tại = bước cốt lõi kế tiếp
      v_status := 'In-Progress';
      select c.process, c.step into v_process, v_step
        from public.wd_step_catalog c
       where c.core and not exists (
         select 1 from public.candidate_wd_steps s
          where s.record_id = p_record and s.step_key = c.step_key and s.status in ('Done', 'Cut-off'))
       order by c.ord limit 1;
      v_pending := '';
    else
      -- mọi bước cốt lõi xong: Cut-off nếu mọi dòng đều Cut-off, ngược lại Done
      v_status := case when exists (select 1 from public.candidate_wd_steps where record_id = p_record and status <> 'Cut-off')
                       then 'Done' else 'Cut-off' end;
      select c.process, c.step into v_process, v_step
        from public.candidate_wd_steps s join public.wd_step_catalog c on c.step_key = s.step_key
       where s.record_id = p_record
       order by c.ord desc limit 1;
      v_pending := '';
    end if;
  end if;
  -- v_n = 0 (xoá hết bước): xoá phần tóm tắt, các ô nhập tay còn lại (deadline, ghi chú) giữ nguyên
  update public.recruitment_records
     set wd_status = v_status, wd_process = v_process, wd_step = v_step, pending_at = coalesce(v_pending, '')
   where id = p_record
     and (wd_status, wd_process, wd_step, pending_at) is distinct from (v_status, v_process, v_step, coalesce(v_pending, ''));
end $$;
revoke all on function app.wd_refresh(bigint) from public, anon, authenticated;

create or replace function public.tg_wd_step_refresh() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform app.wd_refresh(coalesce(new.record_id, old.record_id));
  return null;
end $$;
revoke all on function public.tg_wd_step_refresh() from public, anon, authenticated;
create trigger candidate_wd_steps_refresh after insert or update or delete on public.candidate_wd_steps
  for each row execute function public.tg_wd_step_refresh();

-- ============ tiến độ nhiều hồ sơ một lần cho màn Follow WD (RLS của người gọi vẫn áp dụng) ============
create or replace function public.wd_progress(p_record_ids bigint[] default null)
returns table (record_id bigint, done int, in_progress int, cut_off int, cur_stage smallint)
language sql stable set search_path = ''
as $$
  select s.record_id,
         (count(*) filter (where s.status = 'Done'))::int,
         (count(*) filter (where s.status = 'In-Progress'))::int,
         (count(*) filter (where s.status = 'Cut-off'))::int,
         (select c2.stage from public.candidate_wd_steps s2 join public.wd_step_catalog c2 on c2.step_key = s2.step_key
           where s2.record_id = s.record_id and s2.status = 'In-Progress' order by c2.ord limit 1)
    from public.candidate_wd_steps s
   where p_record_ids is null or s.record_id = any(p_record_ids)
   group by s.record_id
$$;
revoke all on function public.wd_progress(bigint[]) from public, anon;
grant execute on function public.wd_progress(bigint[]) to authenticated, service_role;

-- ============ RLS ============
alter table public.wd_step_catalog enable row level security;
alter table public.candidate_wd_steps enable row level security;

revoke all on public.wd_step_catalog, public.candidate_wd_steps from anon, authenticated;
grant select on public.wd_step_catalog to authenticated;
grant select, insert, update, delete on public.candidate_wd_steps to authenticated;
grant all on public.wd_step_catalog, public.candidate_wd_steps to service_role;

create policy wdc_read on public.wd_step_catalog for select to authenticated using (true);

-- Xem: ai thấy hồ sơ (rr_read) thì thấy checklist. Ghi: chỉ TA là chủ hồ sơ (Admin chỉ xem, như Follow WD).
create policy wds_read on public.candidate_wd_steps for select to authenticated
  using (exists (select 1 from public.recruitment_records r where r.id = record_id));
create policy wds_insert on public.candidate_wd_steps for insert to authenticated
  with check (exists (select 1 from public.recruitment_records r where r.id = record_id and r.pic = (select app.my_pic())));
create policy wds_update on public.candidate_wd_steps for update to authenticated
  using (exists (select 1 from public.recruitment_records r where r.id = record_id and r.pic = (select app.my_pic())))
  with check (exists (select 1 from public.recruitment_records r where r.id = record_id and r.pic = (select app.my_pic())));
create policy wds_delete on public.candidate_wd_steps for delete to authenticated
  using (exists (select 1 from public.recruitment_records r where r.id = record_id and r.pic = (select app.my_pic())));
