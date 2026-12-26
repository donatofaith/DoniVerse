-- DoniVerse version 1 launch migration
-- Run LAST, after every other file in this folder, in the Supabase SQL editor.
-- Safe to run more than once. It only adds things, so the currently live app keeps working.
-- Order: 1) security-hardening.sql, then this file  2) deploy broadcast-approved-content  3) deploy the app.

begin;

do $$
begin
  if to_regprocedure('public.is_doniverse_admin(uuid)') is null
     or to_regprocedure('public.is_doniverse_super_admin(uuid)') is null
     or to_regprocedure('public.list_doniverse_admins()') is null then
    raise exception 'Run supabase/doniverse-rebrand.sql before launch-v1.sql';
  end if;
  if to_regclass('public.notification_broadcasts') is null then
    raise exception 'Run supabase/email-notifications.sql before launch-v1.sql';
  end if;
  if to_regclass('public.place_suggestions') is null then
    raise exception 'Run supabase/student-place-suggestions.sql before launch-v1.sql';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Moderation: reasons, who reviewed, and opt-in student emails
-- ---------------------------------------------------------------------------
alter table public.events
  add column if not exists notify_students boolean not null default false,
  add column if not exists review_note text,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz;

alter table public.communities
  add column if not exists notify_students boolean not null default false,
  add column if not exists review_note text,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz;

