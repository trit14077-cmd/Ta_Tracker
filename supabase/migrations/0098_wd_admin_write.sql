-- Admin được ghi checklist WD của mọi hồ sơ (sửa khẩn). TA vẫn chỉ ghi hồ sơ của mình (0051).
drop policy if exists wds_admin on public.candidate_wd_steps;
create policy wds_admin on public.candidate_wd_steps for all to authenticated
  using ((select app.is_admin())) with check ((select app.is_admin()));
