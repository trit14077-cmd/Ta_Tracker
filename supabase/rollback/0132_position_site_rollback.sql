-- Hoàn tác 0132_position_site: bỏ trigger, hàm và cột tên tiếng Anh. Chức danh đã thêm vào droplist và dòng FFM đã tạo được GIỮ LẠI
-- (có thể đã có hồ sơ dùng); không cần nữa thì bấm "Vô hiệu hóa" ở màn Drop-list.
drop trigger if exists ffm_position_to_dropdown_ins on public.ffm_positions;
drop trigger if exists ffm_position_to_dropdown_upd on public.ffm_positions;
drop function if exists app.tg_ffm_position_to_dropdown();
drop function if exists public.dd_add_position(text, text, text[], text, text, text);
create or replace function public.dd_update_option(p_list text, p_old text, p_new text default null, p_active boolean default null,
                                                   p_columns text[] default '{}')
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me public.profiles := app.require_admin();
  l text := btrim(coalesce(p_list, ''));
  o text := btrim(normalize(coalesce(p_old, ''), NFC));
  n text := btrim(normalize(coalesce(p_new, p_old, ''), NFC));
  col text;
  cnt int;
  touched int := 0;
begin
  if l = '' or o = '' or n = '' then
    raise exception 'INVALID_INPUT' using errcode = 'PT400', detail = 'Thiếu thông tin tùy chọn cần cập nhật.';
  end if;
  if o <> n then
    if l = 'pic' then
      if exists (select 1 from public.pics where code = n) then
        raise exception 'DUPLICATE' using errcode = 'PT409', detail = 'Giá trị "' || n || '" đã có trong danh mục.';
      end if;
      update public.pics set code = n, name = case when name = o or name = '' then n else name end where code = o;  -- FK cascade
    else
      if exists (select 1 from public.dropdown_options where list_key = l and value = n) then
        raise exception 'DUPLICATE' using errcode = 'PT409', detail = 'Giá trị "' || n || '" đã có trong danh mục.';
      end if;
      update public.dropdown_options set value = n where list_key = l and value = o;
      foreach col in array coalesce(p_columns, '{}') loop
        if not (col = any (public.rr_writable_columns())) then
          raise exception 'INVALID_FIELD' using errcode = 'PT422', detail = col;
        end if;
        execute format('update public.recruitment_records set %1$I = $1, row_version = row_version + 1, updated_at = now() where %1$I = $2', col)
          using n, o;
        get diagnostics cnt = row_count;
        touched := touched + cnt;
      end loop;
      if l = 'sub_source' then
        update public.sub_source_map set sub_source = n where sub_source = o;
      elsif l = 'region' then
        update public.hierarchy set parent_value = n where parent_type = 'region' and parent_value = o;
      elsif l = 'location' then
        update public.hierarchy set child_value = n where parent_type = 'region' and child_value = o;
        update public.hierarchy set parent_value = n where parent_type = 'location' and parent_value = o;
      elsif l = 'site' then
        update public.hierarchy set child_value = n where parent_type = 'location' and child_value = o;
      end if;
    end if;
    perform app.audit(me, 'DROPDOWN', l, o, 'Đổi tên thành "' || n || '"');
  end if;
  if p_active is not null then
    if l = 'pic' then update public.pics set active = p_active where code = n;
    else update public.dropdown_options set active = p_active where list_key = l and value = n;
    end if;
    perform app.audit(me, 'DROPDOWN', l, n, case when p_active then 'Kích hoạt lại' else 'Ngừng sử dụng (Deactivated)' end);
  end if;
  return jsonb_build_object('records_updated', touched);
end $$;
drop function if exists app.position_rename(text, text);
drop function if exists app.json_swap_text(jsonb, text, text);
drop function if exists app.position_key(text);
alter table public.dropdown_options drop column if exists label_en;
