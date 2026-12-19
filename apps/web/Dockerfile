# 前端（Next.js 16，standalone 輸出）。build context 是 repo 根目錄。
FROM node:22-slim AS builder
# 下面會對後端跑 prisma generate，Prisma 要 OpenSSL（slim 映像沒附）
RUN apt-get update -y \
	&& apt-get install -y --no-install-recommends openssl \
	&& rm -rf /var/lib/apt/lists/*
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /app

# 依賴只看 lockfile 跟各 package.json，沒變就用快取（同後端的 Dockerfile）
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/tarot-content/package.json packages/tarot-content/
RUN pnpm install --frozen-lockfile --filter @tarot/web... --filter @tarot/api...

# 前端的型別檢查會連後端的原始碼一起看（import type { AppType } from '@tarot/api'），
# 所以後端的程式碼也要在，Prisma client 也要先產生
COPY packages/tarot-content packages/tarot-content
COPY apps/api apps/api
COPY apps/web apps/web
RUN pnpm --filter @tarot/api exec prisma generate

# 瀏覽器打到 Next 的 /api 要轉去哪（next.config.ts 的 rewrites，build 時寫死）。
# 線上 /api 由 Nginx 直接送後端、根本不會進 Next；這條是給沒有 Nginx 的時候（例如本機試跑整套）用的
ARG API_ORIGIN=http://tarot-backend:8787
ENV API_ORIGIN=$API_ORIGIN
RUN pnpm --filter @tarot/web build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
# standalone 不含靜態檔，要自己搬到 server.js 旁邊（Next 的文件這樣規定）
COPY --from=builder /app/apps/web/.next/standalone ./
COPY --from=builder /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder /app/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
