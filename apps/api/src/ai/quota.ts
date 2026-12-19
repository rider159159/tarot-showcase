import { prisma } from '../db';
import { env } from '../env';
import type { AppUser, Prisma } from '../generated/prisma/client';
import { countAiRepliesSince } from '../readings/repository';
import { countThreadRepliesSince } from '../threads/repository';

// 【鏡像版】這個檔案是範例（stub）：正式站的額度數字與管理員規則不公開。
// 匯出的名稱與簽名跟正式版一樣；「預扣＋advisory lock」的併發控制結構照原樣保留（reserveAiReply）。
//
// AI 的每日額度。一天＝台北時間的一天（午夜歸零）。
// 一次 AI 回覆算一次（單筆解讀、追問的回答、整串分析、整串追問的回答）；回放存檔的不算。
// 還在跑的回覆也算（ai_usage_hold 的預扣）：不然同時對不同紀錄按解讀，每個請求數到的都是「還沒用」，全部都會過。

/** 這個 email 在 ADMIN_EMAILS 裡嗎（名單只放在環境變數，不在程式碼裡）。 */
export function isAdminEmail(email: string) {
	return env.ADMIN_EMAILS.includes(email.toLowerCase());
}

/**
 * 是不是管理員。【鏡像版】正式站的判斷條件不公開，這裡一律回 false：鏡像沒有管理員、也沒有後台。
 */
export function isAdmin(_email: string, _providers: readonly string[]) {
	return false;
}

const taipeiDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' });

/** 台北時間的日期字串，例如 2026-11-12。 */
export function taipeiDay(at: Date) {
	return taipeiDate.format(at);
}

/** 台北時間某一天的 00:00（台灣沒有日光節約，固定 +08:00）。 */
export function taipeiDayStart(at = new Date(), daysAgo = 0) {
	const start = new Date(`${taipeiDay(at)}T00:00:00+08:00`);
	start.setUTCDate(start.getUTCDate() - daysAgo);
	return start;
}

/**
 * 這個人一天最多幾次。null＝不限。
 * 【鏡像版】上限一律來自環境變數 AI_DAILY_LIMIT（env.ts 的預設值是範例數字，不是正式站的設定）。
 */
export function dailyLimitOf(appUser: Pick<AppUser, 'aiDailyLimit'>, admin: boolean): number | null {
	if (appUser.aiDailyLimit !== null) return appUser.aiDailyLimit;
	return admin ? null : env.AI_DAILY_LIMIT;
}

/**
 * 預扣多久沒刪就當作失效。要比最久的一次回覆還長（SDK 逾時＋重試）。
 * 部署砍掉跑到一半的回覆時，預扣刪不到，最多佔住一次額度這麼久。
 */
export const AI_HOLD_TTL_MS = 15 * 60_000;

/** 今天用了幾次：已存的 AI 回覆＋還沒過期的預扣。db 傳交易的 client 就在交易裡數。 */
export async function aiUsedToday(appUserId: string, db: Prisma.TransactionClient = prisma) {
	const since = taipeiDayStart();
	const now = Date.now();
	const holdsSince = new Date(Math.max(since.getTime(), now - AI_HOLD_TTL_MS));
	const [single, thread, holds] = await Promise.all([
		countAiRepliesSince(appUserId, since, db),
		countThreadRepliesSince(appUserId, since, db),
		db.aiUsageHold.count({ where: { appUserId, createdAt: { gte: holdsSince } } })
	]);
	return single + thread + holds;
}

/**
 * 呼叫 AI 之前預扣一次額度。回傳預扣的 id；額度用完回 null。
 * 「數今天用了幾次」跟「插預扣」在同一個交易裡，前面先拿這個人的 advisory lock：
 * 同一個人同時送很多請求，會在這把鎖前面排隊一個一個來，後面的就數得到前面的預扣。
 * 鎖在交易結束（commit／rollback）時自動放掉。交易維持預設的 READ COMMITTED，排到鎖之後才數，看得到別人剛 commit 的預扣。
 */
export async function reserveAiReply(appUserId: string, limit: number): Promise<string | null> {
	return prisma.$transaction(
		async (tx) => {
			await tx.$executeRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${appUserId}::text, 0))`;
			if ((await aiUsedToday(appUserId, tx)) >= limit) return null;
			const hold = await tx.aiUsageHold.create({ data: { appUserId }, select: { id: true } });
			return hold.id;
		},
		// 排鎖的人同時佔著連線，預設的 2 秒等連線／5 秒交易逾時在尖峰時太緊
		{ maxWait: 10_000, timeout: 10_000 }
	);
}

/** 回覆結束（成功或失敗）時刪掉預扣。成功的那次已經存成回覆，改由回覆算；失敗的就等於退回。 */
export async function releaseAiHold(holdId: string) {
	await prisma.aiUsageHold.deleteMany({ where: { id: holdId } });
}

/** 前端顯示用：今天用了幾次、上限多少（null＝不限）。 */
export async function aiUsage(appUser: Pick<AppUser, 'id' | 'aiDailyLimit'>, admin: boolean) {
	return { used: await aiUsedToday(appUser.id), limit: dailyLimitOf(appUser, admin) };
}
