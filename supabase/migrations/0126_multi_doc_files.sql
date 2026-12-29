-- 0126_multi_doc_files: mỗi loại giấy tờ (bằng cấp, khám sức khỏe, CCCD, sơ yếu lý lịch, bằng lái xe nâng) giữ được nhiều file (góp ý 28/12/2026).
--  - Tải lên = THÊM file (tối đa 20/loại), không còn thay file cũ. CV vẫn 1 file, Salary Proposal / Payslips như cũ.
--  - Cột giấy tờ trên hồ sơ vẫn là "<drive id>|<tên>" của file MỚI NHẤT, nên bảng, bộ lọc, kiểm tra giấy tờ bắt buộc không đổi.
--  - Xóa: có p_file_id thì xóa đúng file đó; không có (web cũ) thì chỉ xóa file đang ghi ở cột. Còn file khác thì cột chuyển sang file mới nhất còn lại.
--  - file_list trả thêm "documents". Quyền không đổi (vẫn qua app.file_record / app.manages).
-- Hoàn tác: supabase/rollback/0126_multi_doc_files_rollback.sql.

-- Mọi file giấy tờ của hồ sơ. id null = giấy tờ từ hệ cũ chỉ có ở cột, chưa có dòng record_files.
create or replace function app.file_docs(p_record_id bigint) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(x.j order by x.at, x.id), '[]'::jsonb) from (
    select app.file_json(f) as j, f.uploaded_at as at, f.id
      from public.record_files f
     where f.record_id = p_record_id and f.kind = any (app.file_doc_kinds()) and f.deleted_at is null
    union all
    select jsonb_build_object('id', null, 'candidate_id', r.id, 'kind', k, 'file_name', substr(v, position('|' in v) + 1), 'size', 0, 'uploaded_by', '', 'uploaded_at', ''),
           '-infinity'::timestamptz, 0
      from public.recruitment_records r, unnest(app.file_doc_kinds()) k, lateral (select coalesce(to_jsonb(r) ->> k, '') as v) c
     where r.id = p_record_id and position('|' in v) > 0
       and not exists (select 1 from public.record_files f where f.record_id = r.id and f.kind = k and f.deleted_at is null and f.drive_file_id = split_part(v, '|', 1))
  ) x
$$;
revoke all on function app.file_docs(bigint) from public, anon, authenticated;

