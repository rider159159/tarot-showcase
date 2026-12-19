import { Hono } from 'hono';
import { Redis } from 'ioredis';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { request, resetDatabase, signedInAs } from '../test/helpers';
import type { AiRequest, AiStreamHandlers } from './ai/claude';
import type { AppUser } from './generated/prisma/client';
import { MemoryStore, rateLimit, RedisStore, type RateLimitStore } from './rate-limit';
import type { AuthVariables } from './require-user';

// 這個檔案自己把限制調小（vitest.config.ts 給別的測試放得很寬）。env 在 import 時才讀，所以要在 import 之前改
vi.hoisted(() => {
	process.env.RATE_LIMIT_READINGS_PER_MIN = '3';
	process.env.RATE_LIMIT_AI_PER_MIN = '2';
});

vi.mock('./ai/claude', async (importOriginal) => ({
	...(await importOriginal<typeof import('./ai/claude')>()),
	aiConfigured: true,
	streamReply: async (_request: AiRequest, handlers: AiStreamHandlers) => {
		await handlers.onText('好。');
		return '好。';
	}
}));

/** 只掛一個 rateLimit 的小 app：用 header 決定是誰登入，不碰資料庫。 */
function tinyApp(store: RateLimitStore, perMinute = 2) {
	return new Hono<{ Variables: AuthVariables }>()
		.use(async (c, next) => {
			c.set('appUser', { id: c.req.header('x-user') ?? 'u1' } as AppUser);
			await next();
		})
		.post('/', rateLimit('tiny', () => perMinute, store), (c) => c.text('ok'));
}

const hit = (app: ReturnType<typeof tinyApp>, user: string, ip: string) =>
	app.request('/', { method: 'POST', headers: { 'x-user': user, 'cf-connecting-ip': ip } });

describe('頻率限制', () => {
	it('同一個人一分鐘超過上限就 429，回 Retry-After；換個人不受影響', async () => {
		const app = tinyApp(new MemoryStore());
		expect((await hit(app, 'a', 'ip-a')).status).toBe(200);
		expect((await hit(app, 'a', 'ip-b')).status).toBe(200);
		const blocked = await hit(app, 'a', 'ip-c');
		expect(blocked.status).toBe(429);
		expect(await blocked.json()).toMatchObject({ code: 'RATE_LIMITED' });
		expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
		expect((await hit(app, 'b', 'ip-d')).status).toBe(200);
	});

	it('同一個 IP 換很多帳號也擋：IP 的上限是一個人的三倍', async () => {
		const app = tinyApp(new MemoryStore());
		const statuses = [];
		for (let i = 0; i < 7; i++) statuses.push((await hit(app, `user-${i}`, 'ip-shared')).status);
		expect(statuses).toEqual([200, 200, 200, 200, 200, 200, 429]);
	});

	it('一分鐘的窗過了就重新算', async () => {
		vi.useFakeTimers();
		try {
			const app = tinyApp(new MemoryStore(), 1);
			expect((await hit(app, 'a', 'ip-a')).status).toBe(200);
			expect((await hit(app, 'a', 'ip-a')).status).toBe(429);
			vi.advanceTimersByTime(60_001);
			expect((await hit(app, 'a', 'ip-a')).status).toBe(200);
		} finally {
			vi.useRealTimers();
		}
	});

	it('計數壞掉（Redis 掛了）就放行，不擋人', async () => {
		const broken: RateLimitStore = { hit: () => Promise.reject(new Error('連不上')) };
		const error = vi.spyOn(console, 'error').mockImplementation(() => {});
		const app = tinyApp(broken, 1);
		expect((await hit(app, 'a', 'ip-a')).status).toBe(200);
		expect((await hit(app, 'a', 'ip-a')).status).toBe(200);
		error.mockRestore();
	});
});

describe('頻率限制有掛在抽牌跟 AI 上', () => {
	beforeEach(resetDatabase);

	const draw = (cookie: string) =>
		request('/api/readings', { method: 'POST', cookie, body: { spreadType: 'single', question: '今天？' } });

	it('抽牌：一分鐘第 4 次就 429', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const statuses = [];
		for (let i = 0; i < 4; i++) statuses.push((await draw(cookie)).status);
		expect(statuses).toEqual([201, 201, 201, 429]);
	});

	it('AI：單筆跟問題串共用一個桶，回放存檔的也算，第 3 次就 429', async () => {
		const cookie = await signedInAs('friend@example.com');
		const { id } = (await (await draw(cookie)).json()) as { id: string };
		const interpret = () => request(`/api/readings/${id}/interpret`, { method: 'POST', cookie });
		const first = await interpret();
		expect(first.status).toBe(200);
		await first.text();
		const replay = await interpret();
		expect(replay.status).toBe(200);
		await replay.text();
		const blocked = await request(`/api/threads/00000000-0000-7000-8000-000000000000/analyze`, { method: 'POST', cookie, body: {} });
		expect(blocked.status).toBe(429);
		expect(await blocked.json()).toMatchObject({ code: 'RATE_LIMITED' });
	});
});

// 只有 CI（ci.yml 起了 redis 服務、給了 REDIS_TEST_URL）才跑；本機沒有 Redis 就跳過
const redisUrl = process.env.REDIS_TEST_URL;

describe.skipIf(!redisUrl)('RedisStore（真的 Redis）', () => {
	const redis = redisUrl ? new Redis(redisUrl) : undefined;
	afterAll(() => redis?.quit());

	it('INCR 跟過期一起設：次數累加、窗有 TTL，過期後重新算', async () => {
		const store = new RedisStore(redis!);
		const key = `rl:test:${crypto.randomUUID()}`;
		expect(await store.hit(key, 1_000)).toMatchObject({ count: 1 });
		const second = await store.hit(key, 1_000);
		expect(second.count).toBe(2);
		expect(second.resetMs).toBeGreaterThan(0);
		expect(second.resetMs).toBeLessThanOrEqual(1_000);
		// 第二下不會把窗往後推（PEXPIRE NX）
		expect(await redis!.pttl(key)).toBeLessThanOrEqual(1_000);
		await new Promise((resolve) => setTimeout(resolve, 1_100));
		expect(await store.hit(key, 1_000)).toMatchObject({ count: 1 });
	});

	it('掛在 middleware 上照樣擋', async () => {
		const app = tinyApp(new RedisStore(redis!), 1);
		const user = crypto.randomUUID();
		expect((await hit(app, user, user)).status).toBe(200);
		expect((await hit(app, user, user)).status).toBe(429);
	});
});
