-- Takes the blog out of the database again. Export the tables first (BLOG_SYSTEM_ARCHITECTURE.md, "Backup and recovery"):
-- every article is deleted. Empty the `blogs` bucket in Storage before, or its files stay behind without an owner.
-- Checked by lib/server/blog/__tests__/rollback.test.ts.
begin;
drop view if exists private.blog_public cascade;
do $$
declare f record;
begin
  for f in select tablename as name from pg_catalog.pg_tables where schemaname = 'public' and (tablename like 'blog\_%' or tablename = 'blogs') loop
    execute format('drop table public.%I cascade', f.name);
  end loop;
  for f in select p.oid::regprocedure as name from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace where p.proname like 'blog\_%' and n.nspname in ('public', 'private') loop
    execute format('drop function if exists %s cascade', f.name);
  end loop;
end $$;
delete from public.role_permissions where permission = 'blog.manage';
delete from storage.buckets where id = 'blogs';
commit;
