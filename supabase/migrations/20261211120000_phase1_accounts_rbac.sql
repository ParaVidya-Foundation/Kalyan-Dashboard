-- =====================================================================================
-- Phase 1: accounts, roles and permissions, audit trail, usage counters.
-- See docs/backend-plan.md §4.
--
-- Security model:
--   * Every table has Row-Level Security enabled. anon has no access to any of them.
--   * Users read and update only their own profile, and only the safe columns
--     (column-level grants). They can never change their status or roles.
--   * Roles are changed only through permission-checked SECURITY DEFINER functions
--     (admin_grant_role / admin_revoke_role / admin_set_account_status). Nobody can act on
--     their own account, and only super admins can touch super admins.
--   * Role and status changes are audited by triggers, so no code path can skip the audit.
--   * Helper functions live in the `private` schema, which the Data API does not expose.
-- =====================================================================================

-- ---------------------------------------------------------------- types
create type public.app_role as enum ('user', 'admin', 'super_admin');
create type public.account_status as enum ('active', 'suspended', 'pending_deletion');

-- ---------------------------------------------------------------- private schema (not exposed by the Data API)
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------- tables
create table public.role_permissions (
  role        public.app_role not null,
  permission  text not null check (permission ~ '^[a-z_]+\.[a-z_]+$'),
  primary key (role, permission)
);
comment on table public.role_permissions is 'RBAC: which permissions each role carries. Changed only by migrations.';

create table public.user_roles (
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        public.app_role not null,
  granted_by  uuid references auth.users (id) on delete set null,
  granted_at  timestamptz not null default now(),
  primary key (user_id, role)
);
create index user_roles_role_idx on public.user_roles (role);
comment on table public.user_roles is 'Roles held by each user. No direct writes by users; see admin_grant_role / admin_revoke_role.';

create table public.profiles (
  id                     uuid primary key references auth.users (id) on delete cascade,
  display_name           text check (display_name is null or char_length(display_name) between 1 and 80),
  avatar_url             text check (avatar_url is null or (avatar_url ~ '^https://' and char_length(avatar_url) <= 2048)),
  locale                 text not null default 'en' check (locale ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  timezone               text not null default 'Asia/Kolkata' check (char_length(timezone) between 1 and 64),
  preferences            jsonb not null default '{}'::jsonb
                           check (jsonb_typeof(preferences) = 'object' and pg_column_size(preferences) <= 8192),
  status                 public.account_status not null default 'active',
  terms_version          text check (terms_version is null or char_length(terms_version) <= 32),
  terms_accepted_at      timestamptz,
  deletion_requested_at  timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index profiles_created_at_idx on public.profiles (created_at desc);
create index profiles_status_idx on public.profiles (status) where status <> 'active';
comment on table public.profiles is 'One row per auth user (created by trigger). Users may edit display_name, avatar_url, locale, timezone, preferences.';

create table public.audit_logs (
  id           bigint generated always as identity primary key,
  actor_id     uuid references auth.users (id) on delete set null,
  action       text not null check (action ~ '^[a-z_]+(\.[a-z_]+)+$'),
  target_type  text check (target_type is null or char_length(target_type) <= 32),
  target_id    text check (target_id is null or char_length(target_id) <= 128),
  metadata     jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  ip_hash      text check (ip_hash is null or char_length(ip_hash) <= 128),
  created_at   timestamptz not null default now()
);
create index audit_logs_created_at_idx on public.audit_logs (created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);
create index audit_logs_target_idx on public.audit_logs (target_type, target_id, created_at desc);
comment on table public.audit_logs is 'Append-only security/admin audit trail. Never store passwords, tokens or birth data here.';

create table public.usage_daily (
  day     date not null,
  metric  text not null check (metric ~ '^[a-z_]+(\.[a-z_]+)*$'),
  count   bigint not null default 0 check (count >= 0),
  primary key (day, metric)
);
comment on table public.usage_daily is 'Aggregate daily counters for the admin dashboard. No personal data.';

-- ---------------------------------------------------------------- privileges (deny by default)
-- Supabase grants broad table privileges to anon/authenticated by default; start from nothing.
revoke all on public.role_permissions, public.user_roles, public.profiles, public.audit_logs, public.usage_daily
  from anon, authenticated;

revoke all on sequence public.audit_logs_id_seq from anon, authenticated;

grant select on public.role_permissions to authenticated;
grant select on public.user_roles to authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, avatar_url, locale, timezone, preferences) on public.profiles to authenticated;
grant select on public.audit_logs to authenticated;
grant select on public.usage_daily to authenticated;

alter table public.role_permissions enable row level security;
alter table public.user_roles       enable row level security;
alter table public.profiles         enable row level security;
alter table public.audit_logs       enable row level security;
alter table public.usage_daily      enable row level security;

-- ---------------------------------------------------------------- helper functions (private)
create function private.has_role(check_role public.app_role)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id and p.status = 'active'
    where ur.user_id = (select auth.uid()) and ur.role = check_role
  );
