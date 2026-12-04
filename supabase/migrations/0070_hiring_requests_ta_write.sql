-- 0070_hiring_requests_ta_write.sql – Task 38: TA (role pic) được thêm / sửa / xóa yêu cầu tuyển ngay trong bảng.
-- Chốt 04/12/2026 (user): bảng có sẵn cột, admin và TA đều điền trực tiếp.
-- Chỉ đổi policy ghi của hiring_requests; đọc giữ nguyên (mọi tài khoản đăng nhập). Dán từ Google Sheets vẫn chỉ admin (hiring_request_import).
-- Hoàn tác: supabase/rollback/0070_hiring_requests_ta_write_rollback.sql.

drop policy if exists hreq_admin on public.hiring_requests;
create policy hreq_write on public.hiring_requests for all to authenticated
  using ((select app.is_admin()) or (select app.my_pic()) is not null)
  with check ((select app.is_admin()) or (select app.my_pic()) is not null);
