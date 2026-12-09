-- 0075_target_manager_write.sql – TA quản lý nhóm (pic_delegations) được đặt/sửa/xóa target của TA và Intern trong nhóm.
-- Trước đây chỉ Admin ghi bảng targets. Người quản lý chỉ ghi được cho PIC được ủy quyền (không phải của chính mình);
-- target "Tất cả TA" (pic trống) vẫn chỉ Admin.

create or replace function public.can_edit_target(p_pic text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select app.is_admin()
      or (p_pic is not null and p_pic <> ''
          and exists (select 1 from public.pic_delegations d
                      where d.manager_pic = app.my_pic() and d.managed_pic = p_pic))
$$;
revoke all on function public.can_edit_target(text) from public, anon;
grant execute on function public.can_edit_target(text) to authenticated, service_role;

drop policy if exists tg_manager_insert on public.targets;
create policy tg_manager_insert on public.targets for insert to authenticated
  with check ((select public.can_edit_target(pic)));
drop policy if exists tg_manager_update on public.targets;
create policy tg_manager_update on public.targets for update to authenticated
  using ((select public.can_edit_target(pic))) with check ((select public.can_edit_target(pic)));
drop policy if exists tg_manager_delete on public.targets;
create policy tg_manager_delete on public.targets for delete to authenticated
  using ((select public.can_edit_target(pic)));
