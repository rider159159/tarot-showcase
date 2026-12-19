-- AlterTable
ALTER TABLE "reading" ADD COLUMN     "interpretation" TEXT,
ADD COLUMN     "interpreted_at" TIMESTAMPTZ(6),
ADD COLUMN     "reader_id" TEXT;

-- CreateTable
CREATE TABLE "reading_message" (
    "id" UUID NOT NULL,
    "reading_id" UUID NOT NULL,
    "app_user_id" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reading_message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reading_message_reading_id_created_at_idx" ON "reading_message"("reading_id", "created_at");

-- CreateIndex
CREATE INDEX "reading_message_app_user_id_created_at_idx" ON "reading_message"("app_user_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "reading_message" ADD CONSTRAINT "reading_message_reading_id_fkey" FOREIGN KEY ("reading_id") REFERENCES "reading"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reading_message" ADD CONSTRAINT "reading_message_app_user_id_fkey" FOREIGN KEY ("app_user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
