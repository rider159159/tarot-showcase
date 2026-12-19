import { taipeiDay } from './ai/quota';
import { env } from './env';
import { rateLimitStore } from './rate-limit';

// 寄信（#25）：走 Resend 的 HTTP API。沒設 RESEND_API_KEY 就不寄：開發時把內容印在 console（連結點得到），
// 測試時安靜跳過，線上只記一行警告 —— 連結跟 token 絕對不進線上的 log。
// 信的內容一律是固定文字＋我們自己產的連結，不放使用者填的東西（顯示名稱之類），免得被拿來塞釣魚連結。

/** 哪一種信。驗證信另外有自己的小額度：Resend 免費一天 100 封，不能讓驗證信把重設密碼的份吃光。 */
export type MailKind = 'reset-password' | 'verify-email' | 'notice';

export interface Mail {
	to: string;
	subject: string;
	text: string;
	html: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

let lastCapLoggedAt = 0;

/** 今天（台北時間）的額度還夠不夠。計數放頻率限制同一個 store（線上是 Redis）；store 壞了就放行，Resend 自己還有上限。 */
async function withinDailyCap(kind: MailKind) {
	const day = taipeiDay(new Date());
	const store = rateLimitStore();
	try {
		// 先看驗證信自己的額度：被它擋下的不佔總額度
		if (kind === 'verify-email') {
			const verify = await store.hit(`mail:verify:${day}`, DAY_MS + 60 * 60 * 1000);
			if (verify.count > env.MAIL_VERIFY_DAILY_CAP) return false;
		}
		const all = await store.hit(`mail:all:${day}`, DAY_MS + 60 * 60 * 1000);
		return all.count <= env.MAIL_DAILY_CAP;
	} catch (error) {
		console.error('[mail] 額度計數失敗，先照寄', error);
		return true;
	}
}

/** 寄一封信。回 'sent'＝交給 Resend 了、'skipped'＝沒設 key 或今天額度用完。Resend 回錯誤就丟例外。 */
export async function sendMail(kind: MailKind, mail: Mail): Promise<'sent' | 'skipped'> {
	if (!env.RESEND_API_KEY) {
		if (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === undefined) {
			console.info(`[mail] 沒設 RESEND_API_KEY，信沒寄出。收件人 ${mail.to}，主旨「${mail.subject}」：\n${mail.text}`);
		} else if (process.env.NODE_ENV === 'production') {
			console.warn(`[mail] 沒設 RESEND_API_KEY，${kind} 的信沒寄出`);
		}
		return 'skipped';
	}

	if (!(await withinDailyCap(kind))) {
		if (Date.now() - lastCapLoggedAt >= 60_000) {
			lastCapLoggedAt = Date.now();
			console.error(`[mail] 今天的寄信額度用完了（${kind}），信沒寄出`);
		}
		return 'skipped';
	}

	const res = await fetch('https://api.resend.com/emails', {
		method: 'POST',
		headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
		body: JSON.stringify({ from: env.MAIL_FROM, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html })
	});
	if (!res.ok) throw new Error(`Resend 回 ${res.status}：${(await res.text()).slice(0, 300)}`);
	return 'sent';
}
