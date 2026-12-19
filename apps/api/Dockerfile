# 後端（Hono ＋ Better Auth ＋ Prisma）。build context 是 repo 根目錄：monorepo，要帶著 packages/tarot-content。
# 同一個映像也給 tarot-migrate（prisma migrate deploy）與舊站紀錄的匯入工具用，
# 所以直接用 tsx 跑 TypeScript（跟本機開發同一條路，不另外編譯），prisma CLI 也留著。
FROM node:22-slim

# Prisma 的 migration 引擎要 OpenSSL，slim 映像沒附
RUN apt-get update -y \
	&& apt-get install -y --no-install-recommends openssl \
	&& rm -rf /var/lib/apt/lists/*

ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /app

# 依賴只看 lockfile 跟各 workspace 的 package.json（每個都要在，lockfile 才對得上）。
# 這幾個檔案沒變，安裝那層就直接用快取 —— 只改程式碼的部署不用重裝依賴
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/tarot-content/package.json packages/tarot-content/
RUN pnpm install --frozen-lockfile --filter @tarot/api...

COPY packages/tarot-content packages/tarot-content
COPY apps/api apps/api
RUN pnpm --filter @tarot/api exec prisma generate

WORKDIR /app/apps/api
ENV NODE_ENV=production
USER node
EXPOSE 8787
CMD ["node_modules/.bin/tsx", "src/index.ts"]