do $mig$
declare d text; n text;
begin
  d := pg_get_functiondef('public.file_list(uuid,bigint)'::regprocedure);
  if position('app.file_docs' in d) > 0 then return; end if;
  n := replace(d, $q$'attachments', coalesce(($q$, $q$'documents', app.file_docs(p_record_id), 'attachments', coalesce(($q$);
  if n = d then raise exception '0126: pattern not found in public.file_list'; end if;
  execute n;
end $mig$;

create or replace function public.file_attach(p_actor uuid, p_record_id bigint, p_kind text, p_drive_id text, p_name text,
                                              p_size bigint, p_mime text, p_replace_id bigint default null, p_id bigint default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := public.rpc_actor(p_actor);
  v_rec public.recruitment_records;
  v_old text := '';
  v_new text;
  v_file public.record_files;
  v_count int;
  v_trash text[] := '{}';
  v_label text := case p_kind when 'salary_proposal' then 'Salary Proposal' when 'payslip' then 'Payslips' else p_kind end;
begin
  if p_kind not in ('cv','edu_certificate','health_check','id_card','resume','forklift_cert','salary_proposal','payslip') then
    raise exception 'INVALID_KIND' using errcode = 'PT422', detail = 'Loại file không hợp lệ.';
  end if;
  if coalesce(btrim(p_drive_id), '') = '' or coalesce(btrim(p_name), '') = '' then
    raise exception 'VALIDATION_FAILED' using errcode = 'PT422', detail = 'Thiếu thông tin file.';
  end if;
  v_rec := app.file_record(v_actor, p_record_id);

  if p_kind in ('salary_proposal','payslip') then
    if p_replace_id is not null then
      select * into v_file from public.record_files
       where id = p_replace_id and record_id = p_record_id and kind = p_kind and deleted_at is null for update;
      if v_file.id is null then
        raise exception 'NOT_FOUND' using errcode = 'PT404', detail = 'Không tìm thấy file.';
      end if;
      v_old := v_file.file_name;
      v_trash := array[v_file.drive_file_id];
      update public.record_files
         set drive_file_id = btrim(p_drive_id), file_name = btrim(p_name), size = greatest(coalesce(p_size, 0), 0),
             mime = coalesce(p_mime, ''), uploaded_by = v_actor.id, uploaded_at = now()
       where id = v_file.id returning * into v_file;
      v_new := 'Thay bằng ' || v_file.file_name;
    else
      select count(*) into v_count from public.record_files where record_id = p_record_id and kind = p_kind and deleted_at is null;
      if v_count >= 20 then
        raise exception 'TOO_MANY' using errcode = 'PT400', detail = 'Mỗi hồ sơ tối đa 20 file ' || v_label || '. Hãy xóa bớt file cũ.';
      end if;
      if p_id is null then
        insert into public.record_files (record_id, kind, drive_file_id, file_name, size, mime, uploaded_by)
        values (p_record_id, p_kind, btrim(p_drive_id), btrim(p_name), greatest(coalesce(p_size, 0), 0), coalesce(p_mime, ''), v_actor.id)
        returning * into v_file;
      else
        insert into public.record_files (id, record_id, kind, drive_file_id, file_name, size, mime, uploaded_by)
        overriding system value
        values (p_id, p_record_id, p_kind, btrim(p_drive_id), btrim(p_name), greatest(coalesce(p_size, 0), 0), coalesce(p_mime, ''), v_actor.id)
        returning * into v_file;
      end if;
      v_new := 'Tải lên ' || v_file.file_name;
    end if;
    insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
    values (v_actor.id, v_actor.username, v_actor.role, 'ATTACHMENT', p_record_id, v_rec.candidate_code,
            jsonb_build_object(p_kind, jsonb_build_object('old', coalesce(v_old, ''), 'new', v_new)));
  elsif p_kind = any (app.file_doc_kinds()) then
    -- giấy tờ chuyển từ hệ cũ chỉ có ở cột ("<drive id>|<tên>"): ghi thành dòng riêng để không mất khi thêm file mới
    v_old := coalesce(to_jsonb(v_rec) ->> p_kind, '');
    if position('|' in v_old) > 0 and not exists (select 1 from public.record_files where record_id = p_record_id and kind = p_kind
                                                    and deleted_at is null and drive_file_id = split_part(v_old, '|', 1)) then
      insert into public.record_files (record_id, kind, drive_file_id, file_name, uploaded_at)
      values (p_record_id, p_kind, split_part(v_old, '|', 1), substr(v_old, position('|' in v_old) + 1), v_rec.created_at);
    end if;
    select count(*) into v_count from public.record_files where record_id = p_record_id and kind = p_kind and deleted_at is null;
    if v_count >= 20 then
      raise exception 'TOO_MANY' using errcode = 'PT400', detail = 'Mỗi loại giấy tờ tối đa 20 file. Hãy xóa bớt file cũ.';
    end if;
    insert into public.record_files (record_id, kind, drive_file_id, file_name, size, mime, uploaded_by, uploaded_at)
    values (p_record_id, p_kind, btrim(p_drive_id), btrim(p_name), greatest(coalesce(p_size, 0), 0), coalesce(p_mime, ''), v_actor.id, clock_timestamp())
    returning * into v_file;
    v_new := v_file.drive_file_id || '|' || v_file.file_name;
    execute format('update public.recruitment_records set %I = $1, row_version = row_version + 1, updated_at = now(), updated_by = $2 where id = $3', p_kind)
      using v_new, v_actor.id, p_record_id;
    -- nhật ký: đã có file thì đây là thêm, không phải thay
    insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
    values (v_actor.id, v_actor.username, v_actor.role, 'UPDATE', p_record_id, v_rec.candidate_code,
            jsonb_build_object(p_kind, jsonb_build_object('old', case when v_count > 0 then '' else v_old end, 'new', v_new)));
  else
    v_old := coalesce((select file_name from public.record_files where record_id = p_record_id and kind = 'cv' and deleted_at is null
                        order by uploaded_at desc, id desc limit 1), '');
    with d as (update public.record_files set deleted_at = now()
                where record_id = p_record_id and kind = 'cv' and deleted_at is null returning drive_file_id)
    select coalesce(array_agg(drive_file_id), '{}') into v_trash from d;
    insert into public.record_files (record_id, kind, drive_file_id, file_name, size, mime, uploaded_by)
    values (p_record_id, p_kind, btrim(p_drive_id), btrim(p_name), greatest(coalesce(p_size, 0), 0), coalesce(p_mime, ''), v_actor.id)
    returning * into v_file;
    insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
    values (v_actor.id, v_actor.username, v_actor.role, 'UPDATE', p_record_id, v_rec.candidate_code,
            jsonb_build_object('cv_file', jsonb_build_object('old', v_old, 'new', v_file.file_name)));
  end if;

  return jsonb_build_object('file', app.file_json(v_file), 'record', app.file_record_json(p_record_id), 'trash', to_jsonb(v_trash));
end $$;
revoke all on function public.file_attach(uuid, bigint, text, text, text, bigint, text, bigint, bigint) from public, anon, authenticated;
grant execute on function public.file_attach(uuid, bigint, text, text, text, bigint, text, bigint, bigint) to service_role;

create or replace function public.file_remove(p_actor uuid, p_record_id bigint, p_kind text, p_file_id bigint default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := public.rpc_actor(p_actor);
  v_rec public.recruitment_records;
  v_old text;
  v_field text;
  v_col text;
  v_next text;
  v_trash text[] := '{}';
  v_action text := 'UPDATE';
begin
  v_rec := app.file_record(v_actor, p_record_id);
  if p_file_id is not null then
    select kind into p_kind from public.record_files where id = p_file_id and record_id = p_record_id;
  end if;
  if p_kind in ('salary_proposal','payslip') then
    update public.record_files set deleted_at = now()
     where id = p_file_id and record_id = p_record_id and kind = p_kind and deleted_at is null
    returning file_name, array[drive_file_id] into v_old, v_trash;
    v_field := p_kind;
    v_action := 'ATTACHMENT';
  elsif p_kind = 'cv' then
    with d as (
      update public.record_files set deleted_at = now()
       where record_id = p_record_id and kind = 'cv' and deleted_at is null returning file_name, uploaded_at, id, drive_file_id)
    select (array_agg(file_name order by uploaded_at desc, id desc))[1], coalesce(array_agg(drive_file_id), '{}') into v_old, v_trash from d;
    v_field := 'cv_file';
  elsif p_kind = any (app.file_doc_kinds()) then
    v_field := p_kind;
    v_col := coalesce(to_jsonb(v_rec) ->> p_kind, '');
    update public.record_files set deleted_at = now()
     where record_id = p_record_id and kind = p_kind and deleted_at is null
       and (case when p_file_id is not null then id = p_file_id else drive_file_id = split_part(v_col, '|', 1) end)
    returning drive_file_id || '|' || file_name, array[drive_file_id] into v_old, v_trash;
    -- không có dòng nào khớp: giấy tờ hệ cũ chỉ có ở cột (có file hoặc chỉ ghi "Yes")
    if v_old is null and p_file_id is null and v_col <> '' then
      v_old := v_col;
      v_trash := case when position('|' in v_col) > 0 then array[split_part(v_col, '|', 1)] else '{}' end;
    end if;
    if split_part(v_old, '|', 1) = split_part(v_col, '|', 1) and v_col <> '' then
      v_next := coalesce((select drive_file_id || '|' || file_name from public.record_files
                           where record_id = p_record_id and kind = p_kind and deleted_at is null order by uploaded_at desc, id desc limit 1), '');
    else
      v_next := v_col;
    end if;
    -- luôn tăng row_version để màn hình đang mở biết hồ sơ đã đổi
    if v_old is not null then
      execute format('update public.recruitment_records set %I = $1, row_version = row_version + 1, updated_at = now(), updated_by = $2 where id = $3', p_kind)
        using v_next, v_actor.id, p_record_id;
    end if;
  else
    raise exception 'INVALID_KIND' using errcode = 'PT422', detail = 'Loại file không hợp lệ.';
  end if;
  if coalesce(v_old, '') = '' then
    raise exception 'NOT_FOUND' using errcode = 'PT404', detail = 'Không tìm thấy file.';
  end if;
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (v_actor.id, v_actor.username, v_actor.role, v_action, p_record_id, v_rec.candidate_code,
          jsonb_build_object(v_field, jsonb_build_object('old', v_old, 'new', '')));
  return jsonb_build_object('record', app.file_record_json(p_record_id), 'trash', to_jsonb(coalesce(v_trash, '{}')));
end $$;
