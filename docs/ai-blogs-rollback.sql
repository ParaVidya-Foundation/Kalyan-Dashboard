-- Takes AI Blogs out of the database again: every article is deleted, so export the tables first. Empty the `ai-blogs`
-- bucket in Storage before. Checked by lib/server/blog/__tests__/ai.test.ts.
begin;
drop view if exists private.ai_blog_public cascade;
do $$
declare f record;
begin
  for f in select tablename as name from pg_catalog.pg_tables where schemaname = 'public' and (tablename like 'ai\_blog\_%' or tablename = 'ai_blogs') loop execute format('drop table public.%I cascade', f.name); end loop;
  for f in select p.oid::regprocedure as sig from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace where p.proname like 'ai\_blog\_%' and n.nspname in ('public', 'private') loop execute format('drop function if exists %s cascade', f.sig); end loop;
end $$;
delete from storage.buckets where id = 'ai-blogs';
commit;
