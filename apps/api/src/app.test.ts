import { describe, expect, it } from 'vitest';
import { aiConfigured } from './ai/claude';
import { app } from './app';
import { env } from './env';

describe('GET /api/health', () => {
	it('回 200 與 {"status":"ok"}（容器健康檢查的契約）', async () => {
		const res = await app.request('/api/health');
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ status: 'ok' });
	});
});

describe('GET /api/auth-providers', () => {
	it('不用登入；有設定 Google（vitest.config.ts）就回 google: true', async () => {
		const res = await app.request('/api/auth-providers');
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ google: true });
	});
});

describe('GET /api/features', () => {
	it('不用登入；回登入之後有沒有 AI 可以用、一般帳號一天幾次', async () => {
		const res = await app.request('/api/features');
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ai: aiConfigured && env.AI_DAILY_LIMIT > 0, aiDailyLimit: env.AI_DAILY_LIMIT });
	});
});
