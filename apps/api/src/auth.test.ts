import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cookieFrom, request, resetDatabase, signedInAs, signInWithGoogle, signUp, TEST_PASSWORD } from '../test/helpers';
import { prisma } from './db';

// 票 06 的登入設計：任何 email 都能註冊、app_user 由 hook 建 ＋ lazy 補建、30 天滾動 session。
// 跑在真的 Postgres 上（見 vitest.config.ts），每一步都走 HTTP，跟瀏覽器打進來的一樣。

const DAY_MS = 24 * 60 * 60 * 1000;

beforeEach(resetDatabase);

function signIn(email: string, password: string) {
	return request('/api/auth/sign-in/email', { method: 'POST', body: { email, password } });
}

function daysUntil(date: Date) {
	return (date.getTime() - Date.now()) / DAY_MS;
}

describe('登入（第 2 段驗收）', () => {
	it('任何 email 都可以註冊（email／密碼與 Google 都行），並建出 app_user', async () => {
		const res = await signUp('allowed@example.com', '小明');
		expect(res.status).toBe(200);
		// 註冊完就是登入狀態：後端認得這個人，app_user 也建好了
		const me = await request('/api/me', { cookie: cookieFrom(res) });
		const appUser = await prisma.appUser.findFirstOrThrow({ where: { user: { email: 'allowed@example.com' } } });
		// ai：這個檔案沒換掉 Claude、也沒設 ANTHROPIC_API_KEY，所以 AI 是關的
		expect(await me.json()).toEqual({
			id: appUser.id,
			displayName: '小明',
			email: 'allowed@example.com',
			ai: false,
			aiUsage: { used: 0, limit: 5 },
			isAdmin: false
		});

		// Google 第一次登入等於註冊
		const google = await signInWithGoogle({ email: 'friend@example.com', name: 'Friend' });
		expect(google.status).toBe(302);
		expect(google.headers.get('location')).toBe('/');
		const account = await prisma.account.findFirstOrThrow({
			where: { providerId: 'google' },
			include: { user: { include: { appUser: true } } }
		});
		expect(account.user.email).toBe('friend@example.com');
		expect(account.user.appUser?.displayName).toBe('Friend');
	});

	it('GET /api/visitor：不用登入。沒登入回 null（200，不是 401）；登入了跟 /api/me 回的一樣，app_user 也會補建', async () => {
		const guest = await request('/api/visitor');
		expect(guest.status).toBe(200);
		expect(await guest.json()).toBeNull();

		const cookie = cookieFrom(await signUp('allowed@example.com', '小明'));
		const visitor = await request('/api/visitor', { cookie });
		expect(visitor.status).toBe(200);
		const body = await visitor.json();
		expect(body).toMatchObject({ displayName: '小明', email: 'allowed@example.com', isAdmin: false });
		expect(body).toEqual(await (await request('/api/me', { cookie })).json());

		// session 過期、cookie 亂帶：也是訪客
		expect(await (await request('/api/visitor', { cookie: 'better-auth.session_token=nope' })).json()).toBeNull();
	});

	it('登入拿到 30 天的 session，用了會續期；密碼錯或沒登入都進不來', async () => {
		await signUp('allowed@example.com');
		expect((await signIn('allowed@example.com', 'wrong-password')).status).toBe(401);
		expect((await request('/api/me')).status).toBe(401);

		const res = await signIn('allowed@example.com', TEST_PASSWORD);
		expect(res.status).toBe(200);
		const { token } = (await res.json()) as { token: string };
		const session = await prisma.session.findUniqueOrThrow({ where: { token } });
		expect(daysUntil(session.expiresAt)).toBeCloseTo(30, 1);

		// 假裝是兩天前登入的：超過一天沒續期，這次一用就該把到期日推回 30 天後
		await prisma.session.update({
			where: { token },
			data: { expiresAt: new Date(session.expiresAt.getTime() - 2 * DAY_MS) }
		});
		const me = await request('/api/me', { cookie: cookieFrom(res) });
		expect(me.status).toBe(200);
		const renewed = await prisma.session.findUniqueOrThrow({ where: { token } });
		expect(daysUntil(renewed.expiresAt)).toBeCloseTo(30, 1);
		// 瀏覽器手上的 cookie 也要換新的，不然資料庫續了期、cookie 還是照原本的日子過期
		expect(me.headers.getSetCookie().some((cookie) => cookie.startsWith('better-auth.session_token='))).toBe(true);
	});

	it('建 app_user 的 hook 失敗也不擋註冊，之後第一次呼叫 API 時補建', async () => {
		const create = vi.spyOn(prisma.appUser, 'createMany').mockRejectedValueOnce(new Error('模擬資料庫瞬斷'));
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		let res: Response;
		try {
			res = await signUp('allowed@example.com', '小明');
			expect(res.status).toBe(200);
			expect(log).toHaveBeenCalledOnce();
			expect(await prisma.appUser.count()).toBe(0);
		} finally {
			create.mockRestore();
			log.mockRestore();
		}

		// 前端一載入會同時打好幾支 API：全部都要成功，而且只補出一筆。
		// 先把連線池撐開，請求才會真的同時打到資料庫；冷的池子一條一條建連線，會把 race 錯開、測不出來。
		await Promise.all(Array.from({ length: 10 }, () => prisma.$queryRaw`SELECT 1`));
		const cookie = cookieFrom(res);
		const responses = await Promise.all(Array.from({ length: 10 }, () => request('/api/me', { cookie })));
		expect(responses.filter((me) => me.status !== 200)).toHaveLength(0);
		expect(await responses[0]!.json()).toMatchObject({ displayName: '小明' });
		expect(await prisma.appUser.count()).toBe(1);
	});
});

describe('顯示名稱的長度（上限 50 字，同註冊頁）', () => {
	it('email 註冊：50 字可以，51 字回 400 NAME_TOO_LONG、帳號沒有建', async () => {
		const ok = await signUp('fifty@example.com', '字'.repeat(50));
		expect(ok.status).toBe(200);
		const appUser = await prisma.appUser.findFirstOrThrow({ where: { user: { email: 'fifty@example.com' } } });
		expect(appUser.displayName).toBe('字'.repeat(50));

		const tooLong = await signUp('too-long@example.com', 'a'.repeat(51));
		expect(tooLong.status).toBe(400);
		// 前端認 code 換成中文訊息（apps/web/src/lib/auth-client.ts）
		expect(await tooLong.json()).toMatchObject({ code: 'NAME_TOO_LONG' });
		expect(await prisma.user.count({ where: { email: 'too-long@example.com' } })).toBe(0);
	});

	it('改名（Better Auth 的 update-user）一樣擋 51 字', async () => {
		const cookie = await signedInAs('rename@example.com');
		const res = await request('/api/auth/update-user', { method: 'POST', body: { name: '名'.repeat(51) }, cookie });
		expect(res.status).toBe(400);
		expect(await res.json()).toMatchObject({ code: 'NAME_TOO_LONG' });
		const user = await prisma.user.findFirstOrThrow({ where: { email: 'rename@example.com' } });
		expect(user.name).toBe('小明');
	});

	it('Google 帶來的名字超過 50 字：照樣登入，顯示名稱截成 50 字', async () => {
		const res = await signInWithGoogle({ email: 'long-google@example.com', name: 'G'.repeat(80) });
		expect(res.status).toBe(302);
		const appUser = await prisma.appUser.findFirstOrThrow({ where: { user: { email: 'long-google@example.com' } } });
		expect(appUser.displayName).toBe('G'.repeat(50));
	});
});
