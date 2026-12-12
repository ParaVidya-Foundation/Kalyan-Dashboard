-- Performance Advisor fixes (no change in who can see what):
--  * "Multiple permissive policies": Postgres evaluates every permissive policy for each row,
--    so the "own row" and "admin" SELECT policies are merged into one per table.
--  * "Unindexed foreign key": user_roles.granted_by gets a covering index.

drop policy "profiles: read own" on public.profiles;
drop policy "profiles: admins read all" on public.profiles;
create policy "profiles: read own, or all with users.read" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.has_permission('users.read')));

drop policy "user_roles: read own" on public.user_roles;
drop policy "user_roles: admins read all" on public.user_roles;
create policy "user_roles: read own, or all with users.read" on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.has_permission('users.read')));

create index user_roles_granted_by_idx on public.user_roles (granted_by);
