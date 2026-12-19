-- AlterTable
ALTER TABLE "reading" ADD COLUMN     "note" TEXT,
ADD COLUMN     "note_updated_at" TIMESTAMPTZ(6);
