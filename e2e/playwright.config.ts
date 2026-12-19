import { defineConfig, devices } from '@playwright/test';
import { API_PORT, apiEnv, WEB_PORT, WEB_URL } from './support/env';

const CI = !!process.env.CI;

export default defineConfig({
	testDir: './tests',
	// 每條測試自己註冊一個新帳號，彼此不共用資料，所以可以全部平行跑
	fullyParallel: true,
	forbidOnly: CI,
	retries: CI ? 1 : 0,
	workers: CI ? 2 : undefined,
	reporter: [['list'], ['html', { open: 'never' }]],
	use: {
		baseURL: WEB_URL,
		locale: 'zh-TW',
		timezoneId: 'Asia/Taipei',
		trace: CI ? 'on-first-retry' : 'retain-on-failure',
		screenshot: 'only-on-failure'
	},
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	// 依序起：後端（先清空 e2e 資料庫）→ 前端（next build ＋ standalone server）。
	// 不沿用已經開著的 server：資料庫是在後端的啟動指令裡清的，沿用的話資料就不是乾淨的。
	webServer: [
		{
			command: 'node_modules/.bin/tsx scripts/prepare-db.ts && cd ../apps/api && exec node_modules/.bin/tsx src/index.ts',
			url: `http://127.0.0.1:${API_PORT}/api/health`,
			env: apiEnv,
			reuseExistingServer: false,
			stdout: 'pipe',
			timeout: 60_000
		},
		{
			command: 'node_modules/.bin/tsx scripts/start-web.ts',
			// 經過 Next 的 rewrites 打到後端：這一下通了，前後端就接上了
			url: `http://127.0.0.1:${WEB_PORT}/api/health`,
			reuseExistingServer: false,
			stdout: 'pipe',
			// 含一次 next build，CI 上要一兩分鐘
			timeout: 240_000
		}
	]
});