$$;

create function private.has_permission(check_permission text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.role_permissions rp on rp.role = ur.role
    join public.profiles p on p.id = ur.user_id and p.status = 'active'
    where ur.user_id = (select auth.uid()) and rp.permission = check_permission
  );
$$;

create function private.user_has_role(target uuid, check_role public.app_role)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.user_roles where user_id = target and role = check_role);
$$;

create function private.record_audit(p_action text, p_target_type text, p_target_id text, p_metadata jsonb default '{}'::jsonb)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.audit_logs (actor_id, action, target_type, target_id, metadata)
  values ((select auth.uid()), p_action, p_target_type, p_target_id, coalesce(p_metadata, '{}'::jsonb));
$$;

revoke all on all functions in schema private from public, anon, authenticated;
-- Policies evaluate as the querying role, so authenticated needs these two.
grant execute on function private.has_role(public.app_role) to authenticated;
grant execute on function private.has_permission(text) to authenticated;

-- ---------------------------------------------------------------- RLS policies
-- role_permissions: readable by signed-in users (it is not secret); no writes.
create policy "role_permissions: read" on public.role_permissions
  for select to authenticated using (true);

-- user_roles: own roles, or everyone's with users.read. No insert/update/delete policies.
create policy "user_roles: read own" on public.user_roles
  for select to authenticated using (user_id = (select auth.uid()));
create policy "user_roles: admins read all" on public.user_roles
  for select to authenticated using ((select private.has_permission('users.read')));

-- profiles: own row, or all rows with users.read. Users update only their own row
-- (and only the columns granted above).
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles: admins read all" on public.profiles
  for select to authenticated using ((select private.has_permission('users.read')));
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- audit_logs: admins with audit.read only. Nobody can update or delete (no policies, no grants).
create policy "audit_logs: admins read" on public.audit_logs
  for select to authenticated using ((select private.has_permission('audit.read')));

-- usage_daily: admins with stats.read only.
create policy "usage_daily: admins read" on public.usage_daily
  for select to authenticated using ((select private.has_permission('stats.read')));

-- ---------------------------------------------------------------- triggers
-- New auth user → profile + 'user' role. Display name and avatar come from OAuth/signup metadata.
create function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  name text := nullif(left(btrim(coalesce(meta ->> 'full_name', meta ->> 'name', meta ->> 'display_name', '')), 80), '');
  avatar text := coalesce(meta ->> 'avatar_url', meta ->> 'picture');
begin
  if avatar is not null and (avatar !~ '^https://' or char_length(avatar) > 2048) then
    avatar := null;
  end if;
  insert into public.profiles (id, display_name, avatar_url) values (new.id, name, avatar);
  insert into public.user_roles (user_id, role) values (new.id, 'user');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.touch_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function private.touch_updated_at();

