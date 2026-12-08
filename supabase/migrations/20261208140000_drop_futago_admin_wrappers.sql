begin;

drop function if exists public.is_futago_admin(uuid);
drop function if exists public.is_futago_super_admin(uuid);
drop function if exists public.list_futago_admins();
drop function if exists public.set_futago_admin_by_email(text, text);
drop function if exists public.remove_futago_admin(uuid);

commit;
