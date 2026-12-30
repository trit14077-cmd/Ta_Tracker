-- Kiểm thử 0115: cột location, sub_dept, line của ffm_positions. Dữ liệu giả năm 2099, ROLLBACK ở cuối.
begin;
do $$
begin
  insert into public.ffm_positions (year, dept, region, site, "position") values (2099, 'HR', 'Miền Nam', 'HO-TEST', 'Test');
  assert (select location = '' and sub_dept = '' and line = 0 from public.ffm_positions where year = 2099), 'mặc định';
  insert into public.ffm_positions (year, dept, region, site, "position", line, "rank") values (2099, 'HR', 'Miền Nam', 'HO-TEST', 'Test', 1, '5B');
  begin
    insert into public.ffm_positions (year, dept, region, site, "position", line) values (2099, 'HR', 'Miền Nam', 'HO-TEST', 'Test', 1);
    raise exception 'phải báo trùng';
  exception when unique_violation then null;
  end;
end $$;
select 'FFM_2027_TEST_PASSED' as result;
rollback;
