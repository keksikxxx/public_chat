-- Migration: Add avatar_url to chats table
-- Date: 2026-05-12

ALTER TABLE chats ADD COLUMN IF NOT EXISTS avatar_url TEXT;
