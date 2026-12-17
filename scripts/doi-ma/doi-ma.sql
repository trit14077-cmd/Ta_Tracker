-- Đổi mã ứng viên từ Sheet sang mã web theo PIC. Chạy qua doi-ma.sh (tự bọc begin ... commit/rollback).
-- Đổi: hồ sơ đến từ import/đồng bộ (import_batch_id có giá trị), có PIC, mã chưa đúng dạng <mã PIC>00<số>.
-- Không đổi: mã nhân viên (emp_id), hồ sơ tạo trên web, hồ sơ chưa có PIC, lịch sử audit_logs cũ.
\pset pager off
do $$
begin
  if position('greatest(2' in pg_get_functiondef('public.gen_candidate_code(text)'::regprocedure)) = 0 then
    raise exception 'Chua ap 0090.';
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'rr_block_legacy_code') then
    raise exception 'Chua ap 0091.';
  end if;
end $$;

lock table public.recruitment_records in share row exclusive mode;

create temp table doi_ma_map (id bigint primary key, pic text, ma_cu text, ma_moi text, ho_ten text) on commit drop;

do $$
declare r record; v_new text;
begin
  for r in
    select id, pic, candidate_code, full_name
      from public.recruitment_records x
     where x.import_batch_id is not null
       and coalesce(x.legacy_code, '') = ''
       and btrim(split_part(coalesce(x.pic, ''), '-', 1)) <> ''
       and not (starts_with(x.candidate_code, btrim(split_part(x.pic, '-', 1)) || '00')
                and substr(x.candidate_code, length(btrim(split_part(x.pic, '-', 1))) + 3) ~ '^[0-9]+$')
     order by x.pic, x.created_at, x.id
  loop
    v_new := public.gen_candidate_code(r.pic);
    update public.recruitment_records set legacy_code = r.candidate_code, candidate_code = v_new where id = r.id;
    insert into doi_ma_map values (r.id, r.pic, r.candidate_code, v_new, r.full_name);
  end loop;
end $$;

update public.do_not_rehire d set candidate_code = m.ma_moi from doi_ma_map m where d.record_id = m.id;

insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
select null, 'system', 'admin', 'CODE_CHANGE', id, ma_moi,
       jsonb_build_object('candidate_code', jsonb_build_object('old', ma_cu, 'new', ma_moi))
  from doi_ma_map;

\echo '===== So ho so doi ma, theo PIC'
select pic, count(*) as so_ho_so, min(ma_moi) as vi_du_ma_moi from doi_ma_map group by pic order by pic;
select count(*) as tong_doi from doi_ma_map;
\echo '===== Khong doi'
select case
         when coalesce(legacy_code, '') <> '' then 'da doi ma'
         when btrim(split_part(coalesce(pic, ''), '-', 1)) = '' then 'chua co PIC'
         when import_batch_id is null then 'tao tren web'
         else 'ma Sheet da dung dang web'
       end as ly_do, count(*)
  from public.recruitment_records r
 where not exists (select 1 from doi_ma_map m where m.id = r.id)
 group by 1 order by 1;

\copy (select ma_cu, ma_moi, pic, ho_ten from doi_ma_map order by pic, ma_moi) to '/tmp/doi-ma-map.csv' csv header
