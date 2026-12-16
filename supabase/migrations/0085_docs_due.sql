-- 0085_docs_due.sql – hạn bổ sung giấy tờ = ngày nhận việc (ob_date) + 7 ngày.
-- alerts().missing_docs: thêm 'due', xếp hạn gần nhất / quá hạn lên đầu, và giữ cả người đã Joined còn thiếu giấy tờ
-- (chỉ người nhận việc từ 01/12/2026 và chưa nghỉ, để hồ sơ cũ đã migrate không tràn vào). Phần còn lại như 0017.
create or replace function public.alerts(p_today date default null)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  td date := coalesce(p_today, public.rr_today());
  res jsonb;
begin
  execute format($q$
    with tk as (
      select k.*, r.candidate_code, r.full_name, coalesce(r.pic, '') as pic
        from public.tasks k left join public.recruitment_records r on r.id = k.record_id
       where k.status <> 'done' and k.due <= $1 + 1
         and ((select app.is_admin()) or k.owner_id = (select auth.uid()))
    ), tko as (
      select jsonb_build_object('id', id, 'title', title, 'type', type, 'due', coalesce(due::text, ''), 'due_time', coalesce(due_time, ''),
               'priority', priority, 'status', status, 'owner', app.username(owner_id), 'note', note,
               'created_by', app.username(created_by), 'created_at', created_at, 'done_at', '',
               'candidate_id', coalesce(record_id, 0), 'candidate_code', coalesce(candidate_code, ''),
               'full_name', coalesce(full_name, ''), 'pic', pic) as o,
             due < $1 as overdue, due, coalesce(due_time, '') as tm, id
        from tk
    ), c as (
      select r.id, r.candidate_code, r.full_name, coalesce(r.pic, '') as pic, r.ob_date + 7 as docs_due, %1$s as stage, %2$s as missing
        from public.recruitment_records r
       where not r.is_archived and r.ob_status not in ('Noshow', 'Canceled')
         and (btrim(r.ob_status) <> 'Joined' or (r.ob_date >= date '2026-12-01' and r.attrition_date is null))
         and (btrim(r.r2_status) = 'Passed' or btrim(r.ob_status) <> '' or r.ob_date is not null)
    ), nohr as (
      select c.* from c
       where c.stage in ('Passed', 'Offer')
         and not exists (select 1 from public.hr_info h where h.record_id = c.id and h.status = 'verified')
    ), md as (
      select c.* from c where c.stage in ('Offer', 'Hired') and cardinality(c.missing) > 0
    )
    select jsonb_build_object(
      'counts', jsonb_build_object(
        'overdue', (select count(*) from tko where overdue),
        'due_soon', (select count(*) from tko where not overdue),
        'passed_no_hr', (select count(*) from nohr),
        'missing_docs', (select count(*) from md)),
      'overdue', coalesce((select jsonb_agg(o order by due, tm, id) from (select * from tko where overdue order by due, tm, id limit 20) x), '[]'::jsonb),
      'due_soon', coalesce((select jsonb_agg(o order by due, tm, id) from (select * from tko where not overdue order by due, tm, id limit 20) x), '[]'::jsonb),
      'passed_no_hr', coalesce((select jsonb_agg(jsonb_build_object('candidate_id', id, 'candidate_code', candidate_code,
                                  'full_name', full_name, 'pic', pic) order by id) from (select * from nohr order by id limit 20) x), '[]'::jsonb),
      'missing_docs', coalesce((select jsonb_agg(jsonb_build_object('candidate_id', id, 'candidate_code', candidate_code,
                                  'full_name', full_name, 'pic', pic, 'detail', array_to_string(missing, ', '), 'due', coalesce(docs_due::text, '')) order by docs_due nulls last, id)
                                  from (select * from md order by docs_due nulls last, id limit 20) x), '[]'::jsonb),
      'today', $1)
  $q$, public.rr_stage_sql(), public.rr_missing_docs_sql()) into res using td;
  return res;
end $$;
