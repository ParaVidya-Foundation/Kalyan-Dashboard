-- public/Report is a folder of the site now, so nobody can take "report" as a username.
-- The rest of the list stays as it is.
do $$
declare def text := pg_get_functiondef('private.username_reserved(text)'::regprocedure);
begin
  if position('''report''' in def) = 0 then
    def := replace(def, '''welcome'',', '''welcome'', ''report'',');
    if position('''report''' in def) = 0 then raise exception 'username_reserved has changed: add the name by hand'; end if;
    execute def;
  end if;
end $$;
