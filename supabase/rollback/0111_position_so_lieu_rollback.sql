-- Hoàn tác 0111: bỏ trigger và hàm đổi chức danh, để lại được ghi tên cũ.
-- KHÔNG đổi ngược dữ liệu: tên cũ đã gộp vào tên mới có sẵn nên không tách lại được bằng lệnh; cần thì lấy từ bản sao lưu trước khi áp 0111.
do $$
declare t record;
begin
  for t in select c.relname, g.tgname from pg_trigger g join pg_class c on c.oid = g.tgrelid where g.tgname in ('aa_position_new', 'aa_position_new_offer') loop
    execute format('drop trigger %I on public.%I', t.tgname, t.relname);
  end loop;
end $$;
drop function if exists app.tg_position_new();
drop function if exists app.position_json(jsonb);
drop function if exists app.position_new(text);
