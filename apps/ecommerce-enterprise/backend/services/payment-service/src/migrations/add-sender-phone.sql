-- Add senderPhone column to payments table for Transfermovil flow
ALTER TABLE payments ADD COLUMN IF NOT EXISTS sender_phone VARCHAR(20);
