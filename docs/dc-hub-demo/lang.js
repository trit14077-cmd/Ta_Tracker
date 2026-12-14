/* ---------- Tiếng Anh: dịch chữ trên màn hình sau khi vẽ, dữ liệu và tên người giữ nguyên ---------- */
const EN={
// menu, tab, tiêu đề
'Tổng quan':'Overview','Ứng viên':'Candidates','Công việc':'Tasks','Lịch':'Calendar','Theo dõi WD':'WD Tracking','Chỉ tiêu':'Targets',
'Yêu cầu tuyển dụng':'Hiring Requests','Hồ sơ nhân sự':'HR Profiles','Mã ghế':'Seat Codes','Chốt OB / CnB':'OB / C&B Closing',
'Báo cáo':'Reports','Nhập Excel':'Excel Import','Không tuyển lại':'Do Not Rehire','Nhật ký':'Audit Log','Tài khoản':'Accounts',
'Hướng dẫn':'Guide','Help / Góp ý':'Help / Feedback','Tuyển dụng':'Recruitment','Vận hành':'Operations','Tiền thưởng và CTV':'Bonus & Collaborators',
'Cài đặt':'Settings','Hỗ trợ':'Support','Quản lý DC Hub':'DC Hub Admin','Nhân sự theo DC':'Staff by DC','Biến động nhân sự':'Staff Movements',
'Nhân sự':'Staff','Ra / Vào':'Joins / Leaves','Thuyên chuyển':'Transfers','Thăng tiến':'Promotions','Yêu cầu tuyển':'Hiring Requests','Phỏng vấn':'Interviews',
'Trang chủ':'Home','Quản lý tuyển dụng':'Recruitment management','TA Tracker · Quản lý DC Hub':'TA Tracker · DC Hub Admin',
// khung trang
'BẢN DEMO · dữ liệu giả':'DEMO · sample data','App tổng (TA nhập)':'Main app (TA input)','Hub của DC':'DC hub','Xem thử DC khác:':'View another DC:',
'App tổng (TA Tracker)':'Main app (TA Tracker)','Tài khoản demo':'Demo account','Vai trò: ADMIN':'Role: ADMIN','Vai trò: XEM HUB':'Role: HUB VIEWER','Mở menu':'Open menu',
'Họ tên, mã nhân viên và số liệu trong trang này đều được sinh ngẫu nhiên để minh họa.':'All names, staff IDs and figures on this page are randomly generated for illustration.',
// vị trí, rank
'Trưởng kho':'Warehouse Manager','Giám sát kho vận':'Warehouse Supervisor','Trưởng nhóm Điều phối Kho vận':'Warehouse Coordination Team Lead',
'Chuyên viên Điều phối Kho vận':'Warehouse Coordination Specialist','Nhân viên Kho Pick/Pack':'Pick/Pack Warehouse Staff','Nhân viên Kho Fix':'Fix Warehouse Staff',
'Lái xe nâng Reachtruck':'Reach Truck Driver','Lái xe nâng Forklift':'Forklift Driver','Miền Bắc':'North','Miền Trung':'Central','Miền Nam':'South',
// trạng thái, lý do, nguồn
'Chuyển đi':'Transferred out','Chuyển đến':'Transferred in','Đã nhận việc':'Onboarded','Chờ nhận việc':'Awaiting onboarding','Hẹn phỏng vấn':'Interview scheduled',
'Không đạt':'Failed','Không đến':'No-show','Đủ người':'Filled','Tạm dừng':'On hold','Đã hủy':'Canceled','Quá hạn':'Overdue','Đang phỏng vấn':'Interviewing',
'Đang tìm CV':'Sourcing','Đang tuyển':'Open','Đang bật':'Enabled','Đang tắt':'Disabled','Vào':'In','Ra':'Out','→ Vào':'→ In','← Ra':'← Out',
'Đến':'In','Đi':'Out','→ Đến':'→ In','← Đi':'← Out','Vào mới':'New hire','Nghỉ việc':'Resignation','Tuyển mới':'New hire',
'Lý do cá nhân':'Personal reasons','Chuyển sang công ty khác':'Job change','Thu nhập':'Compensation','Ca làm không phù hợp':'Unsuitable shifts',
'Nghỉ không báo trước':'Left without notice','Không qua thử việc':'Failed probation',
// thẻ số
'Đang làm việc':'Active headcount','FFM hiện tại':'Current FFM','Vào / Ra tháng 12':'In / Out in December','Tính đến 14/12':'As of 14/12',
'Lịch phỏng vấn sắp tới':'Upcoming interviews','Từ 14/12 trở đi':'From 14/12 onward','Thuyên chuyển đến / đi':'Transfers in / out','Từ 07/2026':'Since 07/2026',
'Trong tháng 12':'In December','Chênh lệch':'Net','Đến trừ đi':'In minus out',
// bảng, ô lọc, nút
'FFM toàn DC':'FFM, whole DC','Theo tuần':'Weekly','Theo tháng':'Monthly','Nhân sự vào / ra':'Staff in / out','Vị trí đang thiếu':'Understaffed positions',
'Vị trí':'Position','Định biên':'Planned HC','Đang làm':'Active','Thiếu':'Gap','Phỏng vấn gần nhất':'Next interviews','Ngày giờ':'Date & time',
'Danh sách nhân sự':'Staff list','Tìm kiếm':'Search','Tên hoặc mã NV':'Name or staff ID','Trạng thái':'Status','Mọi trạng thái':'All statuses','Mọi vị trí':'All positions',
'Mã NV':'Staff ID','Họ tên':'Full name','Ngày vào':'Start date','Ngày nghỉ / chuyển':'Leave / move date','Ghi chú':'Notes',
'Biến động nhân sự':'Staff Movements','Kỳ':'Period','Đầu kỳ':'Opening','Cuối kỳ':'Closing','Tỷ lệ nghỉ':'Turnover rate',
'Danh sách chi tiết':'Details','Ngày rời DC':'Departure date','Ghi chú (lý do)':'Notes (reason)','Ngày':'Date','Loại':'Type','Theo từng DC':'By DC','Nhận từ DC này':'Received from this DC',
'Chuyển sang DC này':'Sent to this DC','Danh sách thuyên chuyển':'Transfer list','Chiều':'Direction','Đến và đi':'In and out','Từ DC':'From DC','Sang DC':'To DC',
'Danh sách thăng tiến':'Promotion list','Mọi vị trí mới':'All new positions','Ngày hiệu lực':'Effective date','Vị trí cũ':'Old position','Rank cũ':'Old rank',
'Vị trí mới':'New position','Rank mới':'New rank','Tuần':'Week','Tháng':'Month','Thăng tiến đến':'Promoted in',
'Cột Thăng tiến: +1 là có người được thăng tiến lên vị trí này, −1 là có người rời vị trí này để lên vị trí cao hơn, ±0 là vừa có người lên vừa có người đi.':
 'Promotions column: +1 means someone was promoted into this position, −1 means someone left it for a higher one, ±0 means both happened.',
'Toàn DC':'Whole DC','Theo dõi tuyển dụng theo yêu cầu':'Hiring progress by request','Bấm mã yêu cầu để xem ứng viên':'Click a request code to see its candidates',
'+ Thêm yêu cầu':'+ Add request','Mã yêu cầu':'Request code','Cần tuyển':'Needed','Hẹn PV':'Scheduled','Chờ OB':'Awaiting OB','Đã OB':'Onboarded','Còn thiếu':'Remaining',
'Ngày mở':'Opened','Cần trước':'Needed by','Danh sách phỏng vấn':'Interview list','Lịch sắp tới xếp trước':'Upcoming first','Kết quả':'Result','Mọi kết quả':'All results',
'Yêu cầu':'Request','Mọi yêu cầu':'All requests','Ngày PV':'Interview date','Giờ':'Time','Nguồn':'Source','Không có dòng nào khớp bộ lọc.':'No rows match the filters.',
// form yêu cầu tuyển
'Thêm yêu cầu tuyển':'Add hiring request','Vị trí *':'Position *','Phòng ban (Function)':'Function','Miền':'Region','Đơn vị (Unit)':'Unit',
'Số người cần tuyển':'Headcount needed','Ngày yêu cầu *':'Request date *','Hạn cần có người':'Needed by','Tình trạng':'State','Hủy':'Cancel','Lưu':'Save','Đóng':'Close',
'Đang tìm CV / Đang phỏng vấn / Chờ nhận việc / Đủ người do hệ thống tự suy ra từ hồ sơ được gắn.':
 'Sourcing / Interviewing / Awaiting onboarding / Filled are derived automatically from the linked candidates.',
'Danh sách yêu cầu của tất cả DC':'Requests from all DCs','Người tạo':'Created by','Xem trên hub →':'View on hub →',
'Yêu cầu do TA nhập hoặc DC gửi từ hub.':'Requests entered by TA or sent by a DC from its hub.',
'Màn này đã có sẵn trong app, demo không dựng lại. Phần mới nằm ở nhóm':'This screen already exists in the app and is not rebuilt in the demo. The new part is in the group',
// app tổng
'Khai báo hub của từng DC: tên miền, kho gắn, mục được xem và người được xem.':'Set up each DC hub: domain, linked warehouse, visible sections and viewers.',
'Danh sách nhân viên của từng DC và người mới nhận việc.':'Staff list per DC and new joiners.',
'Thuyên chuyển, thăng tiến, nghỉ việc: ghi một lần, FFM và hub tự cập nhật.':'Transfers, promotions, resignations: record once, FFM and hubs update automatically.',
'Nơi TA nhập liệu; các hub đọc chung dữ liệu này':'Where TA enters data; all hubs read from it',
'Danh sách hub':'Hub list','Tên miền':'Domain','Kho gắn':'Linked warehouse','Người xem':'Viewers','Cấu hình':'Configure','Mở hub →':'Open hub →',
'Cấu hình:':'Settings:','Tên miền con':'Subdomain','Kho gắn (theo tab FFM)':'Linked warehouse (FFM tab)','DC được thấy mục nào':'Sections this DC can see',
'Ai được đăng nhập xem hub này':'Who can sign in to this hub','Mỗi dòng một email':'One email per line','Lưu cấu hình':'Save settings',
'Thêm nhân viên mới nhận việc':'Add a new joiner','Thêm':'Add','hồ sơ':'records','Ghi thuyên chuyển':'Record transfer','Ghi thăng tiến':'Record promotion',
'Ghi nghỉ việc':'Record resignation','Nhân viên':'Employee','— Chọn người —':'— Select a person —','Lý do':'Reason',
'Ghi một lần: DC đi trừ người, DC đến cộng người, FFM hai bên tự tính lại.':'Recorded once: the old DC loses one, the new DC gains one, and both FFMs are recalculated.',
'Đổi vị trí trong cùng DC: tổng quân số giữ nguyên, FFM của hai vị trí tự tính lại.':'A position change within the same DC: total headcount is unchanged and both positions are recalculated.',
'Vừa ghi trong lần xem này':'Recorded in this session','Tải lại trang là về dữ liệu ban đầu':'Reload the page to reset the data',
'Nội dung':'Details','Ảnh hưởng FFM':'FFM impact','Hub này đang tắt. Liên hệ đội TA để mở lại.':'This hub is turned off. Contact the TA team to re-enable it.',
};
// Câu có số / tên chen giữa
const EN_RE=[
 [/^Đã lưu cấu hình (.+)\.$/,'Settings saved for $1.'],
 [/^Đã thêm (.+) \((.+)\) vào (.+)\.$/,'Added $1 ($2) to $3.'],
 [/^Đã chuyển (.+) sang (.+)\.$/,'Transferred $1 to $2.'],
 [/^Đã ghi nghỉ việc cho (.+)\.$/,'Resignation recorded for $1.'],
 [/^Đã ghi thăng tiến cho (.+) lên (.+)\.$/,'Promotion recorded: $1 to $2.'],
 [/^Đã tạo yêu cầu (.+): (\d+) (.+) cho (.+)\.$/,'Request $1 created: $2 × $3 for $4.'],
 [/^Vị trí mới phải cao hơn vị trí hiện tại \((.+), rank (.+)\)\.$/,'The new position must be higher than the current one ($1, rank $2).'],
 [/^Ngày hiệu lực phải từ ngày vào \((.+)\) trở đi\.$/,'The effective date must be on or after the start date ($1).'],
 [/^Ngày hiệu lực phải từ (.+) trở đi\.$/,'The effective date must be on or after $1.'],
 [/^Tên miền con chỉ gồm.*$/,'A subdomain may only contain lowercase letters without accents, digits and hyphens.'],
 [/^Tên miền con này đã dùng cho DC khác\.$/,'This subdomain is already used by another DC.'],
 [/^Số người cần tuyển phải từ 1 đến 500\.$/,'Headcount needed must be between 1 and 500.'],
 [/^Hạn cần có người không được trước ngày yêu cầu\.$/,'"Needed by" cannot be before the request date.'],
 [/^Chưa chọn ngày yêu cầu\.$/,'Select a request date.'],
 [/^Chưa chọn nhân viên\.$/,'Select an employee.'],
 [/^Chưa nhập họ tên\.$/,'Enter a full name.'],
 [/^\/ (.+)$/,(_,x)=>'/ '+(EN[x]??x)],
 [/^Vào: /gm,'In: '],[/^Ra: /gm,'Out: '],
 [/^Tổng · /,'Total · '],[/^Biểu đồ FFM/,'FFM chart'],[/^FFM chart toàn DC$/,'FFM chart, whole DC'],
 [/^Nhân sự rời DC \((\d+)\)$/,'Departures ($1)'],[/^Nhân sự gia nhập \((\d+)\)$/,'New arrivals ($1)'],
 [/số liệu đến thứ Hai/g,'data as of Monday'],
 [/Định biên (\d+)/g,'Planned HC $1'],
 [/Còn thiếu (\d+) người/g,'$1 short'],
 [/(\d+) yêu cầu tuyển đang mở/g,'$1 open hiring requests'],
 [/\(từ 07\/2026\)/g,'(since 07/2026)'],
 [/(\d+) người/g,'$1 people'],
 [/(\d+) lượt/g,'$1 moves'],
 [/(\d+) ứng viên/g,'$1 candidates'],
 [/(\d+) hồ sơ/g,'$1 records'],
 [/(\d) people$/g,'$1 people'],
 [/✓ từ 95%/g,'✓ 95% and up'],
 [/Tuần (\d+)/g,'Week $1'],
 [/Tháng (\d+)/g,'Month $1'],
 [/\(đến 14\/12\)/g,'(to 14/12)'],
 [/Nhân sự vào/g,'Staff in'],
 [/^Sang (.+)/,'To $1'],[/^Đến từ (.+)/,'From $1'],[/^Thăng tiến từ (.+)/,'Promoted from $1'],
 [/^Chuyển sang (.+)/,'Moved to $1'],[/^Chuyển từ (.+)/,'Moved from $1'],
 [/^Quản lý ([A-Z]{2})$/,'$1 Manager'],
 [/, từ (\d)/,', from $1'],
 [/\bT(7|8|9|10|11|12)\b/g,(_,m)=>({7:'Jul',8:'Aug',9:'Sep',10:'Oct',11:'Nov',12:'Dec'})[m]],
];
// Chỉ cụm từ nhiều chữ mới được thay giữa câu, để không đụng tên người.
const EN_PHRASES=Object.keys(EN).filter(k=>k.includes(' ')).sort((a,b)=>b.length-a.length);
function toEnglish(text){
  const key=text.trim();
  if(!key) return text;
  if(Object.hasOwn(EN,key)) return text.replace(key,()=>EN[key]);
  let out=key;
  for(const [re,to] of EN_RE) out=out.replace(re,to);
  if(Object.hasOwn(EN,out)) return text.replace(key,()=>EN[out]);
  for(const p of EN_PHRASES) if(out.includes(p)) out=out.split(p).join(EN[p]);
  return text.replace(key,()=>out);
}

