# Chat Service Migrations

## How to run migrations

Connect to your PostgreSQL database and run each migration file in order:

```bash
psql -U postgres -d chat_db -f migrations/001_add_missing_columns.sql
psql -U postgres -d chat_db -f migrations/002_fix_long_messages.sql
psql -U postgres -d chat_db -f migrations/003_add_member_roles.sql
```

Or using Docker:

```bash
docker exec -i chat-db psql -U postgres -d chat_db < migrations/001_add_missing_columns.sql
docker exec -i chat-db psql -U postgres -d chat_db < migrations/002_fix_long_messages.sql
docker exec -i chat-db psql -U postgres -d chat_db < migrations/003_add_member_roles.sql
```

## Migration List

1. **001_add_missing_columns.sql** - Adds `is_group` and `avatar_url` columns to chats table
2. **002_fix_long_messages.sql** - Changes `ciphertexts` from JSONB to TEXT to support long encrypted messages
3. **003_add_member_roles.sql** - Adds `role` column to chat_members for permission management

## Notes

- All migrations are idempotent (safe to run multiple times)
- Migrations use `DO $$ ... END $$` blocks to check for existing columns before adding them
