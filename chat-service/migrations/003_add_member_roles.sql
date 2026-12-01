-- Migration: Add roles to chat members
-- Date: 2026-05-12
-- Purpose: Distinguish between creator (can kick) and regular members (can only invite)

-- Add role column to chat_members
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_name='chat_members' AND column_name='role') THEN
    ALTER TABLE chat_members ADD COLUMN role VARCHAR(20) DEFAULT 'member' CHECK (role IN ('creator', 'member'));
  END IF;
END $$;

-- Set creator role for existing chat creators
UPDATE chat_members cm
SET role = 'creator'
FROM chats c
WHERE cm.chat_id = c.id
  AND cm.user_id = c.created_by
  AND c.is_group = true;

-- Ensure all other members have 'member' role
UPDATE chat_members SET role = 'member' WHERE role IS NULL;
