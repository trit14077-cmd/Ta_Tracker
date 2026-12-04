-- 0072_hr_profiles.sql – Task 40: tab "Hồ sơ nhân sự" – theo dõi thông tin nhân sự và checklist WD của người đã Joined.
-- Chỉ đọc, không tạo bảng. Không trả dữ liệu cá nhân (CCCD, số tài khoản…): chỉ trả TÊN CÁC TRƯỜNG BẮT BUỘC CÒN THIẾU.
-- Ai xem được: admin xem tất cả; TA chỉ xem hồ sơ mình phụ trách (app.can_see_record, như rr_read).
-- Trường bắt buộc do client truyền vào (p_required, lấy từ shared/hrInfoRules.ts) để một nguồn duy nhất vẫn là HR_FIELDS.
-- Hoàn tác: supabase/rollback/0072_hr_profiles_rollback.sql.

create or replace function public.hr_profile_list(p_required text[])
returns table (
  record_id bigint,
  candidate_code text,
  full_name text,
  "position" text,
  site text,
  pic text,
  ob_date date,
  info_status text,
  info_updated_at timestamptz,
  missing_keys text[],
  form_sent_count int,
  form_sent_last timestamptz,
  wd_done int,
  wd_total int
)
language sql stable security definer set search_path = ''
as $$
  select
    r.id,
    r.candidate_code,
    r.full_name,
    r.position,
    r.site,
    r.pic,
    r.ob_date,
    coalesce(h.status, 'none'),
    h.updated_at,
    array(
      select k from unnest(coalesce(p_required, '{}'::text[])) as k
      where coalesce(btrim(coalesce(h.data, '{}'::jsonb) ->> k), '') = ''
    ),
    coalesce(s.cnt, 0),
    s.last,
    coalesce(w.done, 0),
    (select count(*)::int from public.wd_step_catalog)
  from public.recruitment_records r
  left join public.hr_info h on h.record_id = r.id
  left join lateral (
    select count(*)::int as cnt, max(f.sent_at) as last from public.hr_form_sends f where f.record_id = r.id
  ) s on true
  left join lateral (
    select count(*)::int as done from public.candidate_wd_steps c where c.record_id = r.id and c.status = 'Done'
  ) w on true
  where r.ob_status = 'Joined'
    and not r.is_archived
    and app.can_see_record(r.pic)
  order by r.ob_date desc nulls last, r.id;
$$;

revoke all on function public.hr_profile_list(text[]) from public, anon;
grant execute on function public.hr_profile_list(text[]) to authenticated, service_role;
