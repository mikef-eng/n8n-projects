-- Sets passwords for the roles baked into the supabase/postgres image so they
-- match POSTGRES_PASSWORD from .env. Adapted from the upstream
-- supabase/supabase docker/volumes/db/roles.sql init script, trimmed to the
-- roles that actually exist without the Auth/Storage/Functions services
-- running (supabase_functions_admin is created by a migration this minimal
-- stack doesn't apply, so it's intentionally omitted here).
-- NOTE: change to your own passwords for production environments
\set pgpass `echo "$POSTGRES_PASSWORD"`

ALTER USER authenticator WITH PASSWORD :'pgpass';
ALTER USER pgbouncer WITH PASSWORD :'pgpass';
ALTER USER supabase_auth_admin WITH PASSWORD :'pgpass';
ALTER USER supabase_storage_admin WITH PASSWORD :'pgpass';
