-- Indexes for the links from an account to what its owner edited or decided. Without them, deleting an
-- account reads each of these tables from start to end.
create index library_entries_updated_by_idx on public.library_entries (updated_by) where updated_by is not null;
create index library_entry_revisions_actor_idx on public.library_entry_revisions (actor_id) where actor_id is not null;
create index blog_authors_updated_by_idx on public.blog_authors (updated_by) where updated_by is not null;
create index blogs_last_editor_idx on public.blogs (last_editor) where last_editor is not null;
create index blogs_deleted_by_idx on public.blogs (deleted_by) where deleted_by is not null;
create index blog_assets_uploader_idx on public.blog_assets (uploader_id) where uploader_id is not null;
create index blog_revisions_editor_idx on public.blog_revisions (editor_id) where editor_id is not null;
create index blog_reviews_reviewer_idx on public.blog_reviews (reviewer_id) where reviewer_id is not null;
create index blog_reports_reporter_idx on public.blog_reports (reporter_id) where reporter_id is not null;
create index blog_reports_reviewed_by_idx on public.blog_reports (reviewed_by) where reviewed_by is not null;
create index blog_admin_actions_admin_idx on public.blog_admin_actions (admin_id) where admin_id is not null;
