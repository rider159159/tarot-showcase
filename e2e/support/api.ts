// 直接打 API 造資料（不經過畫面），用來快速做出「很多紀錄」「很長的問題」「很長的名字」這種狀態。
// 傳進來的 request 用 page.request（或 context.request）：跟瀏覽器共用 cookie，
// registerUser 拿到的登入狀態，瀏覽器打開頁面時就直接是登入的。
import { expect, type APIRequestContext, type APIResponse } from '@playwright/test';
import type { DrawnCard, SpreadKey } from '@tarot/content';
import { WEB_URL } from './env';

export const DEFAULT_PASSWORD = 'correct-horse-battery';

export interface TestUser {
	name: string;
	email: string;
	password: string;
}

/** 一筆紀錄（POST／GET /api/readings 回的形狀，見 README 的 API 段）。 */
export interface Reading {
	id: string;
	spreadType: SpreadKey;
	question: string | null;
	createdAt: string;
	cards: DrawnCard[];
	interpretation: string | null;
	threadId: string | null;
	/** 這次有沒有用逆位（false＝每張都是正位） */
	useReversals?: boolean;
	/** 後記（事後補寫的「後來怎麼樣」）；null＝沒寫 */
	afterword?: string | null;
	afterwordUpdatedAt?: string | null;
}

export interface ThreadDetail {
	id: string;
	title: string;
	readings: Reading[];
}

/** 照瀏覽器的樣子打：走前端的網域（經過 Next 的 rewrites），帶同站的 Origin（Better Auth 的 CSRF 防護看它）。 */
const headers = { origin: WEB_URL };

async function ok<T>(res: APIResponse, what: string): Promise<T> {
	if (!res.ok()) throw new Error(`${what} 失敗：${res.status()} ${await res.text()}`);
	return (res.status() === 204 ? undefined : await res.json()) as T;
}

/** 透過 API 註冊（註冊完就是登入狀態，cookie 記在 request 所屬的 browser context 裡）。 */
export async function signUp(request: APIRequestContext, user: TestUser) {
	const res = await request.post('/api/auth/sign-up/email', { headers, data: user });
	await ok(res, `註冊 ${user.email}`);
}

export async function signIn(request: APIRequestContext, user: Pick<TestUser, 'email' | 'password'>) {
	const res = await request.post('/api/auth/sign-in/email', { headers, data: { email: user.email, password: user.password } });
	await ok(res, `登入 ${user.email}`);
}

export async function me(request: APIRequestContext) {
	return ok<{ id: string; displayName: string; email: string; ai: boolean }>(await request.get('/api/me', { headers }), '查 /api/me');
}

export interface CreateReadingOptions {
	spreadType?: SpreadKey;
	question?: string;
	/** 加進這個問題串 */
	threadId?: string;
	/** 接續這一筆（它在串裡就加進同一串，不在就兩筆一起開新串）。跟 threadId 只能給一個 */
	continueFrom?: string;
	/** 自訂位置名稱（只有六芒星），一個位置一格 */
	labels?: (string | null)[];
	/** 用不用逆位；不給＝後端預設 true */
	useReversals?: boolean;
}

/** 抽一次牌並存成紀錄（後端抽，牌是隨機的）。 */
export async function createReading(request: APIRequestContext, options: CreateReadingOptions = {}) {
	const { spreadType = 'single', ...rest } = options;
	const res = await request.post('/api/readings', { headers, data: { spreadType, ...rest } });
	expect(res.status(), `建紀錄失敗：${await res.text()}`).toBe(201);
	return (await res.json()) as Reading;
}

/**
 * 一次建很多筆（依序建，新的在後；列表是新的在前）。
 * question 可以給函式，依第幾筆產生不同的問題，例如 (i) => `問題 ${i + 1}`。
 */
export async function createReadings(
	request: APIRequestContext,
	count: number,
	options: Omit<CreateReadingOptions, 'question'> & { question?: string | ((index: number) => string) } = {}
) {
	const readings: Reading[] = [];
	for (let i = 0; i < count; i++) {
		const question = typeof options.question === 'function' ? options.question(i) : options.question;
		readings.push(await createReading(request, { ...options, question }));
	}
	return readings;
}

/** 開新的問題串。沒給名字就用最舊那筆紀錄的問題；readingIds 是一開始就放進去的紀錄。 */
export async function createThread(request: APIRequestContext, options: { title?: string; readingIds?: string[] } = {}) {
	return ok<{ id: string; title: string }>(await request.post('/api/threads', { headers, data: options }), '開問題串');
}

export async function getThread(request: APIRequestContext, id: string) {
	return ok<ThreadDetail>(await request.get(`/api/threads/${id}`, { headers }), '查問題串');
}

/** 寫後記（空字串、null＝刪掉），回整筆紀錄。fixtures 的 api 沒有綁這支：直接傳 page.request */
export async function setAfterword(request: APIRequestContext, id: string, afterword: string | null) {
	return ok<Reading>(await request.put(`/api/readings/${id}/afterword`, { headers, data: { afterword } }), '寫後記');
}

export async function listReadings(request: APIRequestContext, query: { q?: string; page?: number; pageSize?: number } = {}) {
	const params = Object.fromEntries(Object.entries(query).map(([key, value]) => [key, String(value)]));
	return ok<{ items: Reading[]; totalCount: number }>(await request.get('/api/readings', { headers, params }), '查紀錄');
}
