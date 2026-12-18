-- KALYAN Research, part 1 of 3: the new roles. A new enum value cannot be used in the transaction
-- that adds it, so this file must be applied, and finished, before the others.
alter type public.app_role add value if not exists 'author';
alter type public.app_role add value if not exists 'reviewer';
alter type public.app_role add value if not exists 'moderator';
alter type public.app_role add value if not exists 'editor';
