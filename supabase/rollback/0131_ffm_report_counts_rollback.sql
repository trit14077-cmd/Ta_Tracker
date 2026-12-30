-- Bỏ số đếm của Report Week, Report Month trên tab FFM. Web vẫn chạy: hai màn này báo chưa có số thực tế.
drop function if exists public.ffm_report_counts(int);
