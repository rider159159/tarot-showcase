-- AlterTable
ALTER TABLE "reading" ADD COLUMN     "thread_id" UUID;

-- CreateTable
CREATE TABLE "reading_thread" (
    "id" UUID NOT NULL,
    "app_user_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "reading_thread_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "thread_analysis" (
    "id" UUID NOT NULL,
    "thread_id" UUID NOT NULL,
    "app_user_id" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "reading_ids" UUID[],
    "reader_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "thread_analysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "thread_message" (
    "id" UUID NOT NULL,
    "analysis_id" UUID NOT NULL,
    "app_user_id" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "thread_message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reading_thread_user_active_idx" ON "reading_thread"("app_user_id", "updated_at" DESC) WHERE ("deleted_at" IS NULL);

-- CreateIndex
CREATE INDEX "thread_analysis_thread_id_created_at_idx" ON "thread_analysis"("thread_id", "created_at");

-- CreateIndex
CREATE INDEX "thread_analysis_app_user_id_created_at_idx" ON "thread_analysis"("app_user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "thread_message_analysis_id_created_at_idx" ON "thread_message"("analysis_id", "created_at");

-- CreateIndex
CREATE INDEX "thread_message_app_user_id_created_at_idx" ON "thread_message"("app_user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "reading_thread_id_created_at_idx" ON "reading"("thread_id", "created_at");

-- AddForeignKey
ALTER TABLE "reading" ADD CONSTRAINT "reading_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "reading_thread"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reading_thread" ADD CONSTRAINT "reading_thread_app_user_id_fkey" FOREIGN KEY ("app_user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thread_analysis" ADD CONSTRAINT "thread_analysis_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "reading_thread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thread_analysis" ADD CONSTRAINT "thread_analysis_app_user_id_fkey" FOREIGN KEY ("app_user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thread_message" ADD CONSTRAINT "thread_message_analysis_id_fkey" FOREIGN KEY ("analysis_id") REFERENCES "thread_analysis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "thread_message" ADD CONSTRAINT "thread_message_app_user_id_fkey" FOREIGN KEY ("app_user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
