-- Migration: Fix long messages support
-- Date: 2026-05-12
-- Issue: JSONB has size limitations that cause OperationError for long encrypted messages
-- Solution: Change ciphertexts from JSONB to TEXT to store large JSON strings

-- Change ciphertexts column type from JSONB to TEXT
ALTER TABLE messages ALTER COLUMN ciphertexts TYPE TEXT USING ciphertexts::TEXT;

-- Add comment explaining the column
COMMENT ON COLUMN messages.ciphertexts IS 'JSON string containing encrypted message for each recipient. Stored as TEXT to support large encrypted payloads.';
