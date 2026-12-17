-- 0089: đồng bộ tạm Master (Google Sheet) -> web trong giai đoạn chuyển đổi 18–26/12/2026.
-- So 3 bên theo từng ô: "lần đọc trước" (sheet_sync_state.vals) / Sheet bây giờ / web bây giờ.
-- Chỉ ghi ô mà Sheet vừa đổi VÀ web còn bằng lần đọc trước. Web đã tự sửa thì giữ web. Không xóa hồ sơ nào.

create table public.sheet_sync_state (
  code       text primary key,
  vals       jsonb not null,
  hash       text not null default '',
  updated_at timestamptz not null default now()
);

create table public.sheet_sync_issues (
  code       text not null,
  kind       text not null,
  detail     text not null,
  row_number int,
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now(),
  primary key (code, kind, detail)
);

alter table public.sheet_sync_state enable row level security;
alter table public.sheet_sync_issues enable row level security;
revoke all on public.sheet_sync_state, public.sheet_sync_issues from public, anon, authenticated;
grant select, insert, update, delete on public.sheet_sync_state, public.sheet_sync_issues to service_role;

-- p_items: [{code, row, hash, vals, bad: [cột lỗi], reject: 'lý do không được thêm mới' | null, created_at}]
-- p_dry = true: chạy y hệt rồi hoàn tác, chỉ trả số liệu.
create or replace function public.sheet_sync_apply(p_items jsonb, p_dry boolean)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  adm public.profiles;
  bid bigint;
  it jsonb; st public.sheet_sync_state; res jsonb;
  v_code text; v_row int; v_new jsonb; v_base jsonb; k text;
  rid bigint; cv text; ov text; nv text; clean boolean; relink boolean;
  n_new int := 0; n_cells int; total_cells int := 0; n_kept int := 0;
  fields jsonb := '{}'; issues jsonb := '{}';
  found_issues jsonb := '[]'; row_issues jsonb;
  out_ jsonb;
