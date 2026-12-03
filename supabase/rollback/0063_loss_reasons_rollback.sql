-- Hoàn tác 0063_loss_reasons.sql (task 20). KHÔNG nằm trong supabase/migrations nên CI / db push không chạy.
-- Chạy tay trong SQL Editor khi cần quay lại bộ lý do cũ.
-- - Hồ sơ trong bảng sao lưu được trả lý do / loại tuyển cũ, NHƯNG chỉ ô nào vẫn đúng giá trị 0063 đã ghi
--   (ô đã có người sửa sau migration thì giữ nguyên).
-- - Danh mục: bật lại tên cũ, tắt tên mới chưa từng có trong danh mục cũ.
-- - Xóa 3 hàm báo cáo mới và bảng sao lưu.

do $$
declare n int;
begin
drop table if exists _reason_ren;
create temporary table _reason_ren (old text primary key, new text not null) on commit drop;
insert into _reason_ren values
  ('Không đáp ứng công việc', 'Không đạt chuyên môn'), ('Đổi vị trí', 'Hợp vị trí khác hơn'),
  ('Vị trí phù hợp', 'Hợp vị trí khác hơn'), ('Mức lương', 'Lương'), ('Phụ cấp', 'Phụ cấp, chế độ'),
  ('Chế độ', 'Phụ cấp, chế độ'), ('Xa nhà', 'Xa nơi ở'), ('Xoay ca', 'Ca xoay'),
  ('Môi trường', 'Môi trường làm việc (nóng, bê vác)'), ('Môi trường nóng', 'Môi trường làm việc (nóng, bê vác)'),
  ('Bê vác nặng', 'Môi trường làm việc (nóng, bê vác)'), ('Công việc bê vác nhiều', 'Môi trường làm việc (nóng, bê vác)'),
  ('Đi lại nhiều', 'Công việc đi lại nhiều'), ('Công việc di chuyển nhiều', 'Công việc đi lại nhiều'),
  ('Định hướng', 'Định hướng nghề nghiệp'), ('Cá nhân', 'Lý do cá nhân khác'), ('Cá nhân khác', 'Lý do cá nhân khác');

-- w = giá trị 0063 đã ghi vào từng ô (cùng quy tắc với migration)
with w as (
  select b.*,
         coalesce((select r.new from _reason_ren r where r.old = b.r1_sub_status),
                  case when b.r1_sub_status = '' and x.r1_status = 'Không liên lạc được' then 'Không liên lạc được' end,
                  b.r1_sub_status) as r1_w,
         coalesce((select r.new from _reason_ren r where r.old = b.r2_sub_status),
                  case when b.r2_sub_status = '' and x.r2_status = 'Không liên lạc được' then 'Không liên lạc được' end,
                  b.r2_sub_status) as r2_w,
         coalesce((select r.new from _reason_ren r where r.old = b.ob_sub_status),
                  case when b.ob_sub_status in ('Tuyển mới', 'Tuyển thay thế', 'Tái tuyển dụng') then '' end,
                  case when b.ob_sub_status = '' and x.ob_status = 'Không liên lạc được' then 'Không liên lạc được'
                       when b.ob_sub_status = '' and x.ob_status = 'Noshow' then 'Không đến' end,
                  b.ob_sub_status) as ob_w,
         case when b.ob_sub_status in ('Tuyển mới', 'Tuyển thay thế', 'Tái tuyển dụng') and b.hire_type = ''
              then b.ob_sub_status else b.hire_type end as ht_w
    from public.reason_migration_backup_0063 b
    join public.recruitment_records x on x.id = b.record_id
)
update public.recruitment_records x
   set r1_sub_status = case when x.r1_sub_status = w.r1_w then w.r1_sub_status else x.r1_sub_status end,
       r2_sub_status = case when x.r2_sub_status = w.r2_w then w.r2_sub_status else x.r2_sub_status end,
       ob_sub_status = case when x.ob_sub_status = w.ob_w then w.ob_sub_status else x.ob_sub_status end,
       hire_type     = case when x.hire_type = w.ht_w then w.hire_type else x.hire_type end,
       row_version = x.row_version + 1, updated_at = now()
  from w
 where x.id = w.record_id;
get diagnostics n = row_count;
raise notice 'rollback 0063: % hồ sơ', n;

-- danh mục: tắt bộ mới, bật lại tên cũ (danh sách của 0006)
update public.dropdown_options set active = false
 where list_key in ('r1_sub_status', 'r2_sub_status', 'ob_sub_status');
update public.dropdown_options o set active = true
  from (values
    ('r1_sub_status', 'Không đạt chuyên môn'), ('r1_sub_status', 'Độ tuổi'), ('r1_sub_status', 'Ca xoay'),
    ('r1_sub_status', 'Lương'), ('r1_sub_status', 'Phụ cấp'), ('r1_sub_status', 'Xa nhà'),
    ('r1_sub_status', 'Định hướng'), ('r1_sub_status', 'Đổi vị trí'), ('r1_sub_status', 'Cá nhân khác'),
    ('r2_sub_status', 'Không đạt chuyên môn'), ('r2_sub_status', 'Thái độ'), ('r2_sub_status', 'Sức khỏe'),
    ('r2_sub_status', 'Đổi vị trí'), ('r2_sub_status', 'Môi trường nóng'), ('r2_sub_status', 'Đi lại nhiều'),
    ('r2_sub_status', 'Bê vác nặng'), ('r2_sub_status', 'Ca xoay'), ('r2_sub_status', 'Lương'),
    ('r2_sub_status', 'Phụ cấp'), ('r2_sub_status', 'Xa nhà'), ('r2_sub_status', 'Gia đình'),
    ('r2_sub_status', 'Cá nhân khác'),
    ('ob_sub_status', 'Lương'), ('ob_sub_status', 'Phụ cấp'), ('ob_sub_status', 'Chế độ'),
    ('ob_sub_status', 'Ca xoay'), ('ob_sub_status', 'Xa nhà'), ('ob_sub_status', 'Định hướng'),
    ('ob_sub_status', 'Môi trường'), ('ob_sub_status', 'Cá nhân khác'), ('ob_sub_status', 'Gia đình')
  ) v(list_key, value)
 where o.list_key = v.list_key and o.value = v.value;

drop table _reason_ren;
end $$;

drop function if exists public.report_loss_reason_rows(date, date, jsonb, text);
drop function if exists public.report_loss_reasons(date, date, jsonb);
drop function if exists public.rr_loss_reason(text, text);
-- Xóa bảng sao lưu sau khi đã kiểm tra hồ sơ (bỏ dấu -- để chạy):
-- drop table public.reason_migration_backup_0063;
