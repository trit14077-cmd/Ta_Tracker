-- 0121_list_multi_filters.sql – bảng Ứng viên: mỗi ô lọc chọn được nhiều giá trị.
-- list_candidates: p_filters.<ô> nhận chuỗi (như cũ) hoặc mảng chuỗi (khớp một trong các giá trị);
--   thêm p_filters.tenor dạng mảng; p_filters.loss nhận mảng nhóm lý do.
-- board_counts: p_pic nhận nhiều PIC nối bằng ký tự chr(31) (số trên thẻ KPI khớp với bảng).
-- Không đổi dữ liệu, chạy lại không đổi gì thêm. Áp trước hay sau 0120 đều được.
-- Hoàn tác: supabase/rollback/0121_list_multi_filters_rollback.sql.
do $mig$
declare
  d text := replace(pg_get_functiondef('public.list_candidates(int,int,text,text,text,jsonb,text,text,text,boolean,boolean,text,text)'::regprocedure), E'\r', '');
  b text := replace(pg_get_functiondef('public.board_counts(text)'::regprocedure), E'\r', '');
  p text[];
  pairs constant text[] := array[
    array[$a$      if coalesce(p_filters ->> k, '') <> '' then v_where := v_where || format(' and %I = %L', k, p_filters ->> k); end if;$a$,
          $a$      if jsonb_typeof(p_filters -> k) = 'array' then
        if jsonb_array_length(p_filters -> k) > 0 then v_where := v_where || format(' and %I = any (%L::text[])', k, array(select jsonb_array_elements_text(p_filters -> k))); end if;
      elsif coalesce(p_filters ->> k, '') <> '' then v_where := v_where || format(' and %I = %L', k, p_filters ->> k); end if;$a$],
    array[$a$  v_loss text;$a$, $a$  v_loss text[];$a$],
    array[$a$    v_loss := p_filters ->> 'loss';$a$,
          $a$    -- 0121: nhiều giá trị
    if jsonb_typeof(p_filters -> 'tenor') = 'array' and jsonb_array_length(p_filters -> 'tenor') > 0 then
      v_where := v_where || format(' and tenor = any (%L::text[])', array(select jsonb_array_elements_text(p_filters -> 'tenor')));
    end if;
    v_loss := array(select x from jsonb_array_elements_text(case jsonb_typeof(p_filters -> 'loss') when 'array' then p_filters -> 'loss' when 'string' then jsonb_build_array(p_filters -> 'loss') else '[]'::jsonb end) x
                     where x in ('company', 'candidate', 'contact', 'other'));$a$],
    array[$a$    if v_loss in ('company', 'candidate', 'contact', 'other') then$a$, $a$    if cardinality(v_loss) > 0 then$a$],
    array[$a$ = %1$L)$a$, $a$ = any (%1$L::text[]))$a$]
  ];
  o constant text := $a$format(' and r.pic = %L', p_pic)$a$;
begin
  if position('0121: nhiều giá trị' in d) = 0 then
    foreach p slice 1 in array pairs loop
      if position(replace(p[1], E'\r', '') in d) = 0 then raise exception '0121: list_candidates does not match 0109'; end if;
      d := replace(d, replace(p[1], E'\r', ''), replace(p[2], E'\r', ''));
    end loop;
    execute d;
  end if;
  if position('chr(31)' in b) = 0 then
    if position(o in b) = 0 then raise exception '0121: board_counts does not match 0014'; end if;
    execute replace(b, o, $a$format(' and r.pic = any (%L::text[])', string_to_array(p_pic, chr(31)))$a$);
  end if;
end $mig$;
