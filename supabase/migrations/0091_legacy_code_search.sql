-- 0091_legacy_code_search.sql – Chuẩn bị đổi mã ứng viên từ Sheet sang mã web (scripts/doi-ma).
--   1. Tìm kiếm ở danh sách và bảng Kanban khớp thêm mã cũ (legacy_code).
--   2. Chặn tạo / import hồ sơ bằng một mã đã là mã cũ của hồ sơ khác (import lại file Master cũ sẽ không đẻ hồ sơ trùng).
-- Không đổi dữ liệu: khi legacy_code còn trống thì mọi thứ chạy như trước. Chạy lại an toàn.
-- Hoàn tác: supabase/rollback/0091_legacy_code_search_rollback.sql.
do $mig$
declare
  f record; d text;
begin
  for f in select * from (values
    ('public.rr_board_where(jsonb,text)', 'r.'),
    ('public.list_candidates(integer,integer,text,text,text,jsonb,text,text,text,boolean,boolean,text,text)', '')
  ) t(sig, a) loop
    d := pg_get_functiondef(f.sig::regprocedure);
    if position('legacy_code' in d) > 0 then continue; end if;
    if position(format('lower(%scandidate_code) like %%L or', f.a) in d) = 0
       or position('v_like, v_like, v_like);' in d) = 0 then
      raise exception '0091: không thấy điều kiện tìm kiếm trong %', f.sig;
    end if;
    d := replace(d, format('lower(%scandidate_code) like %%L or', f.a),
                    format('lower(%1$scandidate_code) like %%L or lower(%1$slegacy_code) like %%L or', f.a));
    d := replace(d, 'v_like, v_like, v_like);', 'v_like, v_like, v_like, v_like);');
    execute d;
  end loop;
end $mig$;

create or replace function public.rr_block_legacy_code() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.recruitment_records where legacy_code = new.candidate_code and id is distinct from new.id) then
    raise exception 'Mã ứng viên "%" là mã cũ của một hồ sơ đã được đổi mã.', new.candidate_code using errcode = '23505';
  end if;
  return new;
end $$;
revoke all on function public.rr_block_legacy_code() from public, anon, authenticated;

drop trigger if exists rr_block_legacy_code on public.recruitment_records;
create trigger rr_block_legacy_code before insert or update of candidate_code on public.recruitment_records
  for each row execute function public.rr_block_legacy_code();
