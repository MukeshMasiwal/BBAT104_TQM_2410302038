-- Add unique non-guessable QR token column to Reservation
ALTER TABLE "Reservation" ADD COLUMN IF NOT EXISTS "qrToken" TEXT;

-- Backfill any pre-existing reservations with unique random tokens
UPDATE "Reservation"
SET "qrToken" = md5(random()::text || clock_timestamp()::text || "id")
WHERE "qrToken" IS NULL;

-- Create unique index for fast, secure token lookup
CREATE UNIQUE INDEX IF NOT EXISTS "Reservation_qrToken_key" ON "Reservation"("qrToken");
