-- Hoàn tác 0069_hiring_requests.sql (task 38). Xóa luôn dữ liệu yêu cầu tuyển và liên kết hồ sơ; hồ sơ ứng viên không đổi.
drop function if exists public.hiring_request_import(jsonb, boolean);
drop function if exists public.hiring_request_stats();
drop function if exists public.hiring_request_link(bigint, bigint[], boolean);
drop table if exists public.hiring_request_links;
drop table if exists public.hiring_requests;
drop function if exists public.hiring_requests_touch();
