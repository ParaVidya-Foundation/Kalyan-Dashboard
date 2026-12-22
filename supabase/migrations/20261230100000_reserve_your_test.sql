-- /your-test is a page now (docs/education-progress.md), so nobody can take it as a username.
-- The rest of the list stays as it is.
do $$
declare def text := pg_get_functiondef('private.username_reserved(text)'::regprocedure);
begin
  if position('''your-test''' in def) = 0 then execute replace(def, '''welcome'',', '''welcome'', ''your-test'','); end if;
end $$;