let lang='vi';
try{lang=new URLSearchParams(location.search).get('lang')||localStorage.getItem('dchub.lang')||'vi';}catch{}
const ATTRS=['placeholder','aria-label','data-tip','title'];
function swap(store,key,value){
  // store giữ bản tiếng Việt gốc để chuyển qua lại
  const mem=store.__i18n??={}, m=mem[key], vi=m&&m.shown===value?m.vi:value, shown=lang==='en'?toEnglish(vi):vi;
  mem[key]={vi,shown};
  return shown;
}
function translate(root){
  const walk=n=>{
    if(n.nodeType===3){const p=n.parentNode.nodeName;if(p==='SCRIPT'||p==='STYLE'||p==='TEXTAREA')return;const v=swap(n,'text',n.nodeValue);if(v!==n.nodeValue)n.nodeValue=v;return;}
    if(n.nodeType!==1||n.nodeName==='SCRIPT'||n.nodeName==='STYLE') return;
    // option không có value thì lấy chữ làm giá trị: ghim giá trị gốc trước khi dịch
    if(n.nodeName==='OPTION'&&!n.hasAttribute('value')) n.setAttribute('value',n.textContent);
    for(const a of ATTRS){const v=n.getAttribute(a);if(v!==null){const s=swap(n,a,v);if(s!==v)n.setAttribute(a,s);}}
    n.childNodes.forEach(walk);
  };
  walk(root);
}
function applyLang(){
  translate(document.body);
  document.documentElement.lang=lang;
  document.querySelectorAll('[data-lang]').forEach(b=>b.className=b.dataset.lang===lang?'on':'');
}
if(typeof MutationObserver!=='undefined'){
  new MutationObserver(list=>{if(lang==='en')for(const m of list)for(const n of m.addedNodes)if(n.isConnected)translate(n);})
    .observe(document.body,{childList:true,subtree:true});
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-lang]'); if(!b) return;
    lang=b.dataset.lang; try{localStorage.setItem('dchub.lang',lang);}catch{}
    render(); applyLang();
  });
  applyLang();
}
