-- 0094_sheet_sync_wd.sql – Đồng bộ tab "Follow WD" vào checklist WD và các ô mục 11.
-- p_items: [{emp, name, row, fields: {...}, steps: [{key, status, pending, note}]}]. p_dry = true: chỉ đếm.
-- Web thắng: ô chỉ ghi khi đang trống hoặc còn đúng giá trị lần trước đồng bộ đã ghi; checklist chỉ ghi khi
-- chưa ai bấm (các bước trên web còn đúng như lần trước đồng bộ đã ghi).
-- Chặn lệch dòng: cột gõ tay không đi theo QUERY, nên người đổi dòng mà nội dung đổi theo thì bỏ qua.
-- Hoàn tác: supabase/rollback/0094_sheet_sync_wd_rollback.sql.
create table if not exists public.sheet_sync_wd (
  emp_id     text primary key,
  row_no     int not null,
  hash       text not null,
  wrote      jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.sheet_sync_wd enable row level security;
revoke all on public.sheet_sync_wd from public, anon, authenticated;

create or replace function public.sheet_sync_wd(p_items jsonb, p_dry boolean) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  it jsonb; rec public.recruitment_records; st public.sheet_sync_wd;
  v_emp text; v_row int; v_hash text; v_id bigint; v_cnt int;
  k text; v text; cur text; fw jsonb; sw jsonb; now_steps jsonb; want jsonb; ch jsonb;
  n_match int := 0; n_cells int := 0; n_people int := 0; n_ticks int := 0;
  missing text[] := '{}'; shifted text[] := '{}'; kept text[] := '{}';
  before_rows jsonb := '{}';
begin
  -- Chụp vị trí/nội dung lần trước, để việc ghi state trong vòng lặp không làm sai phép so.
  select coalesce(jsonb_object_agg(emp_id, jsonb_build_object('row', row_no, 'hash', hash)), '{}')
    into before_rows from public.sheet_sync_wd;

  for it in select value from jsonb_array_elements(p_items) loop
    v_emp := it ->> 'emp';
    v_row := (it ->> 'row')::int;
    v_hash := md5((it -> 'fields')::text || (it -> 'steps')::text);

    select min(id), count(*) into v_id, v_cnt from public.recruitment_records where btrim(emp_id) = v_emp;
    if v_cnt <> 1 then missing := missing || v_emp; continue; end if;
    select * into rec from public.recruitment_records where id = v_id;
    if rec.is_archived or not exists (
      select 1 from (select public.rr_name_tokens(it ->> 'name') as a, public.rr_name_tokens(rec.full_name) as b) t
       where (t.a <@ t.b or t.b <@ t.a) and least(cardinality(t.a), cardinality(t.b)) >= 2)
    then missing := missing || v_emp; continue; end if;

    select * into st from public.sheet_sync_wd where emp_id = v_emp;
    if found then
      if st.row_no <> v_row and st.hash <> v_hash then shifted := shifted || v_emp; continue; end if;
    elsif (it -> 'fields') <> '{}' or (it -> 'steps') <> '[]' then
      if exists (select 1 from jsonb_each(before_rows) b where (b.value ->> 'row')::int = v_row and b.value ->> 'hash' = v_hash)
      then shifted := shifted || v_emp; continue; end if;
    end if;
    n_match := n_match + 1;

    fw := coalesce(st.wrote -> 'fields', '{}');
    sw := coalesce(st.wrote -> 'steps', '[]');
    ch := '{}';

    for k, v in select key, value from jsonb_each_text(it -> 'fields') loop
      if k not in ('contract_sign_status', 'salary_pay_status', 'wd_deadline', 'wd_note', 'wd_status', 'pending_at') then continue; end if;
      cur := coalesce(to_jsonb(rec) ->> k, '');
      if cur = v then continue; end if;
      if btrim(cur) <> '' and cur is distinct from (fw ->> k) then
        if not (v_emp = any (kept)) then kept := kept || v_emp; end if;
        continue;
      end if;
      -- Ô trống nhưng đồng bộ từng ghi đúng giá trị này: TA đã xóa, không điền lại.
      if btrim(cur) = '' and (fw ->> k) = v then continue; end if;
      ch := ch || jsonb_build_object(k, jsonb_build_object('old', cur, 'new', v));
      fw := fw || jsonb_build_object(k, v);
    end loop;

    select coalesce(jsonb_agg(jsonb_build_array(step_key, status) order by step_key), '[]')
      into now_steps from public.candidate_wd_steps where record_id = v_id;
    select coalesce(jsonb_agg(jsonb_build_array(x ->> 'key', x ->> 'status') order by x ->> 'key'), '[]')
      into want from jsonb_array_elements(it -> 'steps') x;

    if want <> '[]' and want <> sw then
      if now_steps <> sw or exists (
        select 1 from public.audit_logs l
         where l.record_id = v_id and l.actor_id is not null
           and l.changes ?| array['wd_status', 'wd_process', 'wd_step', 'pending_at'])
      then
        if not (v_emp = any (kept)) then kept := kept || v_emp; end if;
        want := sw;
      else
        n_ticks := n_ticks + 1;
        ch := ch || jsonb_build_object('wd_steps', jsonb_build_object('old', sw::text, 'new', want::text));
        if not p_dry then
          delete from public.candidate_wd_steps where record_id = v_id;
          insert into public.candidate_wd_steps (record_id, step_key, status, pending_at, note)
            select v_id, x ->> 'key', x ->> 'status', coalesce(x ->> 'pending', ''), coalesce(x ->> 'note', '')
              from jsonb_array_elements(it -> 'steps') x;
        end if;
        sw := want;
      end if;
    end if;

    if ch <> '{}' then
      n_people := n_people + 1;
      n_cells := n_cells + (select count(*) from jsonb_object_keys(ch) x where x <> 'wd_steps');
    end if;
    if p_dry then continue; end if;

    if ch - 'wd_steps' <> '{}' then
      update public.recruitment_records r
         set contract_sign_status = coalesce(ch -> 'contract_sign_status' ->> 'new', r.contract_sign_status),
             salary_pay_status    = coalesce(ch -> 'salary_pay_status' ->> 'new', r.salary_pay_status),
             wd_note              = coalesce(ch -> 'wd_note' ->> 'new', r.wd_note),
             wd_status            = coalesce(ch -> 'wd_status' ->> 'new', r.wd_status),
             pending_at           = coalesce(ch -> 'pending_at' ->> 'new', r.pending_at),
             wd_deadline          = coalesce((ch -> 'wd_deadline' ->> 'new')::date, r.wd_deadline),
             row_version = r.row_version + 1, updated_at = now()
       where r.id = v_id;
    end if;
    if ch <> '{}' then
      insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
        values (null, 'system', 'admin', 'IMPORT', v_id, rec.candidate_code, ch);
    end if;
    insert into public.sheet_sync_wd as s (emp_id, row_no, hash, wrote)
      values (v_emp, v_row, v_hash, jsonb_build_object('fields', fw, 'steps', sw))
      on conflict (emp_id) do update set row_no = excluded.row_no, hash = excluded.hash, wrote = excluded.wrote, updated_at = now()
      where (s.row_no, s.hash, s.wrote) is distinct from (excluded.row_no, excluded.hash, excluded.wrote);
  end loop;

  return jsonb_build_object('matched', n_match, 'people', n_people, 'ticks', n_ticks, 'cells', n_cells,
    'missing', to_jsonb(missing), 'shifted', to_jsonb(shifted), 'kept', to_jsonb(kept));
end $$;

revoke all on function public.sheet_sync_wd(jsonb, boolean) from public, anon, authenticated;
grant execute on function public.sheet_sync_wd(jsonb, boolean) to service_role;
