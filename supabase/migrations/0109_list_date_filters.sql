-- 0109_list_date_filters.sql – list_candidates (0067): lọc khoảng ngày riêng cho R1, R2, OB.
-- p_filters.r1_date_from / r1_date_to, r2_date_from / r2_date_to, ob_date_from / ob_date_to (YYYY-MM-DD, tính cả hai đầu).
-- Ô "Khoảng ngày (V1 / OB)" cũ giữ nguyên. Không đổi dữ liệu, chạy lại không đổi gì thêm.
-- Hoàn tác: supabase/rollback/0109_list_date_filters_rollback.sql.
do $mig$
declare
  d text := replace(pg_get_functiondef('public.list_candidates(int,int,text,text,text,jsonb,text,text,text,boolean,boolean,text,text)'::regprocedure), E'\r', '');
  a constant text := '    if p_filters ->> ''stuck'' in (''stuck'', ''treo'') then';
  n constant text := $new$    -- 0109: khoảng ngày từng vòng
    foreach k in array array['r1_date','r2_date','ob_date'] loop
      if p_filters ->> (k || '_from') ~ '^\d{4}-\d{2}-\d{2}$' then v_where := v_where || format(' and %I >= %L::date', k, p_filters ->> (k || '_from')); end if;
      if p_filters ->> (k || '_to') ~ '^\d{4}-\d{2}-\d{2}$' then v_where := v_where || format(' and %I <= %L::date', k, p_filters ->> (k || '_to')); end if;
    end loop;
$new$;
begin
  if position('0109: khoảng ngày' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception '0109: list_candidates does not match 0067'; end if;
  execute replace(d, a, n || a);
end $mig$;
