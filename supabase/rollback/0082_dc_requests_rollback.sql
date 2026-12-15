-- Hoàn tác 0082. Yêu cầu do DC gửi bị xóa; dòng đã duyệt vẫn còn ở tab Yêu cầu tuyển dụng.
drop function if exists public.dc_request_add(jsonb);
drop function if exists public.dc_request_withdraw(bigint);
drop function if exists public.dc_request_decide(bigint, boolean, text);

create or replace function public.dc_hub_view()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_hub public.dc_hubs;
begin
  select h.* into v_hub from public.dc_accounts a join public.dc_hubs h on h.id = a.hub_id
   where a.user_id = auth.uid() and a.active and h.enabled;
  if v_hub.id is null then raise exception 'FORBIDDEN' using errcode = 'PT403'; end if;
  return (
    with mine as (
      select * from public.dc_staff where hub_id = v_hub.id
    ),
    near as (
      select s.* from public.dc_staff s
       where s.hub_id <> v_hub.id
         and (s.prev_id in (select id from mine) or s.id in (select prev_id from mine where prev_id is not null))
    ),
    visible as (
      select id, hub_id, emp_code, full_name, "position", rank, start_date, start_kind, end_date, end_kind, end_reason, prev_id from mine
      union all
      select id, hub_id, emp_code, full_name, "position", rank, start_date, start_kind, null, null, '', prev_id from near
    )
    select jsonb_build_object(
      'hub', jsonb_build_object('id', v_hub.id, 'code', v_hub.code, 'name', v_hub.name),
      'hubs', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'name', h.name)), '[]'::jsonb)
                 from public.dc_hubs h where h.id = v_hub.id or h.id in (select hub_id from near)),
      'staff', (select coalesce(jsonb_agg(to_jsonb(v) order by v.id), '[]'::jsonb) from visible v))
  );
end $$;
revoke all on function public.dc_hub_view() from public, anon, authenticated;
grant execute on function public.dc_hub_view() to dc_viewer;

create or replace function public.hiring_request_import(p_rows jsonb, p_replace boolean default false)
returns int language plpgsql set search_path = '' as $$
declare n int;
begin
  if not (select app.is_admin()) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'p_rows must be a JSON array' using errcode = 'P0001';
  end if;
  if p_replace then
    delete from public.hiring_requests where true;
  end if;
  insert into public.hiring_requests (dept, region, site, position, rank, hc, request_date, need_by, state, remarks)
  select btrim(coalesce(x->>'dept', '')), btrim(coalesce(x->>'region', '')), btrim(coalesce(x->>'site', '')),
         btrim(x->>'position'), btrim(coalesce(x->>'rank', '')),
         greatest(1, least(500, coalesce(nullif(x->>'hc', '')::int, 1))),
         (x->>'request_date')::date,
         case when nullif(x->>'need_by', '')::date >= (x->>'request_date')::date then nullif(x->>'need_by', '')::date end,
         case when x->>'state' in ('open', 'hold', 'canceled') then x->>'state' else 'open' end,
         btrim(coalesce(x->>'remarks', ''))
  from jsonb_array_elements(p_rows) x
  where length(btrim(coalesce(x->>'position', ''))) > 0 and nullif(x->>'request_date', '') is not null;
  get diagnostics n = row_count;
  return n;
end $$;

drop function if exists app.dc_my_hub();
drop table if exists public.dc_requests;
