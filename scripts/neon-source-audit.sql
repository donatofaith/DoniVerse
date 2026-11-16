-- DoniVerse source audit (read-only)
-- Run ONLY in the original DoniVerse Supabase project's SQL Editor.
-- Returns metadata and approximate table counts. No user profiles, emails, keys or password hashes.
-- Do not run against the Vimbre project.

select 'database' as section, current_database() as object_name,
       jsonb_build_object('version', current_setting('server_version'),
                          'size_bytes', pg_database_size(current_database())) as details
union all
select 'extension', e.extname, jsonb_build_object('version',e.extversion)
from pg_extension e
union all
select 'table', n.nspname || '.' || c.relname,
       jsonb_build_object('estimated_rows', greatest(c.reltuples, 0)::bigint,
                          'size_bytes', pg_total_relation_size(c.oid),
                          'rls_enabled', c.relrowsecurity)
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r','p')
  and n.nspname in ('public','auth','storage')
union all
select 'policy', p.schemaname || '.' || p.tablename || ':' || p.policyname,
       jsonb_build_object('command', p.cmd, 'roles', p.roles, 'permissive',p.permissive)
from pg_policies p where p.schemaname in ('public','storage')
union all
select 'function', n.nspname || '.' || p.proname,
       jsonb_build_object('security_definer',p.prosecdef)
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
order by section, object_name;
