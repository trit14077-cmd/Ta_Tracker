-- Hoàn tác 0097: trả thứ tự bước WD về như 0051.
-- ord la unique nen day tam ra ngoai roi moi dat lai.
update public.wd_step_catalog set ord = ord + 100 where ord between 7 and 16;
update public.wd_step_catalog c set stage = v.stage, ord = v.ord
  from (values
  ('org_assignment', 1, 7),
  ('pay_group', 1, 8),
  ('contract', 1, 9),
  ('probation', 1, 10),
  ('questionnaire', 1, 11),
  ('comp_propose', 2, 12),
  ('comp_review', 2, 13),
  ('comp_head', 2, 14),
  ('comp_hrbp', 2, 15),
  ('comp_hrd', 2, 16)
  ) as v(step_key, stage, ord)
 where c.step_key = v.step_key;
