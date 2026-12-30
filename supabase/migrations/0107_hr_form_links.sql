-- 0107_hr_form_links.sql – link form thông tin nhân sự riêng cho từng ứng viên, điền thẳng trên web (yêu cầu 24/12/2026).
-- 1) hr_form_links: chỉ lưu SHA-256 của mã trong link, không lưu mã. Link hết hạn sau p_days ngày; gửi xong thì mọi link của
--    hồ sơ đó hết dùng (muốn sửa thì TA tạo link mới).
-- 2) hr_link_create / hr_link_open / hr_link_submit: chỉ Edge hr-form (service_role) gọi. Quyền xem hồ sơ của TA và điều kiện
--    "đã đạt vòng 2" do Edge kiểm; hr_link_open KHÔNG trả thông tin nhân sự đã lưu.
-- Không đổi dữ liệu cũ. Hoàn tác: supabase/rollback/0107_hr_form_links_rollback.sql.

create table public.hr_form_links (
  id bigint generated always as identity primary key,
  record_id bigint not null references public.recruitment_records(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
create index hr_form_links_record_idx on public.hr_form_links (record_id);
alter table public.hr_form_links enable row level security;
revoke all on public.hr_form_links from public, anon, authenticated;
grant select, insert, update, delete on public.hr_form_links to service_role;

create function public.hr_link_create(p_actor uuid, p_id bigint, p_token_hash text, p_days int)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_actor public.profiles; v_code text;
begin
  select * into v_actor from public.profiles where id = p_actor and active;
  if v_actor.id is null then raise exception 'FORBIDDEN' using errcode = 'PT403'; end if;
  select candidate_code into v_code from public.recruitment_records where id = p_id;
  if not found then raise exception 'NOT_FOUND' using errcode = 'PT404'; end if;
  if exists (select 1 from public.hr_info where record_id = p_id and status = 'verified') then
    raise exception 'LOCKED' using errcode = 'PT409';
  end if;
  insert into public.hr_form_links (record_id, token_hash, created_by, expires_at)
    values (p_id, p_token_hash, p_actor, now() + make_interval(days => p_days));
  insert into public.hr_form_sends (record_id, sent_by) values (p_id, p_actor);
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
    values (v_actor.id, v_actor.username, v_actor.role, 'HRINFO', p_id, v_code,
            jsonb_build_object('hr_form', jsonb_build_object('old', '', 'new', 'Gửi link form thông tin nhân viên')));
end $$;

-- state: ok | bad (sai mã, hồ sơ đã lưu trữ) | expired | used (đã gửi hoặc TA đã xác nhận)
create function public.hr_link_open(p_token_hash text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((
    select jsonb_build_object(
      'state', case when r.is_archived then 'bad'
                    when l.used_at is not null or coalesce(h.status, '') = 'verified' then 'used'
                    when l.expires_at <= now() then 'expired' else 'ok' end,
      'full_name', r.full_name,
      'record', jsonb_build_object('r1_status', r.r1_status, 'r1_date', r.r1_date, 'r2_status', r.r2_status, 'r2_date', r.r2_date,
                                   'ob_status', r.ob_status, 'ob_date', r.ob_date))
      from public.hr_form_links l
      join public.recruitment_records r on r.id = l.record_id
      left join public.hr_info h on h.record_id = r.id
     where l.token_hash = p_token_hash), jsonb_build_object('state', 'bad'));
$$;

create function public.hr_link_submit(p_token_hash text, p_data jsonb, p_id_number text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_rec bigint; v_state text; v_code text; v_old jsonb;
begin
  -- khóa hồ sơ trước, cùng thứ tự với hr_info_write
  select record_id into v_rec from public.hr_form_links where token_hash = p_token_hash;
  if v_rec is null then return 'bad'; end if;
  select candidate_code into v_code from public.recruitment_records where id = v_rec for update;
  v_state := public.hr_link_open(p_token_hash) ->> 'state';
  if v_state <> 'ok' then return v_state; end if;

  select data into v_old from public.hr_info where record_id = v_rec for update;
  -- ô ứng viên bỏ trống (không bắt buộc) thì giữ giá trị TA đã nhập
  insert into public.hr_info (record_id, data, status, id_number, updated_by, updated_at)
    values (v_rec, coalesce(v_old, '{}'::jsonb) || (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from jsonb_each(p_data) where value <> '""'::jsonb),
            'submitted', coalesce(p_id_number, ''), null, now())
  on conflict (record_id) do update
    set data = excluded.data, status = excluded.status, id_number = excluded.id_number, updated_by = null, updated_at = now();
  update public.hr_form_links set used_at = now() where record_id = v_rec and used_at is null;
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
    values (null, 'ung-vien', 'public', 'HRINFO', v_rec, v_code,
            jsonb_build_object('hr_info', jsonb_build_object('old', '', 'new', 'Ứng viên tự điền qua link')));
  return 'ok';
end $$;

revoke all on function public.hr_link_create(uuid, bigint, text, int), public.hr_link_open(text), public.hr_link_submit(text, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.hr_link_create(uuid, bigint, text, int), public.hr_link_open(text), public.hr_link_submit(text, jsonb, text)
  to service_role;
