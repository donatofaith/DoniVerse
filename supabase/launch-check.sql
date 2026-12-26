-- DoniVerse launch check. Read-only: changes nothing and returns no student data.
-- Paste into the Supabase SQL editor and read the "result" column.

with checks(item, result) as (
  select 'Row security on: ' || c.relname, case when c.relrowsecurity then 'OK' else 'PROBLEM: row security is off' end
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'
  union all
  select 'Profile policy: ' || policyname || ' (' || cmd || ')',
    case when coalesce(qual, '') || coalesce(with_check, '') ~ 'auth\.uid\(\)' then 'OK: ' else 'PROBLEM, may expose every profile: ' end
      || coalesce(qual, with_check, 'no condition')
  from pg_policies where schemaname = 'public' and tablename = 'profiles'
  union all
  select 'Launch migration', case when to_regclass('public.saved_items') is not null then 'OK' else 'MISSING: run launch-v1.sql' end
  union all
  select 'Active places on the map', (select count(*)::text from public.places where is_active)
  union all
  select 'Schools / departments', (select count(*) from public.schools)::text || ' / ' || (select count(*) from public.departments)::text
  union all
  select 'Super admins', (select count(*)::text from public.admin_users where role = 'super_admin')
)
select * from checks order by (result like 'PROBLEM%' or result like 'MISSING%') desc, item;
