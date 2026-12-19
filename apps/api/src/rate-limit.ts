import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { Redis } from 'ioredis';
import { env } from './env';
import type { AuthVariables } from './require-user';

// 請求頻率限制：一分鐘一個窗（fixed window），同時依「登入的人」跟「真實 IP」各數一份，哪一份超過就擋。
// 線上是 Cloudflare → Nginx → 這裡，真實 IP 看 CF-Connecting-IP（跟 auth.ts 的 Better Auth 限流同一個來源）。
// 計數放 Redis（正式環境的 compose 設定（未公開） 的 tarot-redis），部署重啟也不會歸零；沒設 REDIS_URL（本機、測試）就放記憶體。
// Redis 掛了一律放行、記 log：頻率限制是保護，不能變成整站擋死的理由。AI 的錢另外有每日額度（ai/quota.ts）守著。

const WINDOW_MS = 60_000;

export interface RateLimitStore {
	/** key 在這個窗的次數加一，回傳加完的次數、這個窗還剩幾毫秒。 */
	hit(key: string, windowMs: number): Promise<{ count: number; resetMs: number }>;
}

/** 放記憶體：單一容器夠用，部署重啟就歸零。 */
export class MemoryStore implements RateLimitStore {
	private readonly windows = new Map<string, { count: number; resetAt: number }>();

	async hit(key: string, windowMs: number) {
		const now = Date.now();
		let window = this.windows.get(key);
		if (!window || window.resetAt <= now) {
			window = { count: 0, resetAt: now + windowMs };
			this.windows.set(key, window);
		}
		window.count += 1;
		// 過期的窗不會自己消失：key 多到一個程度就掃一次
		if (this.windows.size > 10_000) {
			for (const [k, w] of this.windows) if (w.resetAt <= now) this.windows.delete(k);
		}
		return { count: window.count, resetMs: window.resetAt - now };
	}
}

/** 放 Redis：INCR 跟設過期放在同一個 MULTI，不會有「加了次數、沒設過期」永遠擋住某個人的 key。 */
export class RedisStore implements RateLimitStore {
	constructor(private readonly redis: Redis) {}

	async hit(key: string, windowMs: number) {
		// PEXPIRE … NX：只有第一下（還沒有過期時間）才設，窗從第一個請求開始算（Redis 7 起支援 NX）
		const results = await this.redis.multi().incr(key).pexpire(key, windowMs, 'NX').pttl(key).exec();
		if (!results) throw new Error('Redis 的 MULTI 被中斷');
		for (const [error] of results) if (error) throw error;
		const count = Number(results[0]![1]);
		const ttl = Number(results[2]![1]);
		return { count, resetMs: ttl > 0 ? ttl : windowMs };
	}
}

/** 連線設成「連不上就馬上失敗」：沒有離線佇列、不重送、指令半秒沒回就算失敗，請求才不會卡著等 Redis。 */
export function connectRedis(url: string) {
	const redis = new Redis(url, {
		enableOfflineQueue: false,
		maxRetriesPerRequest: 0,
		commandTimeout: 500,
		connectTimeout: 2_000
	});
	let lastLoggedAt = 0;
	redis.on('error', (error) => {
		// 斷線時 ioredis 每次重連都會噴一次，一分鐘記一次就好
		if (Date.now() - lastLoggedAt < WINDOW_MS) return;
		lastLoggedAt = Date.now();
		console.error('[rate-limit] Redis 連線有問題，頻率限制先放行', error.message);
	});
	return redis;
}

let defaultStore: RateLimitStore | undefined;

/** 照 REDIS_URL 選的那個 store（整個程式共用一個連線）。寄信的每日額度（mail.ts）也數在這裡。 */
export function rateLimitStore() {
	defaultStore ??= env.REDIS_URL ? new RedisStore(connectRedis(env.REDIS_URL)) : new MemoryStore();
	return defaultStore;
}

export const rateLimitedBody = { code: 'RATE_LIMITED', message: '操作太頻繁了，請稍等一下再試' } as const;

/** 真實 IP。沒有這個 header（本機、測試，或有人繞過 Cloudflare 直連）就全部算同一桶。 */
function clientIp(c: Context) {
	return c.req.header('cf-connecting-ip')?.trim() || 'unknown';
}

let lastFailureLoggedAt = 0;

/**
 * 掛在 requireUser 後面。perMinute：一個人一分鐘最多幾次；同一個 IP 給三倍（同一個網路底下可能有好幾個人）。
 * 用函式取值，測試可以改 env 的設定。store 不給就照 REDIS_URL 選。
 */
export function rateLimit(name: string, perMinute: () => number, store?: RateLimitStore) {
	return createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
		const limit = perMinute();
		const keys = [`rl:${name}:user:${c.get('appUser').id}`, `rl:${name}:ip:${clientIp(c)}`];
		let results;
		try {
			const s = store ?? rateLimitStore();
			results = await Promise.all(keys.map((key) => s.hit(key, WINDOW_MS)));
		} catch (error) {
			if (Date.now() - lastFailureLoggedAt >= WINDOW_MS) {
				lastFailureLoggedAt = Date.now();
				console.error('[rate-limit] 計數失敗，先放行', error);
			}
			return next();
		}
		const [user, ip] = results as [Awaited<ReturnType<RateLimitStore['hit']>>, Awaited<ReturnType<RateLimitStore['hit']>>];
		const over = [user.count > limit && user, ip.count > limit * 3 && ip].filter((hit) => hit !== false);
		if (over.length > 0) {
			const waitMs = Math.max(...over.map((hit) => hit.resetMs));
			c.header('Retry-After', String(Math.ceil(waitMs / 1000)));
			return c.json(rateLimitedBody, 429);
		}
		await next();
	});
}
