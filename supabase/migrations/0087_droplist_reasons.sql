-- 0087_droplist_reasons.sql – trạng thái + lý do theo file "Drop-list (2).xlsx" (16/12/2026), quy tắc ở shared/reasonRules.ts.
-- Hồ sơ cũ KHÔNG bị sửa: giá trị cũ chỉ bị tắt trong danh mục (không còn hiện để chọn).

-- ---------- danh mục: tắt hết, bật lại đúng bộ trong file ----------
update public.dropdown_options set active = false
 where list_key in ('r1_status', 'r2_status', 'ob_status', 'r1_sub_status', 'r2_sub_status', 'ob_sub_status', 'attrition_reason');

insert into public.dropdown_options (list_key, value, active, sort_order) values
  ('r1_status', 'Passed', true, 0),
  ('r1_status', 'Failed', true, 1),
  ('r1_status', 'Pending', true, 2),
  ('r1_status', 'KIV', true, 3),
  ('r2_status', 'Passed', true, 0),
  ('r2_status', 'Failed', true, 1),
  ('r2_status', 'Canceled', true, 2),
  ('r2_status', 'Pending', true, 3),
  ('r2_status', 'Noshow', true, 4),
  ('ob_status', 'Joined', true, 0),
  ('ob_status', 'Canceled', true, 1),
  ('ob_status', 'Noshow', true, 2),
  ('ob_status', 'Pending', true, 3),
  ('r1_sub_status', 'Không liên lạc được', true, 0),
  ('r1_sub_status', 'Trùng dữ liệu / Ứng tuyển nhầm', true, 1),
  ('r1_sub_status', 'Thiếu kinh nghiệm / Không đúng ngành nghề', true, 2),
  ('r1_sub_status', 'Thiếu kỹ năng / Công cụ bắt buộc', true, 3),
  ('r1_sub_status', 'Thiếu bằng cấp / Chứng chỉ hợp lệ', true, 4),
  ('r1_sub_status', 'Vượt yêu cầu (Overqualified)', true, 5),
  ('r1_sub_status', 'Hồ sơ pháp lý không đáp ứng', true, 6),
  ('r1_sub_status', 'Thái độ / Không phù hợp văn hóa', true, 7),
  ('r1_sub_status', 'Lịch sử làm việc / Chính sách tái tuyển', true, 8),
  ('r1_sub_status', 'Không đáp ứng yêu cầu thể lực / Sức khỏe', true, 9),
  ('r1_sub_status', 'Độ tuổi không phù hợp', true, 10),
  ('r1_sub_status', 'Không đạt bài test / Hồ sơ sơ sài', true, 11),
  ('r1_sub_status', 'Không còn nhu cầu ứng tuyển', true, 12),
  ('r1_sub_status', 'Mức lương thấp hơn kỳ vọng', true, 13),
  ('r1_sub_status', 'Phúc lợi / Phụ cấp chưa đáp ứng', true, 14),
  ('r1_sub_status', 'Không phù hợp loại hợp đồng / Kỳ trả lương', true, 15),
  ('r1_sub_status', 'Không làm được xoay ca / Ca đêm', true, 16),
  ('r1_sub_status', 'Không tăng ca / Không làm cuối tuần', true, 17),
  ('r1_sub_status', 'Không phù hợp môi trường / Tính chất công việc', true, 18),
  ('r1_sub_status', 'Khoảng cách quá xa nơi ở', true, 19),
  ('r1_sub_status', 'Không có tuyến xe đưa đón', true, 20),
  ('r1_sub_status', 'Không thể đi công tác / Luân chuyển', true, 21),
  ('r1_sub_status', 'Chưa sẵn sàng nhận việc (Hẹn thời điểm khác)', true, 22),
  ('r1_sub_status', 'Đã nhận việc / Offer khác', true, 23),
  ('r1_sub_status', 'Lý do cá nhân / Gia đình', true, 24),
  ('r1_sub_status', 'Chỉ tham khảo thị trường', true, 25),
  ('r1_sub_status', 'Đã đủ định biên', true, 26),
  ('r1_sub_status', 'Tạm ngưng / Hủy tuyển dụng', true, 27),
  ('r1_sub_status', 'Hồ sơ sơ sài', true, 28),
  ('r1_sub_status', 'Định hướng công việc không phù hợp', true, 29),
  ('r1_sub_status', 'Định hướng học tập / Nghề nghiệp khác', true, 30),
  ('r1_sub_status', 'Lý do cá nhân khác (Từ chối chia sẻ)', true, 31),
  ('r2_sub_status', 'Không liên lạc được', true, 0),
  ('r2_sub_status', 'Trùng dữ liệu / Ứng tuyển nhầm', true, 1),
  ('r2_sub_status', 'Thiếu kinh nghiệm / Không đúng ngành nghề', true, 2),
  ('r2_sub_status', 'Thiếu kỹ năng / Công cụ bắt buộc', true, 3),
  ('r2_sub_status', 'Không đạt bài test tay nghề (Xe nâng)', true, 4),
  ('r2_sub_status', 'Không đạt bài test tính toán', true, 5),
  ('r2_sub_status', 'Không đạt tư duy / Giao tiếp phỏng vấn', true, 6),
  ('r2_sub_status', 'Đạt nhưng chọn ứng viên tốt hơn', true, 7),
  ('r2_sub_status', 'Thiếu bằng cấp / Chứng chỉ hợp lệ', true, 8),
  ('r2_sub_status', 'Vượt yêu cầu (Overqualified)', true, 9),
  ('r2_sub_status', 'Hồ sơ pháp lý không đáp ứng', true, 10),
  ('r2_sub_status', 'Thái độ / Không phù hợp văn hóa', true, 11),
  ('r2_sub_status', 'Lịch sử làm việc / Chính sách tái tuyển', true, 12),
  ('r2_sub_status', 'Không đáp ứng tốc độ / Thể lực chạy sản lượng', true, 13),
  ('r2_sub_status', 'Vướng chính sách nhân thân', true, 14),
  ('r2_sub_status', 'Không đạt mức độ gắn bó / Định hướng', true, 15),
  ('r2_sub_status', 'Độ tuổi không phù hợp', true, 16),
  ('r2_sub_status', 'Không đạt bài test Excel / Chuyên môn', true, 17),
  ('r2_sub_status', 'Hồ sơ sơ sài', true, 18),
  ('r2_sub_status', 'Không còn nhu cầu ứng tuyển', true, 19),
  ('r2_sub_status', 'Mức lương thấp hơn kỳ vọng', true, 20),
  ('r2_sub_status', 'Phúc lợi / Phụ cấp chưa đáp ứng', true, 21),
  ('r2_sub_status', 'Không phù hợp loại hợp đồng / Kỳ trả lương', true, 22),
  ('r2_sub_status', 'Không làm được xoay ca / Ca đêm', true, 23),
  ('r2_sub_status', 'Không tăng ca / Không làm cuối tuần', true, 24),
  ('r2_sub_status', 'Không phù hợp môi trường / Tính chất công việc', true, 25),
  ('r2_sub_status', 'Khoảng cách quá xa nơi ở', true, 26),
  ('r2_sub_status', 'Không có tuyến xe đưa đón', true, 27),
  ('r2_sub_status', 'Không thể đi công tác / Luân chuyển', true, 28),
  ('r2_sub_status', 'Môi trường nóng / Bốc vác nặng / Chạy sản lượng', true, 29),
  ('r2_sub_status', 'Chưa sẵn sàng nhận việc (Hẹn thời điểm khác)', true, 30),
  ('r2_sub_status', 'Đã nhận việc / Offer khác', true, 31),
  ('r2_sub_status', 'Lý do cá nhân / Gia đình', true, 32),
  ('r2_sub_status', 'Chỉ tham khảo thị trường', true, 33),
  ('r2_sub_status', 'Đã đủ định biên', true, 34),
  ('r2_sub_status', 'Tạm ngưng / Hủy tuyển dụng', true, 35),
  ('r2_sub_status', 'Không đến PV / Hủy lịch (Không lý do chính đáng)', true, 36),
  ('r2_sub_status', 'Hủy lịch PV do sự cố bất khả kháng', true, 37),
  ('r2_sub_status', 'Bỏ về giữa chừng / Từ chối làm bài test', true, 38),
  ('r2_sub_status', 'Trải nghiệm đón tiếp chưa tốt', true, 39),
  ('r2_sub_status', 'Chậm phản hồi hoặc đổi lịch gấp', true, 40),
  ('r2_sub_status', 'Định hướng công việc không phù hợp', true, 41),
  ('r2_sub_status', 'Định hướng học tập / Nghề nghiệp khác', true, 42),
  ('ob_sub_status', 'Không liên lạc được', true, 0),
  ('ob_sub_status', 'Không đáp ứng yêu cầu thể lực / Sức khỏe', true, 1),
  ('ob_sub_status', 'Lịch sử làm việc / Chính sách tái tuyển', true, 2),
  ('ob_sub_status', 'Thái độ / Vi phạm trung thực & An ninh', true, 3),
  ('ob_sub_status', 'Thiếu hồ sơ pháp lý / Không hoàn tất thủ tục', true, 4),
  ('ob_sub_status', 'Chưa đồng ý chính sách thử việc / Thưởng hiệu suất', true, 5),
  ('ob_sub_status', 'Phúc lợi / Phụ cấp / BHXH chưa đáp ứng', true, 6),
  ('ob_sub_status', 'Môi trường nóng / Vất vả / Chế độ nghỉ ngơi', true, 7),
  ('ob_sub_status', 'Không đồng ý chuyển đổi vị trí / Khâu làm việc', true, 8),
  ('ob_sub_status', 'Không có tuyến xe / Giờ xe đón không phù hợp', true, 9),
  ('ob_sub_status', 'Không đến nhận việc / Dời ngày OB nhiều lần', true, 10),
  ('ob_sub_status', 'Tự ý hủy nhận việc — Không chia sẻ lý do', true, 11),
  ('ob_sub_status', 'Công ty cũ chưa duyệt nghỉ / Chưa bàn giao xong', true, 12),
  ('ob_sub_status', 'Ảnh hưởng từ bạn bè / Người thân đi cùng', true, 13),
  ('ob_sub_status', 'Ảnh hưởng từ nhân viên hiện tại', true, 14),
  ('ob_sub_status', 'Phân bổ công việc chưa hợp lý', true, 15),
  ('ob_sub_status', 'Lý do cá nhân / Gia đình / Sức khỏe đột xuất', true, 16),
  ('ob_sub_status', 'Lỗi phối hợp quy trình tiếp nhận', true, 17),
  ('ob_sub_status', 'Đã nhận việc / Offer khác', true, 18),
  ('ob_sub_status', 'Không đến nhận việc / Hủy lịch (Không lý do chính đáng)', true, 19),
  ('ob_sub_status', 'Hủy lịch do sự cố bất khả kháng', true, 20),
  ('ob_sub_status', 'Không phù hợp môi trường / Tính chất công việc', true, 21),
  ('ob_sub_status', 'Khoảng cách quá xa nơi ở', true, 22),
  ('ob_sub_status', 'Chưa sẵn sàng nhận việc (Hẹn thời điểm khác)', true, 23),
  ('ob_sub_status', 'Không làm được xoay ca / Ca đêm', true, 24),
  ('ob_sub_status', 'Không tăng ca / Không làm cuối tuần', true, 25),
  ('ob_sub_status', 'Không thể đi công tác / Luân chuyển', true, 26),
  ('ob_sub_status', 'Không có tuyến xe đưa đón', true, 27),
  ('ob_sub_status', 'Định hướng học tập / Nghề nghiệp khác', true, 28),
  ('ob_sub_status', 'Lý do cá nhân khác (Từ chối chia sẻ)', true, 29),
  ('attrition_reason', 'Không đạt thử việc / Hiệu suất kém', true, 0),
  ('attrition_reason', 'Vi phạm nội quy / Sa thải / Không trung thực', true, 1),
  ('attrition_reason', 'Nghỉ ngang không báo trước / Mất liên lạc', true, 2),
  ('attrition_reason', 'Môi trường kho nóng / Bụi / Không an toàn', true, 3),
  ('attrition_reason', 'Quá tải khối lượng / Thời gian nghỉ ngắn', true, 4),
  ('attrition_reason', 'Sắp xếp công việc & Hướng dẫn người mới', true, 5),
  ('attrition_reason', 'Sai lệch mô tả công việc thực tế', true, 6),
  ('attrition_reason', 'Không thích nghi được tính chất công việc', true, 7),
  ('attrition_reason', 'Không theo được cơ chế lương sản lượng / Thử việc', true, 8),
  ('attrition_reason', 'Mức lương thực nhận thấp hơn kỳ vọng', true, 9),
  ('attrition_reason', 'Phúc lợi / BHXH / Phụ cấp chưa đáp ứng', true, 10),
  ('attrition_reason', 'Vấn đề với Quản lý trực tiếp', true, 11),
  ('attrition_reason', 'Môi trường / Đồng nghiệp', true, 12),
  ('attrition_reason', 'Nghỉ theo người quen', true, 13),
  ('attrition_reason', 'Không đáp ứng ca đêm / Xoay ca / Tăng ca', true, 14),
  ('attrition_reason', 'Khoảng cách xa / Chỗ ở / Xe đưa đón', true, 15),
  ('attrition_reason', 'Chấn thương / Bệnh lý / Không đủ thể lực', true, 16),
  ('attrition_reason', 'Lý do cá nhân / Gia đình / Sức khỏe đột xuất', true, 17),
  ('attrition_reason', 'Về quê / Chuyển nơi sinh sống / Đi nước ngoài', true, 18),
  ('attrition_reason', 'Có công việc mới / Quay lại công ty cũ', true, 19),
  ('attrition_reason', 'Định hướng học tập / Nghề nghiệp khác', true, 20),
  ('attrition_reason', 'Lý do cá nhân khác (Từ chối chia sẻ)', true, 21),
  ('attrition_reason', 'Điều chuyển 3 bên trong Tập đoàn', true, 22),
  ('attrition_reason', 'Hết hạn HĐLĐ / HĐ Thực tập sinh', true, 23),
  ('attrition_reason', 'Nghỉ hưu / Qua đời', true, 24)
