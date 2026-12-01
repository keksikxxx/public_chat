-- Migration: Add missing columns to chats table
-- Date: 2026-05-12

-- Add is_group column if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_name='chats' AND column_name='is_group') THEN
    ALTER TABLE chats ADD COLUMN is_group BOOLEAN DEFAULT false;
    UPDATE chats SET is_group = (type = 'group');
  END IF;
END $$;

-- Add avatar_url column if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_name='chats' AND column_name='avatar_url') THEN
    ALTER TABLE chats ADD COLUMN avatar_url TEXT;
  END IF;
END $$;

-- Update existing records to set is_group based on type
UPDATE chats SET is_group = (type = 'group') WHERE is_group IS NULL;