create or replace function public.moderate_doniverse_content(
  p_kind text,
  p_id uuid,
  p_status text,
  p_note text default null,
  p_notify boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_note text := case when p_status = 'rejected' then left(nullif(trim(coalesce(p_note, '')), ''), 500) end;
begin
  if not public.is_doniverse_admin(v_uid) then
    raise exception 'Admin access required';
  end if;
  if p_status not in ('approved', 'rejected') then
    raise exception 'Invalid review decision';
  end if;

  if p_kind = 'event' then
    update public.events set
      status = p_status,
      approved_by = case when p_status = 'approved' and status <> 'approved' then v_uid else approved_by end,
      approved_at = case when p_status = 'approved' and status <> 'approved' then now() else approved_at end,
      reviewed_by = v_uid,
      reviewed_at = now(),
      review_note = v_note,
      notify_students = p_status = 'approved' and (notify_students or coalesce(p_notify, false)),
      updated_at = now()
    where id = p_id;
  elsif p_kind = 'community' then
    update public.communities set
      status = p_status,
      reviewed_by = v_uid,
      reviewed_at = now(),
      review_note = v_note,
      notify_students = p_status = 'approved' and (notify_students or coalesce(p_notify, false)),
      updated_at = now()
    where id = p_id;
  else
    raise exception 'Unknown content type';
  end if;

  if not found then
    raise exception 'That submission no longer exists';
  end if;
end;
$$;

revoke all on function public.moderate_doniverse_content(text, uuid, text, text, boolean) from public, anon;
grant execute on function public.moderate_doniverse_content(text, uuid, text, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Super admins cannot demote themselves by re-adding their own email
-- ---------------------------------------------------------------------------
create or replace function public.set_doniverse_admin_by_email(target_email text, target_role text default 'admin')
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user_id uuid;
  v_email text := lower(trim(target_email));
  v_role text := lower(trim(target_role));
begin
  if not public.is_doniverse_super_admin(auth.uid()) then
    raise exception 'Super admin access required';
  end if;
  if v_role not in ('admin', 'super_admin') then
    raise exception 'Invalid admin role';
  end if;

  select usr.id into v_user_id from auth.users as usr where lower(usr.email::text) = v_email limit 1;
  if v_user_id is null then
    raise exception 'No DoniVerse account was found with that email';
  end if;
  if v_user_id = auth.uid() and v_role <> 'super_admin' then
    raise exception 'You cannot remove your own super admin access. Ask another super admin to do it.';
  end if;

  insert into public.admin_users as au (user_id, role)
  values (v_user_id, v_role)
  on conflict (user_id) do update set role = excluded.role;

  return jsonb_build_object('user_id', v_user_id, 'email', v_email, 'role', v_role);
end;
$$;

revoke all on function public.set_doniverse_admin_by_email(text, text) from public, anon;
grant execute on function public.set_doniverse_admin_by_email(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Student email preferences, and visible, retryable broadcasts
-- ---------------------------------------------------------------------------
create table if not exists public.email_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  updates_enabled boolean not null default true,
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  updated_at timestamptz not null default now()
);
alter table public.email_preferences enable row level security;
revoke all on table public.email_preferences from anon, authenticated;
grant all on table public.email_preferences to service_role;

create or replace function public.get_doniverse_email_updates()
returns boolean language sql stable security definer set search_path = public
as $$ select coalesce((select updates_enabled from public.email_preferences where user_id = auth.uid()), true); $$;

create or replace function public.set_doniverse_email_updates(p_enabled boolean)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sign in to change email updates'; end if;
  insert into public.email_preferences (user_id, updates_enabled)
  values (auth.uid(), coalesce(p_enabled, true))
  on conflict (user_id) do update set updates_enabled = excluded.updates_enabled, updated_at = now();
end;
$$;

-- Used by the unsubscribe link, so it works without signing in.
create or replace function public.unsubscribe_doniverse_emails(p_token uuid)
returns boolean language plpgsql security definer set search_path = public
as $$
begin
  update public.email_preferences set updates_enabled = false, updated_at = now()
  where unsubscribe_token = p_token;
  return found;
end;
$$;

revoke all on function public.get_doniverse_email_updates() from public, anon;
revoke all on function public.set_doniverse_email_updates(boolean) from public, anon;
revoke all on function public.unsubscribe_doniverse_emails(uuid) from public;
grant execute on function public.get_doniverse_email_updates() to authenticated;
grant execute on function public.set_doniverse_email_updates(boolean) to authenticated;
grant execute on function public.unsubscribe_doniverse_emails(uuid) to anon, authenticated;

alter table public.notification_broadcasts
  add column if not exists sent_through timestamptz,
  add column if not exists updated_at timestamptz not null default now();
grant all on table public.notification_broadcasts to service_role;

create or replace function public.list_doniverse_broadcasts()
returns table (id uuid, content_kind text, title text, status text, recipients_count integer,
  error_message text, created_at timestamptz, can_retry boolean)
language sql stable security definer set search_path = public
as $$
  select b.id, b.content_kind, b.title, b.status, b.recipients_count, b.error_message, b.created_at,
    (b.status = 'failed' or (b.status = 'sending' and b.updated_at < now() - interval '15 minutes'))
  from public.notification_broadcasts b
  where public.is_doniverse_admin(auth.uid())
  order by b.created_at desc
  limit 10;
$$;

-- Turning notify_students off and on again fires the approval webhook, which resumes the send.
create or replace function public.retry_doniverse_broadcast(p_id uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare b public.notification_broadcasts%rowtype;
begin
  if not public.is_doniverse_admin(auth.uid()) then raise exception 'Admin access required'; end if;
  select * into b from public.notification_broadcasts where id = p_id for update;
  if not found then raise exception 'That email was not found'; end if;
  if not (b.status = 'failed' or (b.status = 'sending' and b.updated_at < now() - interval '15 minutes')) then
    raise exception 'This email is already sent or still sending';
  end if;
  update public.notification_broadcasts set status = 'failed', updated_at = now() where id = p_id;

  if b.content_kind = 'event' then
    update public.events set notify_students = false where id = b.content_id and status = 'approved';
    update public.events set notify_students = true where id = b.content_id and status = 'approved';
  else
    update public.communities set notify_students = false where id = b.content_id and status = 'approved';
    update public.communities set notify_students = true where id = b.content_id and status = 'approved';
  end if;
  if not found then raise exception 'That item is no longer approved, so there is nothing to send'; end if;
end;
$$;

revoke all on function public.list_doniverse_broadcasts() from public, anon;
revoke all on function public.retry_doniverse_broadcast(uuid) from public, anon;
grant execute on function public.list_doniverse_broadcasts() to authenticated;
grant execute on function public.retry_doniverse_broadcast(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Admin activity log
-- ---------------------------------------------------------------------------
create table if not exists public.admin_activity (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  subject_kind text not null,
  subject_id text not null,
  subject_title text,
  created_at timestamptz not null default now()
);
create index if not exists admin_activity_created_idx on public.admin_activity (created_at desc);
alter table public.admin_activity enable row level security;
revoke all on table public.admin_activity from anon, authenticated;

create or replace function public.log_doniverse_admin_activity()
returns trigger language plpgsql security definer set search_path = public, auth
as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) else '{}'::jsonb end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) else '{}'::jsonb end;
  r jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_action text;
  v_title text;
begin
  -- Student submissions and server jobs are not admin actions.
  if auth.uid() is null or not public.is_doniverse_admin(auth.uid()) then return null; end if;

  if tg_op = 'INSERT' then v_action := 'added';
  elsif tg_op = 'DELETE' then v_action := 'deleted';
  elsif n ->> 'status' is distinct from o ->> 'status' then v_action := n ->> 'status';
  elsif n ->> 'role' is distinct from o ->> 'role' then v_action := 'changed role of';
  elsif n ->> 'notify_students' is distinct from o ->> 'notify_students' then
    if n ->> 'notify_students' = 'true' then v_action := 'emailed students about'; else return null; end if;
  elsif (n - 'updated_at' - 'updated_by') = (o - 'updated_at' - 'updated_by') then return null;
  else v_action := 'edited';
  end if;

  v_title := coalesce(r ->> 'title', r ->> 'name');
  if tg_table_name = 'admin_users' then
    select email::text into v_title from auth.users where id = (r ->> 'user_id')::uuid;
  end if;

  insert into public.admin_activity (actor_id, action, subject_kind, subject_id, subject_title)
  values (auth.uid(), v_action,
    case tg_table_name when 'events' then 'event' when 'communities' then 'community' when 'places' then 'place'
      when 'place_suggestions' then 'place suggestion' else 'admin' end,
    coalesce(r ->> 'id', r ->> 'user_id'), v_title);
  return null;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['events','communities','places','place_suggestions','admin_users'] loop
    execute format('drop trigger if exists doniverse_admin_activity on public.%I', t);
    execute format('create trigger doniverse_admin_activity after insert or update or delete on public.%I
      for each row execute function public.log_doniverse_admin_activity()', t);
  end loop;
end $$;

create or replace function public.list_doniverse_activity(p_limit integer default 20)
returns table (id bigint, actor_email text, action text, subject_kind text, subject_title text, created_at timestamptz)
language sql stable security definer set search_path = public, auth
as $$
  select a.id, u.email::text, a.action, a.subject_kind, a.subject_title, a.created_at
  from public.admin_activity a left join auth.users u on u.id = a.actor_id
  where public.is_doniverse_admin(auth.uid())
  order by a.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100);
$$;
revoke all on function public.list_doniverse_activity(integer) from public, anon;
grant execute on function public.list_doniverse_activity(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Students: my submissions, saved items, Journey progress
-- ---------------------------------------------------------------------------
create or replace function public.list_my_doniverse_submissions()
returns table (kind text, id text, title text, status text, note text, created_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select * from (
    select 'place', s.id::text, s.name, s.status, case when s.status = 'rejected' then s.admin_note end, s.created_at
      from public.place_suggestions s where s.created_by = auth.uid()
    union all
    select 'event', e.id::text, e.title, e.status, case when e.status = 'rejected' then e.review_note end, e.created_at
      from public.events e where e.created_by = auth.uid()
    union all
    select 'community', c.id::text, c.name, c.status, case when c.status = 'rejected' then c.review_note end, c.created_at
      from public.communities c where c.created_by = auth.uid()
  ) as mine(kind, id, title, status, note, created_at)
  order by created_at desc
  limit 100;
$$;
revoke all on function public.list_my_doniverse_submissions() from public, anon;
grant execute on function public.list_my_doniverse_submissions() to authenticated;

create table if not exists public.saved_items (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('place','event','community')),
  item_id text not null check (char_length(item_id) <= 64),
  title text not null check (char_length(title) <= 200),
  subtitle text check (char_length(subtitle) <= 200),
  href text not null check (href like '/%' and href not like '//%' and char_length(href) <= 300),
  created_at timestamptz not null default now(),
  primary key (user_id, kind, item_id)
);
alter table public.saved_items enable row level security;
drop policy if exists "Students manage own saved items" on public.saved_items;
create policy "Students manage own saved items" on public.saved_items
for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on table public.saved_items from anon;
grant select, insert, update, delete on table public.saved_items to authenticated;

create table if not exists public.journey_progress (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  statuses jsonb not null default '{}'::jsonb
    check (jsonb_typeof(statuses) = 'object' and char_length(statuses::text) <= 4000),
  updated_at timestamptz not null default now()
);
alter table public.journey_progress enable row level security;
drop policy if exists "Students manage own journey" on public.journey_progress;
create policy "Students manage own journey" on public.journey_progress
for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on table public.journey_progress from anon;
grant select, insert, update, delete on table public.journey_progress to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Profiles: each student can reach only their own row
-- Existing policies are left in place. Run supabase/launch-check.sql afterwards
-- to see whether an older, wider policy still needs removing.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and cmd in ('SELECT', 'ALL')) then
    create policy "Users can view their own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and cmd in ('INSERT', 'ALL')) then
    create policy "Users can create their own profile" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and cmd in ('UPDATE', 'ALL')) then
    create policy "Users can update their own profile" on public.profiles for update to authenticated
      using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 7. Email webhook: runs only when an admin asks to email students
-- The live project posts to the edge function through pg_net with its own secret.
-- ---------------------------------------------------------------------------
create table if not exists public.notification_internal_config (
  id smallint primary key check (id = 1),
  webhook_secret text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.notification_internal_config (id) values (1) on conflict (id) do nothing;
alter table public.notification_internal_config enable row level security;
revoke all on table public.notification_internal_config from public, anon, authenticated;
grant select on table public.notification_internal_config to service_role;

create or replace function public.dispatch_doniverse_approval_notification()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_secret text;
begin
  if not (new.status = 'approved' and new.notify_students) then return new; end if;
  if tg_op = 'UPDATE' then
    if old.status = 'approved' and old.notify_students then return new; end if;
  end if;

  select webhook_secret into v_secret from public.notification_internal_config where id = 1;
  if v_secret is null then return new; end if;

  perform net.http_post(
    url := 'https://besnedzamawzqeggbscl.supabase.co/functions/v1/broadcast-approved-content',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-doniverse-webhook', v_secret),
    body := jsonb_build_object(
      'type', tg_op, 'table', tg_table_name, 'schema', tg_table_schema, 'record', to_jsonb(new),
      'old_record', case when tg_op = 'UPDATE' then to_jsonb(old) end
    ),
    timeout_milliseconds := 5000
  );
  return new;
end;
$$;
revoke all on function public.dispatch_doniverse_approval_notification() from public, anon, authenticated;

drop trigger if exists doniverse_event_approval_notification on public.events;
create trigger doniverse_event_approval_notification
after insert or update of status, notify_students on public.events
for each row execute function public.dispatch_doniverse_approval_notification();
drop trigger if exists doniverse_community_approval_notification on public.communities;
create trigger doniverse_community_approval_notification
after insert or update of status, notify_students on public.communities
for each row execute function public.dispatch_doniverse_approval_notification();

-- ---------------------------------------------------------------------------
-- 8. Visitors who are not signed in have no use for the admin functions.
-- Each one already checks who is calling; this closes the door as well.
-- ---------------------------------------------------------------------------
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prosecdef
      and p.proname in ('is_doniverse_admin','is_doniverse_super_admin','is_futago_admin','is_futago_super_admin',
        'list_doniverse_admins','list_futago_admins','set_doniverse_admin_by_email','set_futago_admin_by_email',
        'remove_doniverse_admin','remove_futago_admin')
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('handle_new_user','auto_publish_admin_place_suggestion','log_doniverse_admin_activity')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;

commit;
