-- DC Hub: Admin chọn mục nào DC được thấy trên trang hub. Chặn ở server: mục đã tắt thì dc_hub_view không trả dữ liệu của mục đó.
-- Mặc định không tắt gì. Hàm xem của 0082 giữ nguyên, chuyển vào schema app; public.dc_hub_view lọc kết quả của nó.
alter table public.dc_hubs add column hidden_tabs text[] not null default '{}'
  check (hidden_tabs <@ array['staff','inout','transfers','promotions','ffm','requests','interviews']);

create or replace function public.dc_hub_set_tabs(p_id bigint, p_hidden text[])
returns void language plpgsql security definer set search_path = '' as $$
declare v_hidden text[];
begin
  perform app.require_admin();
  select coalesce(array_agg(distinct t order by t), '{}') into v_hidden from unnest(coalesce(p_hidden, '{}')) t;
  if not v_hidden <@ array['staff','inout','transfers','promotions','ffm','requests','interviews'] then
    perform app.dc_invalid('tabs');
  end if;
  update public.dc_hubs set hidden_tabs = v_hidden where id = p_id;
  if not found then raise exception 'NOT_FOUND' using errcode = 'PT404'; end if;
end $$;
revoke all on function public.dc_hub_set_tabs(bigint, text[]) from public, anon;
grant execute on function public.dc_hub_set_tabs(bigint, text[]) to authenticated, service_role;

alter function public.dc_hub_view() rename to dc_hub_view_all;
alter function public.dc_hub_view_all() set schema app;
revoke all on function app.dc_hub_view_all() from public, anon, authenticated, dc_viewer;

create function public.dc_hub_view()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb := app.dc_hub_view_all();
  v_id bigint := (v->'hub'->>'id')::bigint;
  h text[];
  v_staff jsonb;
begin
  select hidden_tabs into h from public.dc_hubs where id = v_id;
  h := coalesce(h, '{}');
  v := jsonb_set(v, '{hub,hidden_tabs}', to_jsonb(h));
  if cardinality(h) = 0 then return v; end if;

  -- Bốn mục nhân sự dùng chung danh sách staff: giữ dòng nào còn ít nhất một mục đang bật cần tới.
  if not 'staff' = any(h) then
    null;
  else
    select coalesce(jsonb_agg(s), '[]') into v_staff
    from jsonb_array_elements(v->'staff') s
    where (not 'inout' = any(h) and (s->>'start_kind' in ('hire','transfer') or s->>'end_kind' in ('resign','transfer')))
       or (not 'transfers' = any(h) and (s->>'start_kind' = 'transfer' or s->>'end_kind' = 'transfer'))
       or (not 'promotions' = any(h) and (s->>'start_kind' = 'promotion' or s->>'end_kind' = 'promotion'));
    v := jsonb_set(v, '{staff}', v_staff);
  end if;

  if 'ffm' = any(h) then
    v := jsonb_set(v, '{ffm}', '{"year":null,"positions":[],"transfers":[]}');
  end if;

  if 'requests' = any(h) and 'interviews' = any(h) then
    v := v || '{"requests":[],"candidates":[]}';
  elsif 'requests' = any(h) then
    -- Tab Phỏng vấn chỉ cần tên vị trí của yêu cầu.
    v := jsonb_set(v, '{requests}', coalesce((
      select jsonb_agg(r || '{"note":"","decision_note":"","hc":0,"need_by":null}') from jsonb_array_elements(v->'requests') r), '[]'));
  elsif 'interviews' = any(h) then
    -- Tab Yêu cầu tuyển chỉ cần đếm ứng viên theo bước, không cần tên, nguồn, giờ.
    v := jsonb_set(v, '{candidates}', coalesce((
      select jsonb_agg(c || '{"name":"","source":"","r1_time":"","r2_time":""}') from jsonb_array_elements(v->'candidates') c), '[]'));
  end if;
  return v;
end $$;
revoke all on function public.dc_hub_view() from public, anon, authenticated;
grant execute on function public.dc_hub_view() to dc_viewer;

create or replace function app.dc_requests_tab_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.dc_hubs where id = new.hub_id and 'requests' = any(hidden_tabs)) then
    raise exception 'FORBIDDEN' using errcode = 'PT403';
  end if;
  return new;
end $$;
revoke all on function app.dc_requests_tab_guard() from public, anon, authenticated;
create trigger dc_requests_tab_guard before insert on public.dc_requests
  for each row execute function app.dc_requests_tab_guard();

notify pgrst, 'reload schema';
