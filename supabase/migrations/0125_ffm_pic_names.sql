-- 0125_ffm_pic_names: TA thấy tên đăng nhập của mọi PIC trên bảng FFM (user chốt 29/12/2026).
--  - Không nới policy profiles_read: hàm chỉ trả 4 cột cần để đổi mã PIC ra tên, không có họ tên, quyền xem tab hay id.
--  - Admin và TA đang mở: thấy mọi tài khoản PIC chưa xóa. Intern: chỉ thấy tên của mình, như trước.
-- Hoàn tác: supabase/rollback/0125_ffm_pic_names_rollback.sql.
create or replace function public.ffm_pic_names()
returns table (username text, pic_code text, role text, active boolean)
language sql stable security definer set search_path = ''
as $$
  select p.username::text, p.pic_code::text, p.role::text, p.active
    from public.profiles me
    join public.profiles p on p.id = me.id or me.role = 'admin' or me.pic_code !~ '^Intern[0-9]+-'
   where me.id = (select auth.uid()) and me.active
     and p.role = 'pic' and p.pic_code is not null and p.deleted_at is null
   order by p.username
$$;
revoke all on function public.ffm_pic_names() from public, anon;
grant execute on function public.ffm_pic_names() to authenticated, service_role;
