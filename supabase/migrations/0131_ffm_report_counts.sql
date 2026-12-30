-- 0131_ffm_report_counts.sql – số thực tế cho hai màn Report Week, Report Month của tab FFM (yêu cầu 30/12/2026),
-- theo công thức COUNTIFS của sheet report-ver2 và report_bymonth:
--  Leads = ngày tạo hồ sơ; R1 = ngày R1 và Passed; LU = có ngày R2; SU = ngày R2 và Passed hoặc Failed; R2 = ngày R2 và Passed;
--  OB = ngày OB và Joined; INC = ngày OB và Accepted; ER = OB và hiện vẫn Active;
--  ER30, ER60 = OB và vẫn Active, hoặc đã Resigned nhưng làm được từ 30, 60 ngày.
-- Trả jsonb: mỗi phần tử là một region, site, position, rank; "c" là các dòng [đơn vị, số, leads, r1, lu, su, r2, ob, inc, er, er30, er60],
-- đơn vị "w" = tuần ISO, "m" = tháng dương lịch. Tuần 53/2026 của bảng 2027 mang số 0 (như 0129).
-- Chỉ đọc, chỉ trả số đếm, không trả thông tin ứng viên. security definer: mọi người xem cùng một số (như 0117, 0129).
-- Hoàn tác: supabase/rollback/0131_ffm_report_counts_rollback.sql.
create or replace function public.ffm_report_counts(p_year int)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with ev as (
    select btrim(c.region) as region, btrim(c.site) as site, btrim(c."position") as "position", btrim(c."rank") as "rank", e.d,
           e.leads, e.r1, e.lu, e.su, e.r2, e.ob, e.inc, e.er, e.er30, e.er60
      from public.recruitment_records c
      cross join lateral (values
        ((c.created_at at time zone 'Asia/Ho_Chi_Minh')::date, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0),
        (case when c.r1_status = 'Passed' then c.r1_date end, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0),
        (c.r2_date, 0, 0, 1, (c.r2_status in ('Passed', 'Failed'))::int, (c.r2_status = 'Passed')::int, 0, 0, 0, 0, 0),
        (case when c.ob_status in ('Joined', 'Accepted') then c.ob_date end, 0, 0, 0, 0, 0,
          (c.ob_status = 'Joined')::int, (c.ob_status = 'Accepted')::int,
          (c.ob_status = 'Joined' and c.emp_status = 'Active')::int,
          (c.ob_status = 'Joined' and (c.emp_status = 'Active' or (c.emp_status = 'Resigned' and c.attrition_date - c.ob_date >= 30)))::int,
          (c.ob_status = 'Joined' and (c.emp_status = 'Active' or (c.emp_status = 'Resigned' and c.attrition_date - c.ob_date >= 60)))::int)
      ) as e(d, leads, r1, lu, su, r2, ob, inc, er, er30, er60)
     where auth.uid() is not null and not c.is_archived
       and p_year between 2000 and 2100
       and e.d between make_date(p_year, 1, 1) - 7 and make_date(p_year, 12, 31) + 7
  ), bucket as (
    select b.u, b.n, ev.*
      from ev
      cross join lateral (values
        ('w', case when extract(isoyear from ev.d) = p_year then extract(week from ev.d)::int
                   when p_year = 2027 and extract(isoyear from ev.d) = 2026 and extract(week from ev.d) = 53 then 0 end),
        ('m', case when extract(year from ev.d) = p_year then extract(month from ev.d)::int end)
      ) as b(u, n)
     where b.n is not null
  ), sums as (
    select region, site, "position", "rank", u, n,
           jsonb_build_array(u, n, sum(leads), sum(r1), sum(lu), sum(su), sum(r2), sum(ob), sum(inc), sum(er), sum(er30), sum(er60)) as c
      from bucket group by 1, 2, 3, 4, 5, 6
  ), lines as (
    select region, site, "position", "rank", jsonb_agg(c order by u, n) as c from sums group by 1, 2, 3, 4
  )
  select coalesce(jsonb_agg(to_jsonb(lines) order by site, "position", region, "rank"), '[]'::jsonb) from lines
$$;
revoke all on function public.ffm_report_counts(int) from public, anon;
grant execute on function public.ffm_report_counts(int) to authenticated, service_role;
