import { defineConfig } from 'vitest/config';

// 整合測試用的資料庫。本機預設是 docker-compose.yml 那台 Postgres 裡的 tarot_test（跟開發用的 tarot 分開），
// test/global-setup.ts 會自己建庫、套 migration；CI 用 TEST_DATABASE_URL 指到它自己起的 postgres:17。
const testDatabaseUrl = process.env.TEST_DATABASE_URL ?? 'postgresql://tarot:tarot@localhost:5433/tarot_test';

export default defineConfig({
	test: {
		globalSetup: ['./test/global-setup.ts'],
		// 整合測試共用一個資料庫、每條測試前清空，檔案之間不能平行跑。
		fileParallelism: false,
		// 測試不讀 .env：值寫死在這裡，跟開發機的設定脫鉤。
		env: {
			DATABASE_URL: testDatabaseUrl,
			BETTER_AUTH_SECRET: 'test-only-secret-at-least-32-characters-long',
			BETTER_AUTH_URL: 'http://localhost:3000',
			// 跟 Google 換 token 那一步在測試裡是假的，這兩個只要有值、讓 Google 登入啟用就好。
			GOOGLE_CLIENT_ID: 'test-client-id.apps.googleusercontent.com',
			GOOGLE_CLIENT_SECRET: 'test-client-secret',
			// AI 的呼叫在測試裡換成假的（src/ai/ai.test.ts 的 vi.mock），這裡只決定誰是管理員、一般人一天幾次
			ADMIN_EMAILS: 'Admin@example.com',
			AI_DAILY_LIMIT: '5',
			// 頻率限制放寬，別的測試連續建很多筆才不會被擋；限制本身在 src/rate-limit.test.ts 用小的值測
			RATE_LIMIT_READINGS_PER_MIN: '1000',
			RATE_LIMIT_AI_PER_MIN: '1000'
		}
	}
});
