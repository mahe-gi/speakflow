-- Database Object Audit Script
-- Purpose: Inspect and verify public tables, RLS status, policies, functions, execution grants, table grants, indexes, triggers, and seed data.
-- Execution via Docker: docker exec -i supabase_db_project psql -U postgres -d postgres < supabase/tests/audit-database.sql
-- Execution via psql: psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/tests/audit-database.sql

\echo '=== 1. PUBLIC APPLICATION TABLES & RLS ENABLED STATE ==='
SELECT tablename, rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

\echo '=== 2. RLS POLICIES ==='
SELECT tablename, policyname, cmd AS command, roles
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

\echo '=== 3. SECURITY-DEFINER FUNCTIONS ==='
SELECT p.proname AS function_name, p.prosecdef AS is_security_definer, pg_get_function_identity_arguments(p.oid) AS arguments
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public' AND p.prosecdef = true
ORDER BY p.proname;

\echo '=== 4. FUNCTION EXECUTION GRANTS (PUBLIC SCHEMA) ==='
SELECT routine_name, grantee, privilege_type
FROM information_schema.routine_privileges
WHERE routine_schema = 'public'
  AND grantee IN ('anon', 'authenticated', 'service_role', 'PUBLIC')
ORDER BY routine_name, grantee;

\echo '=== 5. TABLE GRANTS (ANON, AUTHENTICATED, SERVICE_ROLE) ==='
SELECT table_name, grantee, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee IN ('anon', 'authenticated', 'service_role')
ORDER BY table_name, grantee, privilege_type;

\echo '=== 6. INDEX NAMES ==='
SELECT tablename, indexname
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;

\echo '=== 7. TRIGGER NAMES ==='
SELECT event_object_table AS table_name, trigger_name, action_timing, event_manipulation
FROM information_schema.triggers
WHERE trigger_schema = 'public'
ORDER BY event_object_table, trigger_name;

\echo '=== 8. SEED ROW COUNTS ==='
SELECT 'learning_goals' AS table_name, COUNT(*) AS row_count FROM public.learning_goals
UNION ALL
SELECT 'interests' AS table_name, COUNT(*) AS row_count FROM public.interests
ORDER BY table_name;
