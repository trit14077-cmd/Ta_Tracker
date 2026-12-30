-- Hoàn tác 0103. Bỏ Intern khỏi nhóm của TA3-Thang (0032 chỉ có TA6, TA8, TA10) và bỏ các hàm, bảng nhắc việc.
drop function if exists public.overview_team(date);
drop function if exists public.nudge_send(text);
drop function if exists public.nudge_mine();
drop function if exists public.nudge_seen(bigint[]);
drop function if exists app.overview_stuck(text[], date);
drop function if exists app.overview_tasks(text[]);
drop table if exists public.team_nudges;
delete from public.pic_delegations where manager_pic = 'TA3-Thang' and managed_pic ~ '^Intern[0-9]+-';
