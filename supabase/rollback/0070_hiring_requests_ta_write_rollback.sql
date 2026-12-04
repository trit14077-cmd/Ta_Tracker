-- Hoàn tác 0070_hiring_requests_ta_write.sql: chỉ admin được ghi hiring_requests (như 0069). Không xóa dữ liệu.
drop policy if exists hreq_write on public.hiring_requests;
create policy hreq_admin on public.hiring_requests for all to authenticated
  using ((select app.is_admin())) with check ((select app.is_admin()));
