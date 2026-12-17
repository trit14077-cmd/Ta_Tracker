-- 0097_wd_step_order.sql – Thứ tự bước WD theo Workday thật: bảng câu hỏi sau xem lại giấy tờ;
-- hợp đồng, thử việc, nhóm lương sau duyệt đãi ngộ. Hoàn tác: supabase/rollback/0097_wd_step_order_rollback.sql.
-- ord la unique nen day tam ra ngoai roi moi dat lai.
update public.wd_step_catalog set ord = ord + 100 where ord between 7 and 16;
update public.wd_step_catalog c set stage = v.stage, ord = v.ord
  from (values
  ('questionnaire', 1, 7),
  ('org_assignment', 1, 8),
  ('comp_propose', 2, 9),
  ('comp_review', 2, 10),
  ('comp_head', 2, 11),
  ('comp_hrbp', 2, 12),
  ('comp_hrd', 2, 13),
  ('contract', 2, 14),
  ('probation', 2, 15),
  ('pay_group', 2, 16)
  ) as v(step_key, stage, ord)
 where c.step_key = v.step_key;
