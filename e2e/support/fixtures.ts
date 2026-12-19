// 測試一律從這裡 import { test, expect }，就拿得到下面幾個 fixture：
//
//   registerUser({ name?, email?, password? })  透過 API 註冊，登入狀態直接放進這個 page 的 browser context
//   api.createReading(...) / api.createReadings(n, ...) / api.createThread(...) / api.getThread(id) / api.me()
//                                               直接打 API 造資料，用的是同一個登入狀態
//   drawPage                                    抽牌頁的 page object（support/draw-page.ts）
//
// 例：
//   test('很長的名字', async ({ page, registerUser, api }) => {
//     await registerUser({ name: '很長'.repeat(25) });
//     await api.createReadings(30, { question: (i) => `第 ${i + 1} 個問題` });
//     await page.goto('/history');
//   });
import { test as base, type APIRequestContext } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import * as api from './api';
import { DEFAULT_PASSWORD, type TestUser } from './api';
import { DrawPage } from './draw-page';

/** 每次都不一樣的 email：測試平行跑、資料庫只在整批開跑前清一次 */
export function uniqueEmail(prefix = 'e2e') {
	return `${prefix}-${randomUUID().slice(0, 8)}@example.com`;
}

type BoundApi = {
	[K in 'me' | 'createReading' | 'createReadings' | 'createThread' | 'getThread' | 'listReadings']: (typeof api)[K] extends (
		request: APIRequestContext,
		...args: infer A
	) => infer R
		? (...args: A) => R
		: never;
};

export const test = base.extend<{
	registerUser: (options?: Partial<TestUser>) => Promise<TestUser>;
	api: BoundApi;
	drawPage: DrawPage;
}>({
	registerUser: async ({ page }, use) => {
		await use(async (options = {}) => {
			const user: TestUser = {
				name: options.name ?? '測試者',
				email: options.email ?? uniqueEmail(),
				password: options.password ?? DEFAULT_PASSWORD
			};
			await api.signUp(page.request, user);
			return user;
		});
	},
	api: async ({ page }, use) => {
		const request = page.request;
		await use({
			me: () => api.me(request),
			createReading: (...args) => api.createReading(request, ...args),
			createReadings: (...args) => api.createReadings(request, ...args),
			createThread: (...args) => api.createThread(request, ...args),
			getThread: (...args) => api.getThread(request, ...args),
			listReadings: (...args) => api.listReadings(request, ...args)
		});
	},
	drawPage: async ({ page }, use) => {
		await use(new DrawPage(page));
	}
});

export { expect } from '@playwright/test';
export { historyItems } from './draw-page';
export { ui } from './ui-text';
export type { Reading, TestUser } from './api';
