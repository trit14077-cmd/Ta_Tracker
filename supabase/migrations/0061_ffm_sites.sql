-- 0061_ffm_sites (tab FFM): admin thêm site mới trong app.
--  - Danh sách site gốc vẫn lấy từ sheet (ffm_positions, nhập bằng ffm_import). Bảng này chỉ chứa site do admin thêm thủ công.
--  - Quyền: chỉ admin đọc và thêm (RLS + ffm_site_add). Không có chức năng đóng/xóa site (theo yêu cầu: không đóng kho).
--  - Site thêm ở đây chưa có vị trí nào; vị trí và số liệu vẫn đến từ lần nhập sheet kế tiếp.

create table public.ffm_sites (
  id         bigint generated always as identity primary key,
  dept       text not null check (length(btrim(dept)) > 0),
  region     text not null check (region in ('Miền Bắc', 'Miền Trung', 'Miền Nam')),
  name       text not null check (length(btrim(name)) > 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (dept, region, name)
);

alter table public.ffm_sites enable row level security;
drop policy if exists ffm_sites_read on public.ffm_sites;
create policy ffm_sites_read on public.ffm_sites for select to authenticated using (app.is_admin());
revoke all on public.ffm_sites from anon, authenticated;
grant select on public.ffm_sites to authenticated;
grant all on public.ffm_sites to service_role;

create or replace function public.ffm_site_add(p_dept text, p_region text, p_name text)
returns public.ffm_sites
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_actor public.profiles := app.require_admin();
  v_row public.ffm_sites;
  v_dept text := btrim(coalesce(p_dept, ''));
  v_name text := btrim(coalesce(p_name, ''));
begin
  if v_dept = '' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'dept'; end if;
  if p_region not in ('Miền Bắc', 'Miền Trung', 'Miền Nam') then
    raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'region';
  end if;
  if v_name = '' then raise exception 'INVALID_INPUT' using errcode = 'PT422', detail = 'name'; end if;

  if exists (select 1 from public.ffm_positions p where p.dept = v_dept and p.region = p_region and p.site = v_name) then
    raise exception 'DUPLICATE' using errcode = 'PT409', detail = 'site_exists_in_sheet';
  end if;

  insert into public.ffm_sites (dept, region, name, created_by)
  values (v_dept, p_region, v_name, v_actor.id)
  returning * into v_row;
  return v_row;
exception
  when unique_violation then
    raise exception 'DUPLICATE' using errcode = 'PT409', detail = 'site_exists';
end;
$$;

revoke all on function public.ffm_site_add(text, text, text) from public, anon;
grant execute on function public.ffm_site_add(text, text, text) to authenticated;
