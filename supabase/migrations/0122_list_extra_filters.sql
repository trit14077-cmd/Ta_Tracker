-- 0122_list_extra_filters.sql – bảng Ứng viên: TA tự thêm ô lọc theo trường bất kỳ.
-- p_filters.extra = {"<cột>": {"in":[..], "like":"..", "from":"..", "to":"..", "has":true|false}}; các điều kiện nối bằng "và".
-- Chỉ nhận cột trong danh sách của rr_extra_filter_sql, cột lạ bỏ qua. Quyền xem hồ sơ (RLS) không đổi.
-- Không đổi dữ liệu, chạy lại không đổi gì thêm. Cần 0121.
-- Hoàn tác: supabase/rollback/0122_list_extra_filters_rollback.sql.
create or replace function public.rr_extra_filter_sql(p jsonb)
returns text
language plpgsql immutable set search_path = ''
as $$
declare
  w text := '';
  k text;
  x jsonb;
  c text;
  t text;
begin
  if jsonb_typeof(p) is distinct from 'object' then return ''; end if;
  for k, x in select key, value from jsonb_each(p) loop
    continue when jsonb_typeof(x) <> 'object';
    c := quote_ident(k);
    if k = any (array['created_at','r1_date','r2_date','ob_date','contract_signed_date','attrition_date','wd_deadline']) then
      if k = 'created_at' then c := '(created_at at time zone ''Asia/Ho_Chi_Minh'')::date'; end if;
      if x ->> 'from' ~ '^\d{4}-\d{2}-\d{2}$' then w := w || format(' and %s >= %L::date', c, x ->> 'from'); end if;
      if x ->> 'to' ~ '^\d{4}-\d{2}-\d{2}$' then w := w || format(' and %s <= %L::date', c, x ->> 'to'); end if;
      t := c || ' is not null';
    elsif k = any (array['basic_salary','meal_allowance','fmcg_allowance','probation_pct','current_salary','salary_expectation']) then
      if x ->> 'from' ~ '^\d{1,14}(\.\d+)?$' then w := w || format(' and %s >= %L::numeric', c, x ->> 'from'); end if;
      if x ->> 'to' ~ '^\d{1,14}(\.\d+)?$' then w := w || format(' and %s <= %L::numeric', c, x ->> 'to'); end if;
      t := c || ' is not null';
    elsif k = any (array['candidate_code','full_name','phone','email','rank','region','location','unit','dept','sub_source',
        'r1_time','r1_sub_status','r1_note','r2_time','r2_sub_status','r2_note','r2_interviewer','ob_sub_status','hire_type','ob_note',
        'probation_period','emp_id','probation_contract_type','probation_contract','drive_upload','edu_certificate','health_check',
        'id_card','resume','forklift_cert','doc_note','attrition_reason','attrition_note','cutoff','gender','birth','address','cv_link','cv_file',
        'contract_sign_status','salary_pay_status','wd_status','wd_note','education_level','experience_years','experience_summary','offer_status']) then
      if jsonb_typeof(x -> 'in') = 'array' and jsonb_array_length(x -> 'in') > 0 then
        w := w || format(' and coalesce(%s, '''') = any (%L::text[])', c, array(select jsonb_array_elements_text(x -> 'in')));
      end if;
      if btrim(coalesce(x ->> 'like', '')) <> '' then
        w := w || format(' and lower(%s) like %L', c,
          '%' || replace(replace(replace(lower(btrim(x ->> 'like')), '\', '\\'), '%', '\%'), '_', '\_') || '%');
      end if;
      t := format('btrim(coalesce(%s, '''')) <> ''''', c);
    else
      continue;
    end if;
    if x -> 'has' = 'true'::jsonb then w := w || ' and ' || t;
    elsif x -> 'has' = 'false'::jsonb then w := w || ' and not (' || t || ')'; end if;
  end loop;
  return w;
end $$;
revoke all on function public.rr_extra_filter_sql(jsonb) from public, anon;
grant execute on function public.rr_extra_filter_sql(jsonb) to authenticated, service_role;

do $mig$
declare
  d text := replace(pg_get_functiondef('public.list_candidates(int,int,text,text,text,jsonb,text,text,text,boolean,boolean,text,text)'::regprocedure), E'\r', '');
  a constant text := '    -- 0121: nhiều giá trị';
  s constant text := $a$      if coalesce(p_filters ->> k, '') <> '' then v_where := v_where || format(' and %I = %L', k, p_filters ->> k); end if;$a$;
begin
  if position('rr_extra_filter_sql' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception '0122: list_candidates does not match 0121'; end if;
  -- 0120 áp sau 0121: vòng lặp Workday cũng nhận nhiều giá trị
  d := replace(d, s, $a$      if jsonb_typeof(p_filters -> k) = 'array' then
        if jsonb_array_length(p_filters -> k) > 0 then v_where := v_where || format(' and %I = any (%L::text[])', k, array(select jsonb_array_elements_text(p_filters -> k))); end if;
      elsif coalesce(p_filters ->> k, '') <> '' then v_where := v_where || format(' and %I = %L', k, p_filters ->> k); end if;$a$);
  execute replace(d, a, E'    v_where := v_where || public.rr_extra_filter_sql(p_filters -> ''extra'');\n' || a);
end $mig$;
