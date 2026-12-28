-- Kiểm thử 0111: đổi chức danh "Kiểm soát Dữ liệu" → "Kiểm soát Số liệu". Dữ liệu giả, ROLLBACK ở cuối.
begin;
do $$
declare v text;
begin
  assert app.position_new('Nhân viên Kiểm soát Dữ liệu Kho vận') = 'Nhân viên Kiểm soát Số liệu Kho vận', 'NV';
  assert app.position_new('Chuyên Viên Kiểm Soát Dữ Liệu Kho Vận') = 'Chuyên viên Kiểm soát Số liệu Kho vận', 'CV';
  assert app.position_new('Giám sát Quản trị Cơ sở Dữ liệu') = 'Giám sát Quản trị Cơ sở Dữ liệu', 'CSDL giữ nguyên';
  assert app.position_new('Giám Sát Phân tích Dữ liệu Nhân sự') = 'Giám Sát Phân tích Dữ liệu Nhân sự', 'phân tích giữ nguyên';
  assert app.position_json('{"position":["Nhân viên Kiểm soát Dữ liệu Kho vận"],"n":1}') = '{"position":["Nhân viên Kiểm soát Số liệu Kho vận"],"n":1}', 'json';
  assert not exists (select 1 from public.dropdown_options where list_key = 'position' and app.position_new(value) <> value), 'danh mục còn tên cũ';
  assert (select count(*) from public.dropdown_options where list_key = 'position' and active and value = 'Nhân viên Kiểm soát Số liệu Kho vận') = 1, 'danh mục NV';
  assert (select count(*) from public.dropdown_options where list_key = 'position' and active and value = 'Chuyên viên Kiểm soát Số liệu Kho vận') = 1, 'danh mục CV';
  assert (select count(*) from public.seat_positions where vi_tri = 'Nhân viên Kiểm soát Số liệu Kho vận' and ranking = '6A') = 1, 'vị trí Seat';
  assert not exists (select 1 from public.seat_positions where app.position_new(vi_tri) <> vi_tri), 'vị trí Seat còn tên cũ';
  insert into public.ffm_positions (year, dept, region, site, "position") values (2099, 'Ambient FMCG', 'Bắc', 'FMCG TEST', 'Nhân viên Kiểm soát Dữ liệu Kho vận')
    returning "position" into v;
  assert v = 'Nhân viên Kiểm soát Số liệu Kho vận', 'trigger FFM';
end $$;
select 'RENAME_POSITION_TEST_PASSED' as result;
rollback;
