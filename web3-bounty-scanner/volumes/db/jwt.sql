-- Stores the JWT secret/expiry as DB-level GUCs, matching upstream supabase/supabase
-- docker/volumes/db/jwt.sql. Not strictly required by PostgREST v10+ (which reads
-- PGRST_JWT_SECRET directly), kept for parity with helper functions that expect it.
\set jwt_secret `echo "$JWT_SECRET"`
\set jwt_exp `echo "$JWT_EXP"`

ALTER DATABASE postgres SET "app.settings.jwt_secret" TO :'jwt_secret';
ALTER DATABASE postgres SET "app.settings.jwt_exp" TO :'jwt_exp';
