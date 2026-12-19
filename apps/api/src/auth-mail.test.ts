import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cookieFrom, FRONTEND_ORIGIN, request, resetDatabase, signInWithGoogle, signUp, TEST_PASSWORD } from '../test/helpers';
import { prisma } from './db';
import type { Mail, MailKind } from './mail';

// #25：忘記密碼、驗證 email。只有「交給 Resend」那一步是假的（記下寄了什麼），其餘都走真的 HTTP。

const outbox = vi.hoisted(() => [] as (Mail & { kind: MailKind })[]);

vi.mock('./mail', async (importOriginal) => ({
	...(await importOriginal<typeof import('./mail')>()),
	sendMail: async (kind: MailKind, mail: Mail) => {
		outbox.push({ kind, ...mail });
		return 'sent' as const;
	}
}));

beforeEach(async () => {
	await resetDatabase();
	outbox.length = 0;
});

const NEW_PASSWORD = 'brand-new-password-42';

/** 信是在背景寄的：等它出現。 */
async function nextMail() {
	await vi.waitFor(() => expect(outbox).toHaveLength(1));
	return outbox.shift()!;
}

/** 等一下確定真的沒有信（背景寄信來得及跑完）。 */
async function expectNoMail() {
	await new Promise((resolve) => setTimeout(resolve, 200));
	expect(outbox).toEqual([]);
}

/** 信裡的連結（Better Auth 產的絕對網址）換成 app.request 吃得下的路徑。 */
function linkIn(mail: Mail) {
	const match = mail.text.match(/https?:\/\/\S+/);
	if (!match) throw new Error(`信裡沒有連結：${mail.text}`);
	const url = new URL(match[0]);
	expect(url.origin).toBe(FRONTEND_ORIGIN);
	return `${url.pathname}${url.search}`;
}

const requestReset = (email: string) =>
	request('/api/auth/request-password-reset', { method: 'POST', body: { email, redirectTo: '/reset-password' } });
const signIn = (email: string, password: string) =>
	request('/api/auth/sign-in/email', { method: 'POST', body: { email, password } });

describe('忘記密碼', () => {
	it('寄重設連結 → 連結導到重設頁帶 token → 設新密碼：舊密碼失效、其他裝置被登出', async () => {
		const oldSession = cookieFrom(await signUp('user@example.com'));
		expect((await requestReset('user@example.com')).status).toBe(200);

		const mail = await nextMail();
		expect(mail).toMatchObject({ kind: 'reset-password', to: 'user@example.com' });
		const landing = await request(linkIn(mail));
		expect(landing.status).toBe(302);
		const location = new URL(landing.headers.get('location')!);
		expect(`${location.origin}${location.pathname}`).toBe(`${FRONTEND_ORIGIN}/reset-password`);
		const token = location.searchParams.get('token')!;
		expect(token).toBeTruthy();

		const reset = await request('/api/auth/reset-password', { method: 'POST', body: { newPassword: NEW_PASSWORD, token } });
		expect(reset.status).toBe(200);
		expect((await signIn('user@example.com', TEST_PASSWORD)).status).toBe(401);
		expect((await signIn('user@example.com', NEW_PASSWORD)).status).toBe(200);
		expect((await request('/api/me', { cookie: oldSession })).status).toBe(401);

		// 同一個 token 不能再用
		expect((await request('/api/auth/reset-password', { method: 'POST', body: { newPassword: 'another-password-1', token } })).status).toBe(400);
	});

	it('沒註冊的 email：回應一樣是 200，不寄信', async () => {
		const res = await requestReset('nobody@example.com');
		expect(res.status).toBe(200);
		await expectNoMail();
	});

	it('只用 Google 登入的帳號：寄「請用 Google 登入」的信，沒有重設連結，帳號也不會多出密碼', async () => {
		await signInWithGoogle({ email: 'google@example.com', name: 'G' });
		expect((await requestReset('google@example.com')).status).toBe(200);

		const mail = await nextMail();
		expect(mail.subject).toContain('Google');
		expect(mail.text).not.toMatch(/https?:\/\//);
		expect(mail.html).not.toContain('href');
		const providers = await prisma.account.findMany({ where: { user: { email: 'google@example.com' } }, select: { providerId: true } });
		expect(providers.map((row) => row.providerId)).toEqual(['google']);
	});

	it('連結壞掉或過期：導回重設頁帶 error', async () => {
		const res = await request('/api/auth/reset-password/not-a-real-token?callbackURL=%2Freset-password');
		expect(res.status).toBe(302);
		expect(res.headers.get('location')).toBe(`${FRONTEND_ORIGIN}/reset-password?error=INVALID_TOKEN`);
	});

	it('信裡不放使用者填的東西：顯示名稱塞連結也不會出現在信裡', async () => {
		await signUp('user@example.com', '<a href="https://evil.example">點我領獎</a>');
		await requestReset('user@example.com');
		const mail = await nextMail();
		expect(mail.text).not.toContain('evil');
		expect(mail.html).not.toContain('evil');
	});
});

describe('驗證 email', () => {
	const sendVerification = (email: string) =>
		request('/api/auth/send-verification-email', { method: 'POST', body: { email, callbackURL: '/verify-email?status=ok' } });

	it('註冊不自動寄；要的時候寄，點連結就驗證完成、導回結果頁', async () => {
		await signUp('user@example.com');
		await expectNoMail();

		expect((await sendVerification('user@example.com')).status).toBe(200);
		const mail = await nextMail();
		expect(mail).toMatchObject({ kind: 'verify-email', to: 'user@example.com' });

		const res = await request(linkIn(mail));
		expect(res.status).toBe(302);
		expect(res.headers.get('location')).toBe('/verify-email?status=ok');
		expect((await prisma.user.findFirstOrThrow({ where: { email: 'user@example.com' } })).emailVerified).toBe(true);

		// 驗證過的不再寄；沒註冊的也回 200、不寄（不讓人試出誰有註冊）
		expect((await sendVerification('user@example.com')).status).toBe(200);
		expect((await sendVerification('nobody@example.com')).status).toBe(200);
		await expectNoMail();
	});

	it('連結壞掉：導回結果頁帶 error', async () => {
		const res = await request('/api/auth/verify-email?token=broken&callbackURL=%2Fverify-email%3Fstatus%3Dok');
		expect(res.status).toBe(302);
		const location = res.headers.get('location')!;
		expect(location.startsWith('/verify-email')).toBe(true);
		expect(location).toContain('error=');
	});
});
