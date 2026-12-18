-- 0100_wd_cut_off.sql – Bước xa nhất trong checklist là Cut-off thì hồ sơ là Cut-off (trước đây ra Done
-- khi các bước phía trên đã Done). Hoàn tác: chạy lại app.wd_refresh trong 0051.
create or replace function app.wd_refresh(p_record bigint) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_n int;
  v_status text := '';
  v_process text := '';
  v_step text := '';
  v_pending text := '';
begin
  select count(*) into v_n from public.candidate_wd_steps where record_id = p_record;
  if v_n > 0 then
    if exists (select 1 from public.candidate_wd_steps where record_id = p_record and status = 'In-Progress') then
      -- còn bước đang làm: lấy bước có thứ tự nhỏ nhất
      v_status := 'In-Progress';
      select c.process, c.step, s.pending_at into v_process, v_step, v_pending
        from public.candidate_wd_steps s join public.wd_step_catalog c on c.step_key = s.step_key
       where s.record_id = p_record and s.status = 'In-Progress'
       order by c.ord limit 1;
    elsif exists (
      select 1 from public.wd_step_catalog c
       where c.core and not exists (
         select 1 from public.candidate_wd_steps s
          where s.record_id = p_record and s.step_key = c.step_key and s.status in ('Done', 'Cut-off'))
    ) then
      -- chưa xong bước cốt lõi nào đó: vẫn In-Progress, bước hiện tại = bước cốt lõi kế tiếp
      v_status := 'In-Progress';
      select c.process, c.step into v_process, v_step
        from public.wd_step_catalog c
       where c.core and not exists (
         select 1 from public.candidate_wd_steps s
          where s.record_id = p_record and s.step_key = c.step_key and s.status in ('Done', 'Cut-off'))
       order by c.ord limit 1;
      v_pending := '';
    else
      -- mọi bước cốt lõi xong: Cut-off nếu bước xa nhất là Cut-off, ngược lại Done
      v_status := case when (select s.status from public.candidate_wd_steps s join public.wd_step_catalog c on c.step_key = s.step_key
                              where s.record_id = p_record order by c.ord desc limit 1) = 'Cut-off'
                       then 'Cut-off' else 'Done' end;
      select c.process, c.step into v_process, v_step
        from public.candidate_wd_steps s join public.wd_step_catalog c on c.step_key = s.step_key
       where s.record_id = p_record
       order by c.ord desc limit 1;
      v_pending := '';
    end if;
  end if;
  -- v_n = 0 (xoá hết bước): xoá phần tóm tắt, các ô nhập tay còn lại (deadline, ghi chú) giữ nguyên
  update public.recruitment_records
     set wd_status = v_status, wd_process = v_process, wd_step = v_step, pending_at = coalesce(v_pending, '')
   where id = p_record
     and (wd_status, wd_process, wd_step, pending_at) is distinct from (v_status, v_process, v_step, coalesce(v_pending, ''));
end $$;

update public.recruitment_records r set wd_status = 'Cut-off'
 where r.wd_status = 'Done'
   and (select s.status from public.candidate_wd_steps s join public.wd_step_catalog c on c.step_key = s.step_key
         where s.record_id = r.id order by c.ord desc limit 1) = 'Cut-off';
