-- 0090_gen_code_lpad.sql – Sửa gen_candidate_code khi số thứ tự từ 100 trở lên.
-- Lỗi cũ (0007): lpad(n::text, 2, '0') của Postgres CẮT chuỗi dài hơn 2 ký tự (100 -> '10'),
-- nên PIC đã dùng hết 01..99 thì vòng lặp không bao giờ thoát, còn thiếu số thì bị lấp lại số cũ.
-- Không đổi dữ liệu. Chạy lại an toàn. Hoàn tác: supabase/rollback/0090_gen_code_lpad_rollback.sql.
create or replace function public.gen_candidate_code(p_pic text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_prefix text := btrim(split_part(coalesce(p_pic, ''), '-', 1));
  v_base text;
  v_max bigint;
  v_n bigint;
  v_code text;
begin
  if v_prefix = '' then return ''; end if;
  v_base := v_prefix || '00';
  select coalesce(max(substr(candidate_code, length(v_base) + 1)::bigint), 0) into v_max
    from public.recruitment_records
   where pic = p_pic and starts_with(candidate_code, v_base)
     and substr(candidate_code, length(v_base) + 1) ~ '^[0-9]+$';
  v_n := v_max + 1;
  loop
    v_code := v_base || lpad(v_n::text, greatest(2, length(v_n::text)), '0');
    exit when not exists (select 1 from public.recruitment_records where candidate_code = v_code);
    v_n := v_n + 1;
  end loop;
  return v_code;
end $$;
