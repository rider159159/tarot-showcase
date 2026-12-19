-- AlterTable
ALTER TABLE "reading" ADD COLUMN     "afterword" TEXT,
ADD COLUMN     "afterword_updated_at" TIMESTAMPTZ(6);
