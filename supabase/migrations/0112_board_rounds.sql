-- 0112_board_rounds.sql – Kanban 4 cột Lead / R1 / R2 / OB theo sơ đồ status chốt 28/12/2026.
--
--   * board_page / board_cards nhận thêm p_filters.layout = 'round': chia thẻ theo 4 vòng của sơ đồ
--     (= roundCol() trong shared/pipelineRules.ts): đạt R1 chưa có lịch R2 vẫn ở R1, có lịch R2 thì ở R2, đạt R2 thì sang OB.
--   * Không gửi layout: kết quả như cũ (5 ô), nên giao diện đang chạy không bị ảnh hưởng khi áp file này trước.
--   * rr_board_col / board_counts (thẻ KPI, bộ lọc, báo cáo) KHÔNG đổi. Không đổi dữ liệu, không đổi quyền.
-- Rollback: supabase/rollback/0112_board_rounds_rollback.sql

-- Biểu thức cột theo vòng (alias r = recruitment_records), GIỐNG HỆT roundCol().
create or replace function public.rr_board_round_sql()
returns text language sql immutable set search_path = ''
as $$
  select $s$(case
    when btrim(r.r1_status) = 'Failed' then 'r1'
    when btrim(r.r2_status) in ('Failed', 'Canceled', 'Noshow') then 'r2'
    when btrim(r.r2_status) = 'Passed' or btrim(r.ob_status) <> '' or r.ob_date is not null then 'ob'
    when btrim(r.r2_status) <> '' or r.r2_date is not null then 'r2'
    when btrim(r.r1_status) <> '' then 'r1'
    else 'lead' end)$s$
$$;

-- %1$s thẻ, %2$s WHERE, %3$s ô, %4$s lateral kẹt, %5$s lateral kẹt trong b (chỉ khi lọc kẹt), %6$s điều kiện kẹt,
-- %7$s cột sắp xếp phụ (số ngày kẹt khi lọc kẹt, không thì 0), %8$s danh sách cột.
create or replace function public.board_page(p_filters jsonb default '{}'::jsonb, p_q text default '')
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  res jsonb;
  f text := public.rr_board_stuck_filter(p_filters);
  by_round boolean := coalesce(p_filters ->> 'layout', '') = 'round';
  cols text[] := case when by_round then array['lead','r1','r2','ob'] else array['lead','r1','lusu','r2','ob'] end;
  lat text := public.rr_stuck_lateral_sql('r', public.rr_today());
begin
  execute format($q$
    with b as materialized (
      select %3$s as col,
             (btrim(r.r1_status) = 'Failed' or btrim(r.r2_status) in ('Failed', 'Canceled', 'Noshow')
              or btrim(r.ob_status) in ('Canceled', 'Noshow')) as failed,
             %7$s as sk, r.updated_at, r.id
        from public.recruitment_records r %5$s
       where %2$s %6$s
    ), ranked as (
      select b.*, row_number() over (partition by b.col order by b.sk desc, b.updated_at desc, b.id desc) as rn from b
    ), cnt as (
      select b.col, count(*) as total, count(*) filter (where b.failed) as failed from b group by b.col
    ), cards as (
      -- 30 thẻ đầu mỗi ô: lấy thẻ theo khóa chính (≤ 150 lần tra index + tính kẹt cho đúng các thẻ đó)
      select x.col, jsonb_agg(c.card order by x.sk desc, x.updated_at desc, x.id desc) as list
        from ranked x
        cross join lateral (select %1$s as card from public.recruitment_records r %4$s where r.id = x.id) c
       where x.rn <= 30
       group by x.col
    )
    select jsonb_build_object(
      'counts', (select jsonb_object_agg(k, jsonb_build_object('total', coalesce(n.total, 0), 'failed', coalesce(n.failed, 0)))
                   from unnest(%8$L::text[]) k left join cnt n on n.col = k),
      'columns', (select jsonb_object_agg(k, coalesce(c.list, '[]'::jsonb))
                    from unnest(%8$L::text[]) k left join cards c on c.col = k),
      'page_size', 30)
  $q$, public.rr_board_card_sql(), public.rr_board_where(p_filters, p_q),
       case when by_round then public.rr_board_round_sql() else public.rr_board_col_sql() end, lat,
       case when f <> '' then lat else '' end,
       case when f <> '' then format('and stk.stuck_level = %L', f) else '' end,
       case when f <> '' then 'stk.stuck_days' else '0' end, cols) into res;
  return res;
end $$;

-- ============ board_cards (cùng thứ tự với board_page) ============
create or replace function public.board_cards(p_col text, p_offset int default 0, p_filters jsonb default '{}'::jsonb,
                                              p_q text default '', p_limit int default 30)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  res jsonb;
  f text := public.rr_board_stuck_filter(p_filters);
  by_round boolean := coalesce(p_filters ->> 'layout', '') = 'round';
  cols text[] := case when by_round then array['lead','r1','r2','ob'] else array['lead','r1','lusu','r2','ob'] end;
  lat text := public.rr_stuck_lateral_sql('r', public.rr_today());
begin
  if p_col is null or p_col <> all (cols) then
    raise exception 'Ô Kanban không hợp lệ: %', p_col using errcode = '22023';
  end if;
  execute format($q$
    with b as (
      select r.id, r.updated_at, %7$s as sk
        from public.recruitment_records r %5$s
       where %2$s %6$s
         and %3$s = $1
    ), page as (
      select id, updated_at, sk from b order by sk desc, updated_at desc, id desc offset $2 limit $3
    )
    select jsonb_build_object(
      'cards', coalesce((select jsonb_agg(c.card order by p.sk desc, p.updated_at desc, p.id desc)
                           from page p cross join lateral (select %1$s as card from public.recruitment_records r %4$s where r.id = p.id) c),
                        '[]'::jsonb),
      'total', (select count(*) from b))
  $q$, public.rr_board_card_sql(), public.rr_board_where(p_filters, p_q),
       case when by_round then public.rr_board_round_sql() else public.rr_board_col_sql() end, lat,
       case when f <> '' then lat else '' end,
       case when f <> '' then format('and stk.stuck_level = %L', f) else '' end,
       case when f <> '' then 'stk.stuck_days' else '0' end)
  into res
  using p_col, greatest(0, coalesce(p_offset, 0)), least(200, greatest(1, coalesce(p_limit, 30)));
  return res;
end $$;

revoke all on function public.rr_board_round_sql() from public, anon;
grant execute on function public.rr_board_round_sql() to authenticated, service_role;
