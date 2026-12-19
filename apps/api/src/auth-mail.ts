import { prisma } from './db';
import { sendMail, type Mail, type MailKind } from './mail';

// Better Auth 要寄的信（#25）：重設密碼、驗證 email。
// 交給 Better Auth 的函式都馬上返回、在背景寄：寄信的時間（還有寄之前查帳號）不能讓回應變慢，
// 不然別人量回應時間就猜得出某個 email 有沒有註冊。錯誤只記 log，不影響回應。

const SITE = '塔羅占卜';

function escapeHtml(text: string) {
	return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/** 固定文字＋一顆按鈕。內容不放使用者填的東西（顯示名稱之類）。 */
function compose(to: string, subject: string, paragraphs: string[], action?: { label: string; url: string }): Mail {
	const text = [...paragraphs, ...(action ? [`${action.label}：${action.url}`] : []), '', `— ${SITE}`].join('\n\n');
	const html = [
		...paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`),
		...(action
			? [
					`<p><a href="${escapeHtml(action.url)}" style="display:inline-block;padding:10px 20px;background:#222;color:#fff;text-decoration:none;border-radius:999px">${escapeHtml(action.label)}</a></p>`,
					`<p style="color:#888;font-size:12px">按鈕不能按的話，把這個網址貼到瀏覽器：<br>${escapeHtml(action.url)}</p>`
				]
			: []),
		`<p style="color:#888">— ${SITE}</p>`
	].join('\n');
	return { to, subject, text, html };
}

export function resetPasswordMail(to: string, url: string) {
	return compose(
		to,
		`重設${SITE}的密碼`,
		['有人（希望是你）要重設這個帳號的密碼。連結一小時內有效，只能用一次。', '如果不是你按的，不用理這封信，密碼不會變。'],
		{ label: '重設密碼', url }
	);
}

/** 只用 Google 登入的帳號：不給重設連結。照著連結設了密碼，帳號就多一組密碼。 */
export function googleOnlyResetMail(to: string) {
	return compose(to, `${SITE}：這個帳號是用 Google 登入的`, [
		'有人（希望是你）要重設這個帳號的密碼，可是這個帳號是用 Google 登入的，沒有設過密碼。',
		'直接在登入頁按「使用 Google 登入」就可以了。如果不是你按的，不用理這封信。'
	]);
}

export function verifyEmailMail(to: string, url: string) {
	return compose(
		to,
		`驗證你在${SITE}的 email`,
		['按下面的按鈕，確認這個 email 是你的。', '如果你沒有在這個網站註冊，不用理這封信。'],
		{ label: '驗證 email', url }
	);
}

/** 背景跑：不 await，錯誤記 log。 */
function inBackground(kind: MailKind, task: () => Promise<unknown>) {
	void task().catch((error) => console.error(`[mail] ${kind} 的信寄失敗`, error));
}

/** Better Auth 的 emailAndPassword.sendResetPassword。async 只是為了型別：裡面不等寄信就返回。 */
export async function onResetPassword({ user, url }: { user: { id: string; email: string }; url: string }) {
	inBackground('reset-password', async () => {
		const passwords = await prisma.account.count({ where: { userId: user.id, providerId: 'credential' } });
		await sendMail('reset-password', passwords > 0 ? resetPasswordMail(user.email, url) : googleOnlyResetMail(user.email));
	});
}

/** Better Auth 的 emailVerification.sendVerificationEmail。 */
export async function onVerifyEmail({ user, url }: { user: { email: string }; url: string }) {
	inBackground('verify-email', () => sendMail('verify-email', verifyEmailMail(user.email, url)));
}
