-- CreateTable
CREATE TABLE "ai_usage_hold" (
    "id" UUID NOT NULL,
    "app_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_usage_hold_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_usage_hold_app_user_id_created_at_idx" ON "ai_usage_hold"("app_user_id", "created_at");

-- AddForeignKey
ALTER TABLE "ai_usage_hold" ADD CONSTRAINT "ai_usage_hold_app_user_id_fkey" FOREIGN KEY ("app_user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