-- Audit every role change and status change, whichever path made it.
create function private.audit_role_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    -- The automatic 'user' role at signup is not interesting enough to log.
    if new.role <> 'user' then
      perform private.record_audit('role.granted', 'user', new.user_id::text, jsonb_build_object('role', new.role));
    end if;
    return new;
  else
    if old.role <> 'user' then
      perform private.record_audit('role.revoked', 'user', old.user_id::text, jsonb_build_object('role', old.role));
    end if;
    return old;
  end if;
end;
$$;

create trigger user_roles_audit
  after insert or delete on public.user_roles
  for each row execute function private.audit_role_change();

create function private.audit_status_change()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.record_audit('account.status_changed', 'user', new.id::text,
    jsonb_build_object('from', old.status, 'to', new.status));
  return new;
end;
$$;

create trigger profiles_audit_status
  after update of status on public.profiles
  for each row when (old.status is distinct from new.status)
  execute function private.audit_status_change();

revoke all on function private.handle_new_user(), private.touch_updated_at(),
  private.audit_role_change(), private.audit_status_change() from public, anon, authenticated;

-- ---------------------------------------------------------------- admin operations (Data API, permission-checked)
create function public.admin_set_account_status(target uuid, new_status public.account_status)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.has_permission('users.suspend') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if target = (select auth.uid()) then
    raise exception 'You cannot change the status of your own account' using errcode = '42501';
  end if;
  if (private.user_has_role(target, 'admin') or private.user_has_role(target, 'super_admin'))
     and not private.has_role('super_admin') then
    raise exception 'Only a super admin can change the status of an admin' using errcode = '42501';
  end if;
  update public.profiles set status = new_status where id = target;
  if not found then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
end;
$$;

create function public.admin_grant_role(target uuid, grant_role public.app_role)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.has_permission('roles.grant') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if target = (select auth.uid()) then
    raise exception 'You cannot change your own roles' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = target) then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
  insert into public.user_roles (user_id, role, granted_by)
  values (target, grant_role, (select auth.uid()))
  on conflict (user_id, role) do nothing;
end;
$$;

create function public.admin_revoke_role(target uuid, revoke_role public.app_role)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.has_permission('roles.grant') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if target = (select auth.uid()) then
    raise exception 'You cannot change your own roles' using errcode = '42501';
  end if;
  if revoke_role = 'user' then
    raise exception 'The base user role cannot be removed' using errcode = '22023';
  end if;
  delete from public.user_roles where user_id = target and role = revoke_role;
end;
$$;

-- Usage counter: called by the server with the secret key only.
create function public.bump_usage(p_metric text, p_amount bigint default 1)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.usage_daily (day, metric, count)
  values ((now() at time zone 'Asia/Kolkata')::date, p_metric, greatest(p_amount, 0))
  on conflict (day, metric) do update set count = public.usage_daily.count + excluded.count;
$$;

revoke all on function public.admin_set_account_status(uuid, public.account_status),
  public.admin_grant_role(uuid, public.app_role), public.admin_revoke_role(uuid, public.app_role),
  public.bump_usage(text, bigint) from public, anon, authenticated;
grant execute on function public.admin_set_account_status(uuid, public.account_status) to authenticated;
grant execute on function public.admin_grant_role(uuid, public.app_role) to authenticated;
grant execute on function public.admin_revoke_role(uuid, public.app_role) to authenticated;
grant execute on function public.bump_usage(text, bigint) to service_role;

-- ---------------------------------------------------------------- seed: role → permissions
insert into public.role_permissions (role, permission) values
  ('admin', 'stats.read'),
  ('admin', 'users.read'),
  ('admin', 'users.suspend'),
  ('admin', 'audit.read'),
  ('super_admin', 'stats.read'),
  ('super_admin', 'users.read'),
  ('super_admin', 'users.suspend'),
  ('super_admin', 'audit.read'),
  ('super_admin', 'roles.grant'),
  ('super_admin', 'users.delete');
