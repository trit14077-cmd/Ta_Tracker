-- Chỉ cho stack GCP (KHÔNG nằm trong supabase/migrations, không áp lên Supabase).
-- Lặp lại quy tắc của policy trên storage.objects (0055, 0058) để handler `storage` kiểm quyền bằng JWT người dùng.
-- Gọi qua PostgREST bằng token của người dùng ⇒ auth.uid() là người đó.
create or replace function public.storage_can(p_bucket text, p_name text, p_op text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select case
    when p_bucket = 'interview-flow' then
      case when p_op = 'select' then auth.uid() is not null else coalesce(app.is_admin(), false) end
    when p_bucket = 'ctv-docs' then
      coalesce(app.can_manage_ctv(
        case when split_part(p_name, '/', 1) ~ '^[0-9]{1,18}$' then (split_part(p_name, '/', 1))::bigint end), false)
    else false
  end
$$;
revoke all on function public.storage_can(text, text, text) from public, anon;
grant execute on function public.storage_can(text, text, text) to authenticated;
