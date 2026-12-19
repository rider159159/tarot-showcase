import { afterEach, describe, expect, it, vi } from 'vitest';

// 寄信模組本身（不碰資料庫）。env 在 import 時才讀，所以在 import 之前先設好 key 跟很小的額度
vi.hoisted(() => {
	process.env.RESEND_API_KEY = 're_test_key';
	process.env.MAIL_FROM = '塔羅占卜 <noreply@example.com>';
	process.env.MAIL_DAILY_CAP = '3';
	process.env.MAIL_VERIFY_DAILY_CAP = '1';
});

const mail = { to: 'someone@example.com', subject: '主旨', text: '內文', html: '<p>內文</p>' };

function mockResend(status = 200) {
	return vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ id: 'email-id' }), { status }));
}

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllEnvs();
	vi.resetModules();
});

describe('寄信（Resend）', () => {
	it('照 Resend 的格式送：Bearer key、寄件人、收件人陣列', async () => {
		const { sendMail } = await import('./mail');
		const fetchSpy = mockResend();
		expect(await sendMail('reset-password', mail)).toBe('sent');

		const [url, init] = fetchSpy.mock.calls[0]!;
		expect(url).toBe('https://api.resend.com/emails');
		expect(new Headers(init!.headers).get('authorization')).toBe('Bearer re_test_key');
		expect(JSON.parse(String(init!.body))).toEqual({
			from: '塔羅占卜 <noreply@example.com>',
			to: ['someone@example.com'],
			subject: '主旨',
			text: '內文',
			html: '<p>內文</p>'
		});
	});

	it('Resend 回錯誤就丟例外（呼叫端在背景接住記 log）', async () => {
		const { sendMail } = await import('./mail');
		mockResend(422);
		await expect(sendMail('reset-password', mail)).rejects.toThrow('Resend 回 422');
	});

	it('每日額度：驗證信有自己的小額度，被它擋下的不佔總額度；總額度用完全部停寄', async () => {
		const { sendMail } = await import('./mail');
		const fetchSpy = mockResend();
		const error = vi.spyOn(console, 'error').mockImplementation(() => {});
		// 驗證信上限 1、總共上限 3
		expect(await sendMail('verify-email', mail)).toBe('sent');
		expect(await sendMail('verify-email', mail)).toBe('skipped');
		expect(await sendMail('reset-password', mail)).toBe('sent');
		expect(await sendMail('reset-password', mail)).toBe('sent');
		expect(await sendMail('reset-password', mail)).toBe('skipped');
		expect(fetchSpy).toHaveBeenCalledTimes(3);
		expect(error).toHaveBeenCalled();
	});

	it('沒設 RESEND_API_KEY 就不寄（測試環境也不印內容）', async () => {
		vi.stubEnv('RESEND_API_KEY', '');
		const { sendMail } = await import('./mail');
		const fetchSpy = mockResend();
		const info = vi.spyOn(console, 'info').mockImplementation(() => {});
		expect(await sendMail('reset-password', mail)).toBe('skipped');
		expect(fetchSpy).not.toHaveBeenCalled();
		expect(info).not.toHaveBeenCalled();
	});
});
