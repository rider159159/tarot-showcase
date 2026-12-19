import { prisma } from './db';

/** 顯示名稱最多幾個字（UTF-16 單位，跟註冊頁的 maxLength 同一種算法）。註冊與改名由 auth.ts 擋，Google 帶來的名字在這裡截短。 */
export const MAX_DISPLAY_NAME = 50;

interface AuthUser {
	id: string;
	name: string;
	email: string;
}

/**
 * 取得登入身分對應的 app_user，沒有就建一筆（票 06）。
 * Better Auth 建 user 之後的 hook、跟每個要登入的請求（lazy 補建）都走這一支。
 */
export async function ensureAppUser(user: AuthUser) {
	const existing = await prisma.appUser.findUnique({ where: { userId: user.id } });
	if (existing) return existing;

	// 同一個人的幾個請求可能同時走到這裡。skipDuplicates 是 INSERT ... ON CONFLICT DO NOTHING：
	// 後到的不會撞 unique，接著讀回先到的那筆。不用 upsert —— Prisma 7.10 的 upsert 在這裡是先查再插，
	// 實測 20 個同時進來有 9 個噴 P2002。
	await prisma.appUser.createMany({
		data: [{ userId: user.id, displayName: initialDisplayName(user) }],
		skipDuplicates: true
	});
	return prisma.appUser.findUniqueOrThrow({ where: { userId: user.id } });
}

/** 這個帳號有哪些登入方式（Better Auth 的 account.providerId：google、credential＝email＋密碼）。 */
export async function loginProviders(userId: string) {
	const rows = await prisma.account.findMany({ where: { userId }, select: { providerId: true } });
	return rows.map((row) => row.providerId);
}

/**
 * 初值從 user.name 複製，空的就用 email 的 @ 前面那段。之後兩邊各改各的。
 * Google 的名字不是在這個網站打的、可能超過上限，擋下來就登不進來，所以截短而不是拒絕。
 */
function initialDisplayName({ name, email }: AuthUser) {
	return truncate(name.trim() || email.split('@')[0]!, MAX_DISPLAY_NAME);
}

function truncate(text: string, max: number) {
	if (text.length <= max) return text;
	const cut = text.slice(0, max);
	// 不從 emoji 這種兩個 UTF-16 單位的字中間切開
	return (/[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut).trimEnd();
}
