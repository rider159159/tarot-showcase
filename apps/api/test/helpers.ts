import { expect, vi } from 'vitest';
import { app } from '../src/app';
import { prisma } from '../src/db';

/** 前端的網址（跟 vitest.config.ts 的 BETTER_AUTH_URL 一致）。 */
export const FRONTEND_ORIGIN = 'http://localhost:3000';

export const TEST_PASSWORD = 'correct-horse-battery';

/** 清空所有表（migration 紀錄除外）。每條測試前跑，讓測試之間互不影響。 */
export async function resetDatabase() {
	const tables = await prisma.$queryRaw<{ tablename: string }[]>`
		SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
	const list = tables.map(({ tablename }) => `"${tablename}"`).join(', ');
	await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} CASCADE`);
}

/** 照瀏覽器的樣子打 API：帶同站的 Origin（Better Auth 的 CSRF 防護看它），有 cookie 就帶上。 */
export function request(
	path: string,
	options: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown; cookie?: string } = {}
) {
	const headers = new Headers({ origin: FRONTEND_ORIGIN });
	if (options.cookie) headers.set('cookie', options.cookie);
	if (options.body !== undefined) headers.set('content-type', 'application/json');

	return app.request(path, {
		method: options.method ?? 'GET',
		headers,
		body: options.body === undefined ? undefined : JSON.stringify(options.body)
	});
}

/** 把回應的 Set-Cookie 變成下一個請求的 Cookie header —— 瀏覽器會自動做的事。 */
export function cookieFrom(res: Response) {
	return res.headers
		.getSetCookie()
		.map((cookie) => cookie.split(';', 1)[0])
		.join('; ');
}

export function signUp(email: string, name = '小明') {
	return request('/api/auth/sign-up/email', { method: 'POST', body: { name, email, password: TEST_PASSWORD } });
}

/** 註冊一個帳號（email 要在 vitest.config.ts 的名單裡），回傳登入狀態的 Cookie header。 */
export async function signedInAs(email: string) {
	const res = await signUp(email);
	if (res.status !== 200) throw new Error(`註冊 ${email} 失敗：${res.status} ${await res.text()}`);
	return cookieFrom(res);
}

/**
 * 走一次完整的 Google 登入：前端按下按鈕 → Google 導回 callback → 拿到 session。
 * 只有「拿 code 跟 Google 換 token」那一步是假的（攔下 fetch，回一張沒簽章的 id_token），其餘都是真的流程。
 */
export async function signInWithGoogle(profile: { email: string; name: string }) {
	const start = await request('/api/auth/sign-in/social', {
		method: 'POST',
		body: { provider: 'google', callbackURL: '/', errorCallbackURL: '/login' }
	});
	const authorizeUrl = new URL(((await start.json()) as { url: string }).url);
	// 票 15 記的雷：baseURL 沒設好的話這裡會是別的網址，Google 那邊就噴 redirect_uri_mismatch。
	expect(authorizeUrl.searchParams.get('redirect_uri')).toBe(`${FRONTEND_ORIGIN}/api/auth/callback/google`);

	const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
		const url = input instanceof Request ? input.url : String(input);
		if (url !== 'https://oauth2.googleapis.com/token') throw new Error(`測試不該連外：${url}`);
		return Response.json({ access_token: 'fake', token_type: 'Bearer', expires_in: 3600, id_token: fakeIdToken(profile) });
	});
	try {
		const state = authorizeUrl.searchParams.get('state');
		return await request(`/api/auth/callback/google?code=fake-code&state=${state}`, { cookie: cookieFrom(start) });
	} finally {
		fetchSpy.mockRestore();
	}
}

function fakeIdToken({ email, name }: { email: string; name: string }) {
	const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
	const now = Math.floor(Date.now() / 1000);
	const claims = { iss: 'https://accounts.google.com', sub: `google-${email}`, email, email_verified: true, name, iat: now, exp: now + 3600 };
	return `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode(claims)}.fake-signature`;
}

/** 用 Google 登入（第一次＝註冊），回傳登入狀態的 Cookie header。 */
export async function signedInWithGoogle(email: string, name = '站長') {
	const res = await signInWithGoogle({ email, name });
	if (res.status !== 302 || res.headers.get('location') !== '/') {
		throw new Error(`Google 登入 ${email} 失敗：${res.status} ${res.headers.get('location')}`);
	}
	return cookieFrom(res);
}
