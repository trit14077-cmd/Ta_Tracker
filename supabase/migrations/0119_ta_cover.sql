-- 0119_ta_cover.sql – Admin chuyển quyền tạm: TA khác xem và điền hồ sơ thay TA nghỉ phép (yêu cầu 29/12/2026).
-- Dùng lại pic_delegations (0032) nên RLS, RPC và Edge Function hiện có tự áp dụng; hồ sơ vẫn đứng tên TA cũ.
-- Cột temp = true: quyền làm thay, Admin bật / tắt trên web. Dòng quản lý nhóm (temp = false) không đổi được qua RPC này.
-- Quyền làm thay KHÔNG gồm sửa target, chia target và tạo tài khoản Intern.
-- Hoàn tác: supabase/rollback/0119_ta_cover_rollback.sql.

alter table public.pic_delegations add column temp boolean not null default false;

create or replace function public.ta_cover_set(p_away text, p_cover text, p_on boolean) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me public.profiles := app.require_admin();
  n int;
begin
  if p_on then
    if coalesce(p_away, '') = '' or coalesce(p_cover, '') = '' or p_away = p_cover then
      raise exception 'VALIDATION_FAILED' using errcode = 'PT422', detail = 'Chọn hai TA khác nhau.';
    end if;
    if not exists (select 1 from public.pics where code = p_away) then
      raise exception 'VALIDATION_FAILED' using errcode = 'PT422', detail = 'Không tìm thấy TA nghỉ.';
    end if;
    if not exists (select 1 from public.profiles where role = 'pic' and active and pic_code = p_cover) then
      raise exception 'VALIDATION_FAILED' using errcode = 'PT422', detail = 'TA làm thay không có tài khoản đang hoạt động.';
    end if;
    insert into public.pic_delegations (manager_pic, managed_pic, temp) values (p_cover, p_away, true)
    on conflict (manager_pic, managed_pic) do nothing;
    get diagnostics n = row_count;
    if n = 0 then
      raise exception 'CONFLICT' using errcode = 'PT409', detail = 'TA này đã có quyền với hồ sơ của TA nghỉ.';
    end if;
  else
    delete from public.pic_delegations where manager_pic = p_cover and managed_pic = p_away and temp;
    get diagnostics n = row_count;
    if n = 0 then return; end if;
  end if;
  insert into public.audit_logs (actor_id, actor_username, actor_role, action, record_id, candidate_code, changes)
  values (me.id, me.username, me.role, 'TA_COVER', null, '',
          jsonb_build_object('ta_cover', jsonb_build_object('old', case when p_on then '' else p_away || ' → ' || p_cover end,
                                                            'new', case when p_on then p_away || ' → ' || p_cover else '' end)));
end $$;
revoke all on function public.ta_cover_set(text, text, boolean) from public, anon;
grant execute on function public.ta_cover_set(text, text, boolean) to authenticated, service_role;

create or replace function public.can_edit_target(p_pic text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select app.is_admin()
      or (p_pic is not null and p_pic <> ''
          and exists (select 1 from public.pic_delegations d
                      where d.manager_pic = app.my_pic() and d.managed_pic = p_pic and not d.temp))
$$;

do $mig$
declare d text; n text;
begin
  d := pg_get_functiondef('public.ta_split_set(int,int,text,text,jsonb)'::regprocedure);
  n := replace(d, 'where d.manager_pic = app.my_pic())', 'where d.manager_pic = app.my_pic() and not d.temp)');
  if n = d then raise exception '0119: pattern not found in public.ta_split_set'; end if;
  execute n;
end $mig$;
