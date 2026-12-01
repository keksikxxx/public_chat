-- Run all migrations in order
-- Date: 2026-05-12

\echo 'Running migration 001: Add missing columns...'
\i 001_add_missing_columns.sql

\echo 'Running migration 002: Fix long messages support...'
\i 002_fix_long_messages.sql

\echo 'Running migration 003: Add member roles...'
\i 003_add_member_roles.sql

\echo 'All migrations completed successfully!'
