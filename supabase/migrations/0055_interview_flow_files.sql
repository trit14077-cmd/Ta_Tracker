-- 0055_interview_flow_files (task 16): file đính kèm thật cho từng bước của Interview Flow.
--  - Bucket Storage riêng "interview-flow" (private, tối đa 10 MB/file, chỉ PDF / Office / ảnh / csv / txt).
--  - Bảng interview_flow_files: mỗi dòng = một file của một bước (tên hiển thị, đường dẫn trong bucket, cỡ, loại).
--  - Quyền: mọi tài khoản đăng nhập được xem/tải; chỉ admin tải lên, đổi tên, xóa (cùng kiểu 0052).
--  - Số trên huy hiệu kẹp giấy của sơ đồ giờ đếm từ bảng này; cột interview_flow_steps.attach_count (số nhập tay
--    từ bản export app cũ) không còn được dùng, giữ lại để không mất dữ liệu.

create table public.interview_flow_files (
  id bigint generated always as identity primary key,
  step_id bigint not null references public.interview_flow_steps (id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  path text not null unique check (length(path) > 0),
  size bigint not null default 0 check (size >= 0),
  mime text not null default '',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index interview_flow_files_step on public.interview_flow_files (step_id, id);

alter table public.interview_flow_files enable row level security;
create policy iff_read on public.interview_flow_files for select to authenticated using (true);
create policy iff_admin on public.interview_flow_files for all to authenticated
  using (app.is_admin()) with check (app.is_admin());
revoke all on public.interview_flow_files from anon, authenticated;
grant select, insert, update, delete on public.interview_flow_files to authenticated;
grant all on public.interview_flow_files to service_role;

-- ---------------------------------------------------------------- Storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'interview-flow', 'interview-flow', false, 10485760,
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/csv', 'text/plain', 'image/png', 'image/jpeg'
  ]
)
on conflict (id) do nothing;

create policy ifs_files_read on storage.objects for select to authenticated
  using (bucket_id = 'interview-flow');
create policy ifs_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'interview-flow' and app.is_admin());
create policy ifs_files_update on storage.objects for update to authenticated
  using (bucket_id = 'interview-flow' and app.is_admin())
  with check (bucket_id = 'interview-flow' and app.is_admin());
create policy ifs_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'interview-flow' and app.is_admin());
