-- 0054_interview_flow_swimlane (task 16, giai đoạn 1+2): hai luồng Interview Flow (VH 20 bước, BO 21 bước) + sơ đồ swimlane.
--  (1) interview_flow_steps: thêm flow, short_name (tên ngắn trên sơ đồ), lane (làn), phase (giai đoạn bên trái),
--      metric (số liệu lấy từ ma trận hiện dưới tên bước), attach_count (số file đính kèm hiện trên huy hiệu).
--      19 bước hiện có thành luồng VH; chèn bước 15 "Yêu cầu tạo mã ghế" (các bước 15..19 cũ thành 16..20);
--      luồng BO = bản sao VH + bước 20 "Bàn giao trang thiết bị" (bước cuối thành 21). Nội dung (SLA, mô tả, biểu mẫu) BO
--      sao từ VH để admin sửa tiếp; bước mới để trống.
--  (2) interview_flow_edges: các nhánh có nhãn (Đạt / Đồng ý / Không đồng ý) và nhánh từ chối. Bước chính không có
--      cạnh "next" thì giao diện tự nối sang bước chính kế tiếp, nên chỉ seed các cạnh đặc biệt.
--  (3) Chuẩn hóa tiếng Việt trong interview_matrix: NFC rồi bỏ dấu kết hợp thừa (VD "Giá" + U+0301 lặp dấu sắc),
--      để một người không còn hiện thành hai tên.
-- Quyền như 0052: mọi tài khoản đăng nhập được xem, chỉ admin sửa.

-- ---------------------------------------------------------------- (1) cột mới của bước
alter table public.interview_flow_steps
  add column flow text not null default 'VH' check (length(btrim(flow)) > 0),
  add column short_name text not null default '',
  add column lane text not null default 'recruitment'
    check (lane in ('reject', 'recruitment', 'lm_hrbp', 'hod', 'hrbp_cb_hod', 'hrd')),
  add column phase text not null default ''
    check (phase in ('', 'source', 'screen', 'interview', 'offer', 'prep', 'day1')),
  add column metric text not null default '' check (metric in ('', 'positions', 'test', 'r3', 'r4')),
  add column attach_count int not null default 0 check (attach_count >= 0);

drop index public.interview_flow_steps_order;
create index interview_flow_steps_order on public.interview_flow_steps (flow, step_no, id);

-- 19 bước cũ = luồng VH; chèn "Yêu cầu tạo mã ghế" ở bước 15.
update public.interview_flow_steps set step_no = step_no + 1 where flow = 'VH' and step_no >= 15;
insert into public.interview_flow_steps (flow, step_no, name, owner, note)
values ('VH', 15, 'Yêu cầu tạo mã ghế', 'TA', 'Cần bổ sung mô tả / SLA.');

update public.interview_flow_steps s
set short_name = v.short_name, lane = v.lane, phase = v.phase, metric = v.metric, attach_count = v.attach_count
from (values
  (1,  'Tiếp nhận yêu cầu tuyển dụng',      'recruitment', 'source',    '',          0),
  (2,  'Tạo nguồn',                         'recruitment', 'source',    '',          3),
  (3,  'Phỏng vấn vòng 1',                  'recruitment', 'screen',    'positions', 2),
  (4,  'Từ chối ứng viên',                  'reject',      'screen',    '',          1),
  (5,  'Sắp xếp phỏng vấn',                 'recruitment', 'interview', '',          3),
  (6,  'Theo dõi tham gia PV',              'recruitment', 'interview', '',          1),
  (7,  'Phỏng vấn vòng 2',                  'lm_hrbp',     'interview', 'positions', 2),
  (8,  'Kiểm tra năng lực',                 'recruitment', 'interview', 'test',      1),
  (9,  'Phỏng vấn vòng 3',                  'hod',         'interview', 'r3',        3),
  (10, 'Đề xuất lương',                     'recruitment', 'offer',     '',          1),
  (11, 'Thống nhất đề xuất lương',          'hrbp_cb_hod', 'offer',     '',          2),
  (12, 'Điều chỉnh / đề xuất lại',          'recruitment', 'offer',     '',          2),
  (13, 'Phê duyệt đề xuất lương',           'hrd',         'offer',     '',          2),
  (14, 'Offer',                             'recruitment', 'offer',     '',          3),
  (15, 'Yêu cầu tạo mã ghế',                'recruitment', 'prep',      '',          0),
  (16, 'Nhập thông tin nhân sự & gửi email', 'recruitment', 'prep',     '',          4),
  (17, 'Duy trì kết nối với ứng viên',      'recruitment', 'prep',      '',          2),
  (18, 'Chào đón nhân sự mới & thu hồ sơ',  'recruitment', 'day1',      '',          3),
  (19, 'Ký hợp đồng thử việc',              'recruitment', 'day1',      '',          0),
  (20, 'Nhân sự mới đến bộ phận làm việc',  'recruitment', 'day1',      '',          0)
) as v(step_no, short_name, lane, phase, metric, attach_count)
where s.flow = 'VH' and s.step_no = v.step_no;

