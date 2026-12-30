-- 0117_ffm_auto_ob.sql – OB và Incoming trên tab FFM tự đếm từ hồ sơ ứng viên (yêu cầu 29/12/2026), theo công thức sheet FFM:
--  OB = số hồ sơ có ngày OB trong tuần và OB Status = Joined; Incoming = như vậy nhưng OB Status = Accepted.
-- Chỉ trả số đếm theo vùng, kho, vị trí, rank và tuần ISO của năm p_year; không trả thông tin ứng viên. Chỉ đọc, không đổi dữ liệu.
-- security definer: TA chỉ xem được hồ sơ của mình nhưng bảng FFM phải ra cùng một số cho mọi người (như ta_split_actuals, 0095).
-- Trả một jsonb duy nhất vì PostgREST giới hạn 1000 dòng.
-- Hoàn tác: supabase/rollback/0117_ffm_auto_ob_rollback.sql.
create or replace function public.ffm_auto_counts(p_year int)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t.week, t.site, t."position", t.region, t."rank"), '[]'::jsonb)
  from (
    select btrim(c.region) as region, btrim(c.site) as site, btrim(c."position") as "position", btrim(c."rank") as "rank",
           extract(week from c.ob_date)::int as week,
           count(*) filter (where c.ob_status = 'Joined')::int as ob,
           count(*) filter (where c.ob_status = 'Accepted')::int as incoming
      from public.recruitment_records c
     where auth.uid() is not null and not c.is_archived
       and c.ob_status in ('Joined', 'Accepted')
       and p_year between 2000 and 2100
       and c.ob_date between make_date(p_year, 1, 1) - 7 and make_date(p_year, 12, 31) + 7
       and extract(isoyear from c.ob_date) = p_year
     group by 1, 2, 3, 4, 5
  ) t
$$;
revoke all on function public.ffm_auto_counts(int) from public, anon;
grant execute on function public.ffm_auto_counts(int) to authenticated, service_role;