on conflict (list_key, value) do update set active = true, sort_order = excluded.sort_order;

-- ---------- nhóm lý do (= reasonGroup trong shared/reasonRules.ts) ----------
create or replace function public.rr_loss_group(p_reason text)
returns text
language sql immutable set search_path = ''
as $$
  select case
    when p_reason in ('Trùng dữ liệu / Ứng tuyển nhầm', 'Thiếu kinh nghiệm / Không đúng ngành nghề', 'Thiếu kỹ năng / Công cụ bắt buộc', 'Thiếu bằng cấp / Chứng chỉ hợp lệ', 'Vượt yêu cầu (Overqualified)', 'Hồ sơ pháp lý không đáp ứng', 'Thái độ / Không phù hợp văn hóa', 'Lịch sử làm việc / Chính sách tái tuyển', 'Không đáp ứng yêu cầu thể lực / Sức khỏe', 'Độ tuổi không phù hợp', 'Không đạt bài test / Hồ sơ sơ sài', 'Đã đủ định biên', 'Tạm ngưng / Hủy tuyển dụng', 'Hồ sơ sơ sài', 'Không đạt bài test tay nghề (Xe nâng)', 'Không đạt bài test tính toán', 'Không đạt tư duy / Giao tiếp phỏng vấn', 'Đạt nhưng chọn ứng viên tốt hơn', 'Không đáp ứng tốc độ / Thể lực chạy sản lượng', 'Vướng chính sách nhân thân', 'Không đạt mức độ gắn bó / Định hướng', 'Không đạt bài test Excel / Chuyên môn', 'Thái độ / Vi phạm trung thực & An ninh', 'Thiếu hồ sơ pháp lý / Không hoàn tất thủ tục', 'Lỗi phối hợp quy trình tiếp nhận', 'Không đạt chuyên môn', 'Thái độ', 'Độ tuổi', 'Sức khỏe', 'Hợp vị trí khác hơn') then 'company'
    when p_reason in ('Không còn nhu cầu ứng tuyển', 'Mức lương thấp hơn kỳ vọng', 'Phúc lợi / Phụ cấp chưa đáp ứng', 'Không phù hợp loại hợp đồng / Kỳ trả lương', 'Không làm được xoay ca / Ca đêm', 'Không tăng ca / Không làm cuối tuần', 'Không phù hợp môi trường / Tính chất công việc', 'Khoảng cách quá xa nơi ở', 'Không có tuyến xe đưa đón', 'Không thể đi công tác / Luân chuyển', 'Chưa sẵn sàng nhận việc (Hẹn thời điểm khác)', 'Đã nhận việc / Offer khác', 'Lý do cá nhân / Gia đình', 'Chỉ tham khảo thị trường', 'Định hướng công việc không phù hợp', 'Định hướng học tập / Nghề nghiệp khác', 'Lý do cá nhân khác (Từ chối chia sẻ)', 'Môi trường nóng / Bốc vác nặng / Chạy sản lượng', 'Hủy lịch PV do sự cố bất khả kháng', 'Bỏ về giữa chừng / Từ chối làm bài test', 'Trải nghiệm đón tiếp chưa tốt', 'Chậm phản hồi hoặc đổi lịch gấp', 'Chưa đồng ý chính sách thử việc / Thưởng hiệu suất', 'Phúc lợi / Phụ cấp / BHXH chưa đáp ứng', 'Môi trường nóng / Vất vả / Chế độ nghỉ ngơi', 'Không đồng ý chuyển đổi vị trí / Khâu làm việc', 'Không có tuyến xe / Giờ xe đón không phù hợp', 'Tự ý hủy nhận việc — Không chia sẻ lý do', 'Công ty cũ chưa duyệt nghỉ / Chưa bàn giao xong', 'Ảnh hưởng từ bạn bè / Người thân đi cùng', 'Ảnh hưởng từ nhân viên hiện tại', 'Phân bổ công việc chưa hợp lý', 'Lý do cá nhân / Gia đình / Sức khỏe đột xuất', 'Hủy lịch do sự cố bất khả kháng', 'Lương', 'Phụ cấp, chế độ', 'Xa nơi ở', 'Ca xoay', 'Môi trường làm việc (nóng, bê vác)', 'Công việc đi lại nhiều', 'Định hướng nghề nghiệp', 'Gia đình', 'Nhận việc nơi khác', 'Lý do cá nhân khác') then 'candidate'
    when p_reason in ('Không liên lạc được', 'Không đến', 'Không đến PV / Hủy lịch (Không lý do chính đáng)', 'Không đến nhận việc / Dời ngày OB nhiều lần', 'Không đến nhận việc / Hủy lịch (Không lý do chính đáng)') then 'contact'
    else 'other' end
