-- Run once as postgres if migrate fails with permission denied on schema public:
--   sudo -u postgres psql -d clash3dhub -f server/migrations/000_grants.sql

GRANT USAGE, CREATE ON SCHEMA public TO clash3d;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO clash3d;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO clash3d;
