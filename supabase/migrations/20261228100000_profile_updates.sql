-- Saving a name, language or preference failed since 20261222100000_usernames: the rule on profiles.username calls
-- private.username_reserved, and Postgres checks every rule of a row with the rights of whoever changes it.
-- The function only compares a word with a fixed list. It reads no table, and the private schema isn't part of the API.
grant execute on function private.username_reserved(text) to authenticated, service_role;