begin
  select * into adm from public.profiles where role = 'admin' and active order by created_at limit 1;
  if adm.id is null then raise exception 'Không thấy tài khoản admin.'; end if;

  begin
    for it in select * from jsonb_array_elements(p_items) loop
      v_code := it ->> 'code';
      v_row := (it ->> 'row')::int;
      v_new := it -> 'vals';
      row_issues := '[]';
      st := null;
      select * into st from public.sheet_sync_state s where s.code = v_code for update;
      rid := null;
      select r.id into rid from public.recruitment_records r where r.candidate_code = v_code for update;

      if st.code is null then
        if rid is not null then
          row_issues := row_issues || jsonb_build_array(jsonb_build_array('trung_ma', 'Mã đã có trên web nhưng không đến từ Sheet, không đụng.'));
        elsif it ->> 'reject' is not null then
          row_issues := row_issues || jsonb_build_array(jsonb_build_array('loi', it ->> 'reject'));
        else
          if bid is null then
            insert into public.import_batches (source, note, created_by)
              values ('sheet-sync', 'Đồng bộ Master từ Google Sheet', adm.id) returning id into bid;
          end if;
          begin
            res := public.import_records(adm.id, bid, jsonb_build_array(jsonb_build_object(
              'index', 0, 'values', v_new, 'created_at', it ->> 'created_at', 'sheet', 'Master', 'row_number', v_row)));
            if (res ->> 'imported')::int = 1 then
              n_new := n_new + 1;
              insert into public.sheet_sync_state (code, vals, hash) values (v_code, v_new, it ->> 'hash');
            else
              row_issues := row_issues || jsonb_build_array(jsonb_build_array('loi', (res -> 'rejected' -> 0 -> 'errors')::text));
            end if;
          exception when others then
            row_issues := row_issues || jsonb_build_array(jsonb_build_array('loi', sqlerrm));
          end;
        end if;

      elsif rid is null then
        row_issues := row_issues || jsonb_build_array(jsonb_build_array('mat_tren_web', 'Đã bị xóa trên web, không tạo lại.'));

      elsif coalesce(st.vals ->> 'full_name', '') <> '' and coalesce(st.vals ->> 'phone', '') <> ''
            and lower(coalesce(st.vals ->> 'full_name', '')) <> lower(coalesce(v_new ->> 'full_name', ''))
            and coalesce(st.vals ->> 'phone', '') <> coalesce(v_new ->> 'phone', '') then
        row_issues := row_issues || jsonb_build_array(jsonb_build_array('doi_nguoi', 'Tên và SĐT cùng đổi dưới một mã, nghi lệch dòng. Không cập nhật.'));

      else
        v_base := st.vals;
        clean := true; relink := false; n_cells := 0;
        for k in select jsonb_object_keys(st.vals || v_new) loop
          if k = 'candidate_code' then continue; end if;
          if not (k = 'pic' or k = any (public.rr_writable_columns())) then continue; end if;
          if coalesce(it -> 'bad', '[]') ? k then
            clean := false;
            row_issues := row_issues || jsonb_build_array(jsonb_build_array('loi', k || ': giá trị không hợp lệ'));
            continue;
          end if;
          if coalesce(st.vals ->> k, '') = coalesce(v_new ->> k, '') then continue; end if;
          begin
            execute format($q$
              select coalesce(r.%1$I::text, ''),
                     coalesce((jsonb_populate_record(null::public.recruitment_records, $2)).%1$I::text, ''),
                     coalesce((jsonb_populate_record(null::public.recruitment_records, $3)).%1$I::text, '')
              from public.recruitment_records r where r.id = $1 $q$, k)
              into cv, ov, nv
              using rid, jsonb_build_object(k, st.vals -> k), jsonb_build_object(k, v_new -> k);
            if cv = nv then
              null;
            elsif cv <> ov then
              n_kept := n_kept + 1;
              row_issues := row_issues || jsonb_build_array(jsonb_build_array('lech', k || ': web và Sheet cùng sửa, giữ web'));
            else
              execute format($q$
                update public.recruitment_records r
                set %1$I = (jsonb_populate_record(r, $2)).%1$I, updated_at = now(), updated_by = $3
                where r.id = $1 $q$, k) using rid, jsonb_build_object(k, v_new -> k), adm.id;
              insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
                values (adm.id, adm.username, adm.role, 'IMPORT', rid, v_code,
                        jsonb_build_object(k, jsonb_build_object('old', coalesce(st.vals ->> k, ''), 'new', coalesce(v_new ->> k, ''))));
              if k in ('phone', 'full_name') then relink := true; end if;
              n_cells := n_cells + 1;
              fields := jsonb_set(fields, array[k], to_jsonb(coalesce((fields ->> k)::int, 0) + 1));
            end if;
            v_base := jsonb_set(v_base, array[k], coalesce(v_new -> k, 'null'));
          exception when others then
            clean := false;
            row_issues := row_issues || jsonb_build_array(jsonb_build_array('loi', k || ': ' || sqlerrm));
          end;
        end loop;
        if relink then
          update public.recruitment_records set applicant_id = public.link_applicant(phone, full_name) where id = rid;
        end if;
        total_cells := total_cells + n_cells;
        update public.sheet_sync_state s
          set vals = v_base, hash = case when clean then it ->> 'hash' else '' end, updated_at = now()
          where s.code = v_code;
      end if;

      found_issues := found_issues || coalesce((
        select jsonb_agg(jsonb_build_object('code', v_code, 'row', v_row, 'kind', x ->> 0, 'detail', left(x ->> 1, 400)))
        from jsonb_array_elements(row_issues) x), '[]');
    end loop;

    insert into public.sheet_sync_issues (code, kind, detail, row_number)
      select distinct on (x ->> 'code', x ->> 'kind', x ->> 'detail') x ->> 'code', x ->> 'kind', x ->> 'detail', (x ->> 'row')::int
      from jsonb_array_elements(found_issues) x
    on conflict (code, kind, detail) do update set last_seen = now(), row_number = excluded.row_number;

    select coalesce(jsonb_object_agg(kind, n), '{}') into issues
      from (select x ->> 'kind' as kind, count(*) as n from jsonb_array_elements(found_issues) x group by 1) g;
    out_ := jsonb_build_object('new', n_new, 'cells', total_cells, 'kept', n_kept, 'fields', fields, 'issues', issues);
    if p_dry then raise exception 'dry' using errcode = 'SYDRY'; end if;
  exception when sqlstate 'SYDRY' then
    null;
  end;
  return out_;
end $$;

revoke all on function public.sheet_sync_apply(jsonb, boolean) from public, anon, authenticated;
grant execute on function public.sheet_sync_apply(jsonb, boolean) to service_role;
