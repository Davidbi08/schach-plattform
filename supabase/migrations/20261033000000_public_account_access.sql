create or replace function public.has_site_access()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select auth.uid() is not null;
$$;

revoke all on function public.has_site_access() from public;
grant execute on function public.has_site_access() to anon, authenticated, service_role;

notify pgrst, 'reload config';