$$;

-- ---------- R2 Noshow là "rớt R2" ở mọi hàm đang coi R2 Failed / Canceled là rớt (bảng tiến trình, báo cáo, lọc) ----------
-- Xác nhận tuyển: không còn OB = Accepted; OB về Pending và ô Accept offer = "Đã accept".
do $mig$
declare
  f record;
  d text;
  n text;
  n_fail int := 0;
  n_hire int := 0;
begin
  for f in
    select p.oid, p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace
     where s.nspname in ('public', 'app') and p.prokind = 'f'
       and (p.prosrc like '%Canceled%' or p.proname = 'hire_confirm')
  loop
    d := pg_get_functiondef(f.oid);
    n := d;
    if position('''Failed'', ''Canceled'', ''Noshow''' in n) = 0 then
      n := replace(n, '''Failed'', ''Canceled''', '''Failed'', ''Canceled'', ''Noshow''');
    end if;
    if position('''''Failed'''', ''''Canceled'''', ''''Noshow''''' in n) = 0 then
      n := replace(n, '''''Failed'''', ''''Canceled''''', '''''Failed'''', ''''Canceled'''', ''''Noshow''''');
    end if;
    if position('when ''Noshow'' then ''r2_canceled''' in n) = 0 then
      n := replace(n, 'when ''Canceled'' then ''r2_canceled''', 'when ''Canceled'' then ''r2_canceled'' when ''Noshow'' then ''r2_canceled''');
    end if;
    if n <> d then n_fail := n_fail + 1; end if;
    if f.proname = 'hire_confirm' and position('''ob_status'', ''Accepted''' in n) > 0 then
      n := replace(n, '''ob_status'', ''Accepted''', '''ob_status'', ''Pending'', ''offer_status'', ''Đã accept''');
      n_hire := n_hire + 1;
    end if;
    if n <> d then execute n; end if;
  end loop;
  if n_fail = 0 then raise exception '0087: no function checks R2 Failed/Canceled'; end if;
  if n_hire <> 1 then raise exception '0087: hire_confirm was not patched (%)', n_hire; end if;
  raise notice '0087: % functions updated for R2 Noshow', n_fail;
end $mig$;
