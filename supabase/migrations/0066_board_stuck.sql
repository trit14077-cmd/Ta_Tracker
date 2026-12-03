-- 0066_board_stuck.sql – Task 27: bổ sung cho Kanban (sếp duyệt 03/12/2026, doc thiết kế chung task Trung bình).
--
--   * Mỗi thẻ có stuck_state / stuck_days / stuck_limit / stuck_level (cùng cách tính với task 28, rr_stuck_lateral_sql – 0065):
--     số ngày đã ở bước chờ hiện tại, cờ "Kẹt" khi quá ngưỡng, "treo" khi quá stale_after.
--   * Lọc thêm: p_filters.source (Nguồn chính, khớp đúng) và p_filters.stuck = 'stuck' | 'treo' (chỉ hồ sơ kẹt / treo).
--     Khi lọc kẹt, thẻ xếp theo số ngày kẹt giảm dần (kẹt lâu nhất lên đầu), board_cards phân trang cùng thứ tự.
--   * Không lọc kẹt: chỉ tính phần kẹt cho ≤ 30 thẻ / ô đang gửi về (không chạy trên cả bảng).
-- Cờ "Không nên tuyển lại" (task 21) lấy ở giao diện bằng rehire_flags(ids) như bảng danh sách – không đổi SQL.
-- Không thêm cột dữ liệu. Rollback: supabase/rollback/0066_board_stuck_rollback.sql (trả về bản 0013).

-- ============ WHERE: thêm lọc Nguồn ============
create or replace function public.rr_board_where(p_filters jsonb, p_q text)
returns text
language plpgsql stable set search_path = ''
as $$
declare
  w text := 'not r.is_archived';
  s text := lower(btrim(coalesce(p_q, '')));
  v_like text;
  v_phone text;
begin
  if jsonb_typeof(p_filters) = 'object' then
    if coalesce(p_filters ->> 'pic', '') <> '' and (select app.is_admin()) then
      w := w || format(' and r.pic = %L', p_filters ->> 'pic');
    end if;
    if coalesce(p_filters ->> 'position', '') <> '' then w := w || format(' and r.position = %L', p_filters ->> 'position'); end if;
    if coalesce(p_filters ->> 'region', '') <> '' then w := w || format(' and r.region = %L', p_filters ->> 'region'); end if;
    if coalesce(p_filters ->> 'source', '') <> '' then w := w || format(' and r.source = %L', p_filters ->> 'source'); end if;
  end if;
  if s <> '' then
    v_like := '%' || replace(replace(replace(s, '\', '\\'), '%', '\%'), '_', '\_') || '%';
    v_phone := regexp_replace(regexp_replace(s, '[\s.\-()]', '', 'g'), '^(\+84|0)', '');
    w := w || format(' and (lower(r.candidate_code) like %L or lower(r.full_name) like %L or r.phone like %L', v_like, v_like, v_like);
    if v_phone <> '' then
      w := w || format(' or r.phone like %L', '%' || replace(replace(v_phone, '%', '\%'), '_', '\_') || '%');
    end if;
    w := w || ')';
  end if;
  return w;
end $$;

-- Lọc kẹt hợp lệ: 'stuck' | 'treo', khác thì '' (bỏ qua).
create or replace function public.rr_board_stuck_filter(p_filters jsonb)
returns text
language sql immutable set search_path = ''
as $$
  select case when jsonb_typeof(p_filters) = 'object' and p_filters ->> 'stuck' in ('stuck', 'treo') then p_filters ->> 'stuck' else '' end
$$;

-- Thẻ Kanban (0013) + 4 trường kẹt; cần alias stk (đoạn rr_stuck_lateral_sql) bên cạnh r.
create or replace function public.rr_board_card_sql()
returns text language sql immutable set search_path = ''
as $$
  select $s$jsonb_build_object('id', r.id, 'candidate_code', r.candidate_code, 'full_name', r.full_name, 'phone', r.phone,
    'pic', coalesce(r.pic, ''), 'position', r.position, 'region', r.region, 'location', r.location, 'site', r.site,
    'source', coalesce(r.source, ''), 'row_version', r.row_version, 'updated_at', r.updated_at,
    'failed_at', case when btrim(r.r1_status) = 'Failed' then 'r1'
                      when btrim(r.r2_status) in ('Failed', 'Canceled') then 'r2'
                      when btrim(r.ob_status) in ('Canceled', 'Noshow') then 'ob' else '' end,
    'stuck_state', stk.stuck_state, 'stuck_days', case when stk.stuck_state is not null then stk.stuck_days end,
    'stuck_limit', stk.stuck_limit, 'stuck_level', stk.stuck_level)$s$
$$;

-- ============ board_page ============
-- %1$s thẻ, %2$s WHERE, %3$s ô, %4$s lateral kẹt, %5$s lateral kẹt trong b (chỉ khi lọc kẹt), %6$s điều kiện kẹt,
-- %7$s cột sắp xếp phụ (số ngày kẹt khi lọc kẹt, không thì 0).
create or replace function public.board_page(p_filters jsonb default '{}'::jsonb, p_q text default '')
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  res jsonb;
  f text := public.rr_board_stuck_filter(p_filters);
  lat text := public.rr_stuck_lateral_sql('r', public.rr_today());
begin
  execute format($q$
    with b as materialized (
      select %3$s as col,
             (btrim(r.r1_status) = 'Failed' or btrim(r.r2_status) in ('Failed', 'Canceled')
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
                   from unnest(array['lead','r1','lusu','r2','ob']) k left join cnt n on n.col = k),
      'columns', (select jsonb_object_agg(k, coalesce(c.list, '[]'::jsonb))
                    from unnest(array['lead','r1','lusu','r2','ob']) k left join cards c on c.col = k),
      'page_size', 30)
  $q$, public.rr_board_card_sql(), public.rr_board_where(p_filters, p_q), public.rr_board_col_sql(), lat,
       case when f <> '' then lat else '' end,
       case when f <> '' then format('and stk.stuck_level = %L', f) else '' end,
       case when f <> '' then 'stk.stuck_days' else '0' end) into res;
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
  lat text := public.rr_stuck_lateral_sql('r', public.rr_today());
begin
  if p_col is null or p_col <> all (array['lead','r1','lusu','r2','ob']) then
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
  $q$, public.rr_board_card_sql(), public.rr_board_where(p_filters, p_q), public.rr_board_col_sql(), lat,
       case when f <> '' then lat else '' end,
       case when f <> '' then format('and stk.stuck_level = %L', f) else '' end,
       case when f <> '' then 'stk.stuck_days' else '0' end)
  into res
  using p_col, greatest(0, coalesce(p_offset, 0)), least(200, greatest(1, coalesce(p_limit, 30)));
  return res;
end $$;

revoke all on function public.rr_board_stuck_filter(jsonb) from public, anon;
grant execute on function public.rr_board_stuck_filter(jsonb) to authenticated, service_role;
