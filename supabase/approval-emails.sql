-- Approval emails. Run after launch-v1.sql. Safe to run more than once.
--   1. The student who submitted an event or community is told when it is approved (admins are not).
--   2. Students who agreed to updates are told about it straight away.
-- Nobody is on the updates list until they say yes.

begin;

-- true = said yes, false = said no, null / no row = not asked yet
alter table public.email_preferences alter column updates_enabled drop not null;
alter table public.email_preferences alter column updates_enabled drop default;

create or replace function public.get_doniverse_email_updates()
returns boolean language sql stable security definer set search_path = public
as $$ select updates_enabled from public.email_preferences where user_id = auth.uid(); $$;

create or replace function public.set_doniverse_email_updates(p_enabled boolean)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sign in to change email updates'; end if;
  if p_enabled is null then raise exception 'Choose yes or no'; end if;
  insert into public.email_preferences (user_id, updates_enabled) values (auth.uid(), p_enabled)
  on conflict (user_id) do update set updates_enabled = excluded.updates_enabled, updated_at = now();
end;
$$;

-- New items email the updates list on approval unless an admin unticks it.
alter table public.events alter column notify_students set default true;
alter table public.communities alter column notify_students set default true;
alter table public.events add column if not exists submitter_emailed_at timestamptz;
alter table public.communities add column if not exists submitter_emailed_at timestamptz;

create or replace function public.moderate_doniverse_content(
  p_kind text, p_id uuid, p_status text, p_note text default null, p_notify boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_notify boolean := coalesce(p_notify, false);
  v_note text := case when p_status = 'rejected' then left(nullif(trim(coalesce(p_note, '')), ''), 500) end;
begin
  if not public.is_doniverse_admin(v_uid) then raise exception 'Admin access required'; end if;
  if p_status not in ('approved', 'rejected') then raise exception 'Invalid review decision'; end if;

  if p_kind = 'event' then
    update public.events set
      status = p_status,
      approved_by = case when p_status = 'approved' and status <> 'approved' then v_uid else approved_by end,
      approved_at = case when p_status = 'approved' and status <> 'approved' then now() else approved_at end,
      reviewed_by = v_uid, reviewed_at = now(), review_note = v_note, updated_at = now(),
      notify_students = p_status = 'approved' and (v_notify or (status = 'approved' and notify_students))
    where id = p_id;
  elsif p_kind = 'community' then
    update public.communities set
      status = p_status,
      reviewed_by = v_uid, reviewed_at = now(), review_note = v_note, updated_at = now(),
      notify_students = p_status = 'approved' and (v_notify or (status = 'approved' and notify_students))
    where id = p_id;
  else
    raise exception 'Unknown content type';
  end if;
  if not found then raise exception 'That submission no longer exists'; end if;
end;
$$;

create or replace function public.dispatch_doniverse_approval_notification()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  n jsonb := to_jsonb(new);
  v_secret text;
  v_was_approved boolean := false;
  v_was_notified boolean := false;
begin
  if new.status <> 'approved' then return new; end if;
  if tg_op = 'UPDATE' then
    v_was_approved := old.status = 'approved';
    v_was_notified := v_was_approved and old.notify_students;
  end if;
  -- Call the function for a new approval, or when an admin asks for the email later.
  if v_was_approved and (v_was_notified or not new.notify_students) then return new; end if;
  -- Nothing to announce once an event is over.
  if coalesce(n ->> 'ends_at', n ->> 'starts_at')::timestamptz < now() - interval '3 hours' then return new; end if;

  select webhook_secret into v_secret from public.notification_internal_config where id = 1;
  if v_secret is null then return new; end if;

  perform net.http_post(
    url := 'https://besnedzamawzqeggbscl.supabase.co/functions/v1/broadcast-approved-content',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-doniverse-webhook', v_secret),
    body := jsonb_build_object(
      'type', tg_op, 'table', tg_table_name, 'schema', tg_table_schema, 'record', n,
      'old_record', case when tg_op = 'UPDATE' then to_jsonb(old) end
    ),
    timeout_milliseconds := 5000
  );
  return new;
end;
$$;

commit;
