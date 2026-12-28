-- 0104: đổi tên kho; nguồn còn ghi tên cũ tự thành tên mới; đồng bộ Sheet so đúng khi Sheet vẫn ghi tên cũ. ROLLBACK ở cuối.
begin;
do $$
declare
  a uuid := '00000000-0000-4000-8000-0000000104a0';
  r jsonb; v text; rid bigint;
begin
  insert into auth.users (id) values (a);
  insert into public.profiles (id, username, role, pic_code, active) values (a, 'rs_admin', 'admin', null, true);

  assert app.site_new('DC Hưng Yên') = 'Retail Hưng Yên' and app.site_new('TTPP Sóng Thần (New)') = 'FMCG Sóng Thần (New)'
     and app.site_new('COOLCHAIN') = 'Coldchain' and app.site_new('Cool Chain HCM') = 'Coldchain HCM', 'đổi tên';
  assert app.site_new('DC Hub') = 'DC Hub' and app.site_new('Head Office') = 'Head Office' and app.site_new('DCHP 11.05.2026') = 'DCHP 11.05.2026', 'giữ nguyên';
  assert app.site_json('{"DC Hưng Yên": 3, "x": ["TTPP Hải Phòng", 1, null]}') = '{"Retail Hưng Yên": 3, "x": ["FMCG Hải Phòng", 1, null]}', 'jsonb';
  assert not exists (select 1 from public.dropdown_options where list_key in ('site', 'dept') and app.site_new(value) <> value), 'danh mục còn tên cũ';
  assert exists (select 1 from public.hierarchy where child_value = 'Retail Hưng Yên'), 'cây tỉnh – kho';
  assert (select config -> 'creditSites' ? 'FMCG Hưng Yên' from public.bonus_settings where kind = 'ta_credit'), 'cấu hình thưởng';

  insert into public.recruitment_records (candidate_code, full_name, phone, site, dept, legacy_code)
    values ('RS-104', 'Thử Đổi Tên', '900000104', 'DC Hưng Yên', 'Cool Chain', '') returning id, site || '|' || dept into rid, v;
  assert v = 'Retail Hưng Yên|Coldchain', 'trigger ghi hồ sơ: ' || v;

  -- Sheet vẫn ghi tên cũ, không đổi kho: không được coi là thay đổi
  insert into public.sheet_sync_state (code, vals, hash) values ('RS-104', '{"full_name":"Thử Đổi Tên","phone":"900000104","site":"Retail Hưng Yên","dept":"Coldchain"}', 'h1');
  r := public.sheet_sync_apply('[{"code":"RS-104","row":2,"hash":"h2","vals":{"full_name":"Thử Đổi Tên","phone":"900000104","site":"DC Hưng Yên","dept":"Cool Chain"}}]', false);
  assert (r ->> 'cells')::int = 0 and (r ->> 'kept')::int = 0, 'Sheet tên cũ: ' || r::text;
  -- Sheet đổi sang kho khác (tên cũ): web nhận tên mới
  r := public.sheet_sync_apply('[{"code":"RS-104","row":2,"hash":"h3","vals":{"full_name":"Thử Đổi Tên","phone":"900000104","site":"TTPP Hải Phòng","dept":"Cool Chain"}}]', false);
  assert (r ->> 'cells')::int = 1, 'Sheet đổi kho: ' || r::text;
  assert (select site from public.recruitment_records where id = rid) = 'FMCG Hải Phòng', 'kho mới sau đồng bộ';
end $$;
select 'RENAME_SITES_TEST_PASSED' as result;
rollback;