-- Luồng BO: sao VH, bước cuối (20) thành 21, rồi chèn bước 20 "Bàn giao trang thiết bị".
insert into public.interview_flow_steps
  (flow, step_no, name, short_name, owner, detail, sla, forms, note, lane, phase, metric, attach_count, active)
select 'BO', case when step_no >= 20 then step_no + 1 else step_no end,
       name, short_name, owner, detail, sla, forms, note, lane, phase, metric, attach_count, active
from public.interview_flow_steps
where flow = 'VH';

insert into public.interview_flow_steps (flow, step_no, name, short_name, owner, note, lane, phase)
values ('BO', 20, 'Bàn giao trang thiết bị', 'Bàn giao trang thiết bị', '', 'Cần bổ sung mô tả / SLA.', 'recruitment', 'day1');

-- BO có ít file đính kèm hơn VH ở bước 3 và bước 18.
update public.interview_flow_steps set attach_count = 1 where flow = 'BO' and step_no = 3;
update public.interview_flow_steps set attach_count = 2 where flow = 'BO' and step_no = 18;

-- ---------------------------------------------------------------- (2) cạnh có nhãn / từ chối
create table public.interview_flow_edges (
  id bigint generated always as identity primary key,
  from_id bigint not null references public.interview_flow_steps (id) on delete cascade,
  to_id bigint not null references public.interview_flow_steps (id) on delete cascade,
  label text not null default '',
  kind text not null default 'next' check (kind in ('next', 'alt', 'reject')),
  check (from_id <> to_id),
  unique (from_id, to_id)
);
create index interview_flow_edges_to on public.interview_flow_edges (to_id);

-- Bước số trong luồng VH và BO giống nhau đến hết bước 19 nên dùng chung danh sách cạnh.
insert into public.interview_flow_edges (from_id, to_id, label, kind)
select a.id, b.id, e.label, e.kind
from (values
  (3,  5,  'Đạt',          'next'),
  (3,  4,  'Không đạt',    'reject'),
  (7,  8,  'Đạt',          'next'),
  (7,  4,  '',             'reject'),
  (8,  9,  'Đạt',          'next'),
  (8,  4,  '',             'reject'),
  (9,  10, 'Đạt',          'next'),
  (9,  4,  '',             'reject'),
  (11, 13, 'Đồng ý',       'next'),
  (11, 12, 'Không đồng ý', 'alt'),
  (13, 14, 'Đạt',          'next')
) as e(from_no, to_no, label, kind)
cross join (values ('VH'), ('BO')) as f(flow)
join public.interview_flow_steps a on a.flow = f.flow and a.step_no = e.from_no
join public.interview_flow_steps b on b.flow = f.flow and b.step_no = e.to_no;

alter table public.interview_flow_edges enable row level security;
create policy ife_read on public.interview_flow_edges for select to authenticated using (true);
create policy ife_admin on public.interview_flow_edges for all to authenticated
  using (app.is_admin()) with check (app.is_admin());
revoke all on public.interview_flow_edges from anon, authenticated;
grant select, insert, update, delete on public.interview_flow_edges to authenticated;
grant all on public.interview_flow_edges to service_role;

-- ---------------------------------------------------------------- (3) chuẩn hóa tiếng Việt của ma trận
update public.interview_matrix set
  dept = regexp_replace(normalize(dept, NFC), '[̀-ͯ]+', '', 'g'),
  region = regexp_replace(normalize(region, NFC), '[̀-ͯ]+', '', 'g'),
  unit = regexp_replace(normalize(unit, NFC), '[̀-ͯ]+', '', 'g'),
  position = regexp_replace(normalize(position, NFC), '[̀-ͯ]+', '', 'g'),
  pic = regexp_replace(normalize(pic, NFC), '[̀-ͯ]+', '', 'g'),
  rank = regexp_replace(normalize(rank, NFC), '[̀-ͯ]+', '', 'g'),
  r1_role = regexp_replace(normalize(r1_role, NFC), '[̀-ͯ]+', '', 'g'),
  r2_role = regexp_replace(normalize(r2_role, NFC), '[̀-ͯ]+', '', 'g'),
  r2_assessor = regexp_replace(normalize(r2_assessor, NFC), '[̀-ͯ]+', '', 'g'),
  test = regexp_replace(normalize(test, NFC), '[̀-ͯ]+', '', 'g'),
  r3_role = regexp_replace(normalize(r3_role, NFC), '[̀-ͯ]+', '', 'g'),
  r3_assessor = regexp_replace(normalize(r3_assessor, NFC), '[̀-ͯ]+', '', 'g'),
  r4_role = regexp_replace(normalize(r4_role, NFC), '[̀-ͯ]+', '', 'g'),
  r4_assessor = regexp_replace(normalize(r4_assessor, NFC), '[̀-ͯ]+', '', 'g')
where concat_ws('|', dept, region, unit, position, pic, rank, r1_role, r2_role, r2_assessor, test,
                r3_role, r3_assessor, r4_role, r4_assessor) ~ '[̀-ͯ]';
