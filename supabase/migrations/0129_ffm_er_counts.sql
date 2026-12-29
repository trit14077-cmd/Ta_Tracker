-- 0129_ffm_er_counts: cột ER trên tab FFM Week (yêu cầu 29/12/2026, theo Dashboard Apps Script).
--  ER = số hồ sơ Joined có ngày OB trong tuần và Emp status hiện là Active.
-- Chỉ trả số đếm theo vùng, kho, vị trí, rank và tuần ISO; không trả thông tin ứng viên. Chỉ đọc, không đổi dữ liệu.
-- Bảng 2027 có tuần 53/2026 đứng đầu với khóa 0, nên tuần đó trả về là 0. Quyền gọi giống ffm_auto_counts (0117).
-- Hoàn tác: supabase/rollback/0129_ffm_er_counts_rollback.sql.
create or replace function public.ffm_er_counts(p_year int)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.week, t.site, t."position", t.region, t."rank"), '[]'::jsonb)
  from (
    select btrim(c.region) as region, btrim(c.site) as site, btrim(c."position") as "position", btrim(c."rank") as "rank",
           case when extract(isoyear from c.ob_date) = p_year then extract(week from c.ob_date)::int else 0 end as week,
           count(*)::int as er
      from public.recruitment_records c
     where auth.uid() is not null and not c.is_archived
       and c.ob_status = 'Joined' and c.emp_status = 'Active'
       and p_year between 2000 and 2100
       and c.ob_date between make_date(p_year, 1, 1) - 7 and make_date(p_year, 12, 31) + 7
       and (extract(isoyear from c.ob_date) = p_year
         or (p_year = 2027 and extract(isoyear from c.ob_date) = 2026 and extract(week from c.ob_date) = 53))
     group by 1, 2, 3, 4, 5
  ) t
$$;
revoke all on function public.ffm_er_counts(int) from public, anon;
grant execute on function public.ffm_er_counts(int) to authenticated, service_role;
