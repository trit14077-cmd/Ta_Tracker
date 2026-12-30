-- Hoàn tác 0133: trả tên cũ cho từng dòng còn mang tên mới. Dòng đã bị sửa tay sau đó thì giữ nguyên.
-- Không trả lại: tên trong view đã lưu và bộ lọc (tên mới vẫn dùng được). Cần thì lấy từ bản sao lưu trước khi chạy.
do $$
declare t record;
begin
  insert into public.dropdown_options (list_key, value, active, sort_order)
  select 'position', x.old, true, (select coalesce(max(sort_order), 0) from public.dropdown_options where list_key = 'position') + row_number() over (order by x.old)
    from (select distinct on (app.position_key(old)) old from app.position_change_0133) x
   where not exists (select 1 from public.dropdown_options o where o.list_key = 'position' and app.position_key(o.value) = app.position_key(x.old));
  update public.recruitment_records q set position = c.old, sub_position = coalesce(c.extra ->> 'sub_position', q.sub_position), row_version = q.row_version + 1
    from app.position_change_0133 c where c.tbl = 'recruitment_records' and c.row_id = q.id::text and q.position = c.new;
  update public.ffm_positions q set "position" = c.old, line = (c.extra ->> 'line')::int
    from app.position_change_0133 c where c.tbl = 'ffm_positions' and c.row_id = q.id::text and q."position" = c.new;
  for t in select distinct tbl, col from app.position_change_0133 where tbl not in ('recruitment_records', 'ffm_positions', 'targets', 'ta_split_manual') loop
    execute format('update public.%1$I q set %2$I = c.old from app.position_change_0133 c where c.tbl = %1$L and c.col = %2$L and c.row_id = q.id::text and q.%2$I = c.new', t.tbl, t.col);
  end loop;
  for t in select tbl, row_id, old, extra from app.position_change_0133 where tbl in ('targets', 'ta_split_manual') loop
    if t.extra ->> 'gop_vao' is null then
      execute format('update public.%I set "position" = $1 where id = $2', t.tbl) using t.old, t.row_id::bigint;
    else
      execute format('update public.%I set value = value - $1 where id = $2', t.tbl) using (t.extra -> 'dong' ->> 'value')::int, (t.extra ->> 'gop_vao')::bigint;
      execute format('insert into public.%1$I overriding system value select * from jsonb_populate_record(null::public.%1$I, $1)', t.tbl) using t.extra -> 'dong';
    end if;
  end loop;
end $$;
drop table app.position_change_0133;
