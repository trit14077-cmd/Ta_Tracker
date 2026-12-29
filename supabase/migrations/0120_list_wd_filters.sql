-- 0120_list_wd_filters.sql – list_candidates: lọc theo Workday.
-- p_filters.wd_process, wd_step khớp đúng giá trị; pending_at chứa chuỗi đã gõ, không phân biệt hoa thường.
-- Không đổi dữ liệu, chạy lại không đổi gì thêm. Cần 0109.
-- Hoàn tác: supabase/rollback/0120_list_wd_filters_rollback.sql.
do $mig$
declare
  d text := replace(pg_get_functiondef('public.list_candidates(int,int,text,text,text,jsonb,text,text,text,boolean,boolean,text,text)'::regprocedure), E'\r', '');
  a constant text := '    if p_filters ->> ''stuck'' in (''stuck'', ''treo'') then';
  n constant text := $new$    -- 0120: lọc Workday
    foreach k in array array['wd_process','wd_step'] loop
      if coalesce(p_filters ->> k, '') <> '' then v_where := v_where || format(' and %I = %L', k, p_filters ->> k); end if;
    end loop;
    if btrim(coalesce(p_filters ->> 'pending_at', '')) <> '' then
      v_where := v_where || format(' and lower(pending_at) like %L',
        '%' || replace(replace(replace(lower(btrim(p_filters ->> 'pending_at')), '\', '\\'), '%', '\%'), '_', '\_') || '%');
    end if;
    -- 0120: hết
$new$;
begin
  if position('0120: lọc Workday' in d) > 0 then return; end if;
  if position('0109: khoảng ngày' in d) = 0 then raise exception '0120: list_candidates is missing 0109'; end if;
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception '0120: list_candidates does not match 0109'; end if;
  execute replace(d, a, replace(n, E'\r', '') || a);
end $mig$;
