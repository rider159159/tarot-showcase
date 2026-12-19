import path from 'node:path';

// e2e 的設定都在這裡：playwright.config.ts、啟動腳本、測試讀的是同一份。
// 不讀 repo 根目錄的 .env —— 值寫死在這裡，跟開發機的設定脫鉤（同 apps/api/vitest.config.ts）。

export const repoRoot = path.join(import.meta.dirname, '..', '..');
export const apiDir = path.join(repoRoot, 'apps', 'api');
export const webDir = path.join(repoRoot, 'apps', 'web');

// 自己的 port，不撞開發用的 3000／8787：跑 e2e 的時候 dev server 可能同時開著
export const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3210);
export const API_PORT = Number(process.env.E2E_API_PORT ?? 8790);

/** 瀏覽器看到的網址。主機名一定要是 localhost：Better Auth 比對 Origin，要跟 BETTER_AUTH_URL 一字不差。 */
export const WEB_URL = `http://localhost:${WEB_PORT}`;

/**
 * Next 把 /api 轉去哪（next.config.ts 的 rewrites，next build 時寫死進產物）。
 * 用 127.0.0.1 不用 localhost：後端只聽 IPv4（0.0.0.0），localhost 可能先解析成 ::1。
 */
export const API_ORIGIN = `http://127.0.0.1:${API_PORT}`;

/** e2e 專用的資料庫。每次跑之前清空，名字不是 _e2e 結尾會拒跑（scripts/prepare-db.ts）。CI 用 E2E_DATABASE_URL 指到它自己起的 postgres。 */
export const DATABASE_URL = process.env.E2E_DATABASE_URL ?? 'postgresql://tarot:tarot@localhost:5433/tarot_e2e';

/**
 * 後端的環境變數，全部明寫，不吃開發機 shell 裡的值：
 * - ANTHROPIC_API_KEY 留空：AI 整個關掉，e2e 絕對不會打到真的 Claude
 * - GOOGLE_* 留空：Google 登入不啟用（沒辦法自動化）
 * - NODE_ENV=development：Better Auth 只在 production 開登入限流（3 次／10 秒），e2e 連續註冊登入才不會被擋
 * - REDIS_URL 留空：頻率限制放記憶體；抽牌次數放寬，大量造資料才不會撞到 429
 */
export const apiEnv: Record<string, string> = {
	PORT: String(API_PORT),
	NODE_ENV: 'development',
	DATABASE_URL,
	BETTER_AUTH_SECRET: 'e2e-only-secret-at-least-32-characters-long',
	BETTER_AUTH_URL: WEB_URL,
	GOOGLE_CLIENT_ID: '',
	GOOGLE_CLIENT_SECRET: '',
	ANTHROPIC_API_KEY: '',
	ADMIN_EMAILS: '',
	REDIS_URL: '',
	RATE_LIMIT_READINGS_PER_MIN: '10000',
	RATE_LIMIT_AI_PER_MIN: '10000'
};
