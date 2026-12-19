import { isCardId, isSpreadKey, type CardId, type DrawnCard, type SpreadKey } from '@tarot/content';
import { prisma } from '../db';
import type { Prisma } from '../generated/prisma/client';

// 票 09 的軟刪除靠這個檔案守住，規則三條：
// 1. prisma.reading／prisma.readingCard／prisma.readingMessage 只在這裡出現（architecture.test.ts 會掃整個 src）
// 2. 每一支查詢都帶 appUserId 與 deletedAt: null，漏了就等於把刪掉的或別人的紀錄放出去
// 3. 紀錄永遠從這裡 top-level 查，不從 appUser include —— Prisma 的 extension 攔不到巢狀讀取

export interface Reading {
	id: string;
	spreadType: SpreadKey;
	question: string | null;
	createdAt: Date;
	/** 依 positionIndex 排好。牌名、牌義、位置的意思都由前端拿 cardId 去 @tarot/content 查。 */
	cards: DrawnCard[];
	/** AI 解讀的全文；null＝還沒解讀 */
	interpretation: string | null;
	/** 所在的問題串；null＝不在任何串裡 */
	threadId: string | null;
	/** 使用者對這題的補充說明；null＝沒寫 */
	note: string | null;
	/** 補充說明最後改的時間（判斷整串分析是否過期用）；null＝沒改過 */
	noteUpdatedAt: Date | null;
	/** 這次有沒有用逆位；false＝每張牌都是正位。欄位上線前的紀錄都是 true */
	useReversals: boolean;
	/** 後記：問卜者事後補寫的「後來怎麼樣」；null＝沒寫。只有整串分析的 prompt 讀，單筆解讀不讀 */
	afterword: string | null;
	/** 後記最後改的時間（新增、修改、清掉都算；判斷整串分析是否過期用）；null＝從來沒寫過 */
	afterwordUpdatedAt: Date | null;
}

/** 解讀後的一則追問或回答。 */
export interface ReadingMessage {
	id: string;
	role: 'user' | 'assistant';
	content: string;
	createdAt: Date;
}

const withCards = { cards: { orderBy: { positionIndex: 'asc' } } } as const;

export async function createReading(
	appUserId: string,
	input: { spreadType: SpreadKey; question: string | null; cards: DrawnCard[]; threadId?: string | null; useReversals: boolean }
): Promise<Reading> {
	const row = await prisma.reading.create({
		data: {
			appUserId,
			spreadType: input.spreadType,
			question: input.question,
			threadId: input.threadId ?? null,
			useReversals: input.useReversals,
			cards: { createMany: { data: input.cards.map(toRow) } }
		},
		include: withCards
	});
	return toReading(row);
}

/** 搜尋條件：問題裡有這段字，或抽到其中一張牌（牌名在 @tarot/content，由呼叫端先換成 cardId）。 */
export interface ReadingSearch {
	text: string;
	cardIds: readonly CardId[];
}

/** 新的在前，offset 分頁（票 09：資料量離需要 cursor 分頁還很遠）。有 search 就只列符合的。 */
export async function listReadings(
	appUserId: string,
	{ page, pageSize, search }: { page: number; pageSize: number; search?: ReadingSearch }
) {
	const where: Prisma.ReadingWhereInput = {
		appUserId,
		deletedAt: null,
		// 問題用 ILIKE 比對（不分大小寫，中文照字比）。沒加索引：一個人的紀錄是百筆的量級，掃過去就好（agent 判斷）
		...(search && {
			OR: [
				{ question: { contains: escapeLike(search.text), mode: 'insensitive' } },
				...(search.cardIds.length > 0 ? [{ cards: { some: { OR: [{ cardId: { in: [...search.cardIds] } }, { supportCardId: { in: [...search.cardIds] } }] } } }] : [])
			]
		})
	};
	const [rows, totalCount] = await Promise.all([
		prisma.reading.findMany({
			where,
			orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
			skip: (page - 1) * pageSize,
			take: pageSize,
			include: withCards
		}),
		prisma.reading.count({ where })
	]);
	return { items: rows.map(toReading), totalCount };
}

/** 找不到、不是你的、已經刪掉的，一律回 null —— 對外都是 404，不透露那筆存不存在。 */
export async function findReading(appUserId: string, id: string): Promise<Reading | null> {
	const row = await prisma.reading.findFirst({ where: { id, appUserId, deletedAt: null }, include: withCards });
	return row && toReading(row);
}

/**
 * 一次性匯入舊站的紀錄（scripts/import-legacy-readings.ts 用）。時間與 id 沿用舊站的：
 * id 已經存在就跳過、回 false，所以重跑不會重複。
 */
export async function importReading(
	appUserId: string,
	reading: { id: string; spreadType: SpreadKey; question: string | null; createdAt: Date; cards: DrawnCard[] }
) {
	const existing = await prisma.reading.findUnique({ where: { id: reading.id }, select: { id: true } });
	if (existing) return false;

	await prisma.reading.create({
		data: {
			id: reading.id,
			appUserId,
			spreadType: reading.spreadType,
			question: reading.question,
			createdAt: reading.createdAt,
			cards: { createMany: { data: reading.cards.map(toRow) } }
		}
	});
	return true;
}

/** 軟刪除。回 false 表示沒有這筆可以刪（同上三種情況）。 */
export async function softDeleteReading(appUserId: string, id: string) {
	const { count } = await prisma.reading.updateMany({
		where: { id, appUserId, deletedAt: null },
		data: { deletedAt: new Date() }
	});
	return count === 1;
}

// ---- AI 解讀與追問（第二版 M1、M3）。追問跟著紀錄走：紀錄軟刪除後，追問一起看不到 ----

/** 改補充說明。內容跟原本一樣就不動（不更新時間，免得整串分析無故過期）。找不到回 null。 */
export async function saveReadingNote(appUserId: string, id: string, note: string | null): Promise<Reading | null> {
	const current = await findReading(appUserId, id);
	if (!current) return null;
	if (current.note === note) return current;
	const row = await prisma.reading.update({
		where: { id, appUserId, deletedAt: null },
		data: { note, noteUpdatedAt: new Date() },
		include: withCards
	});
	return toReading(row);
}

/** 改後記（同補充說明的做法）：內容跟原本一樣就不動，免得整串分析無故過期；null＝清掉，也算改過。找不到回 null。 */
export async function saveReadingAfterword(appUserId: string, id: string, afterword: string | null): Promise<Reading | null> {
	const current = await findReading(appUserId, id);
	if (!current) return null;
	if (current.afterword === afterword) return current;
	const row = await prisma.reading.update({
		where: { id, appUserId, deletedAt: null },
		data: { afterword, afterwordUpdatedAt: new Date() },
		include: withCards
	});
	return toReading(row);
}

/** 存解讀。只寫進還沒解讀過、沒刪掉的紀錄；回 false 表示沒寫（被刪了，或另一個請求先寫好了）。 */
export async function saveInterpretation(appUserId: string, id: string, interpretation: string, readerId: string) {
	const { count } = await prisma.reading.updateMany({
		where: { id, appUserId, deletedAt: null, interpretation: null },
		data: { interpretation, interpretedAt: new Date(), readerId }
	});
	return count === 1;
}

/** 一筆紀錄的追問，舊的在前。紀錄不存在、不是你的、刪掉了，都回空陣列 —— 呼叫端要先用 findReading 確認紀錄在。 */
export async function listMessages(appUserId: string, readingId: string): Promise<ReadingMessage[]> {
	const rows = await prisma.readingMessage.findMany({
		where: { readingId, appUserId, reading: { deletedAt: null } },
		orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
		select: { id: true, role: true, content: true, createdAt: true }
	});
	return rows.map((row) => {
		if (row.role !== 'user' && row.role !== 'assistant') throw new Error(`reading_message ${row.id} 的 role 不認得：${row.role}`);
		return { ...row, role: row.role };
	});
}

export async function addMessage(appUserId: string, readingId: string, role: ReadingMessage['role'], content: string) {
	const row = await prisma.readingMessage.create({
		data: { appUserId, readingId, role, content },
		select: { id: true, createdAt: true }
	});
	return { ...row, role, content } satisfies ReadingMessage;
}

/**
 * 某個時間之後，這個人總共拿到幾次 AI 回覆（解讀＋追問的回答）。刪掉的紀錄也算：錢已經花了。
 * db：在交易裡數（每日額度的預扣，ai/quota.ts）就傳交易的 client，不另外佔一條連線。
 */
export async function countAiRepliesSince(appUserId: string, since: Date, db: Prisma.TransactionClient = prisma) {
	const [interpretations, answers] = await Promise.all([
		db.reading.count({ where: { appUserId, interpretedAt: { gte: since } } }),
		db.readingMessage.count({ where: { appUserId, role: 'assistant', createdAt: { gte: since } } })
	]);
	return interpretations + answers;
}

// ---- 問題串的成員。串本身在 threads/repository.ts；成員就是 reading.thread_id，所以查成員一樣只走這裡 ----
// 呼叫端要先確認 threadId 是這個人的、沒刪掉的串（threads/repository.ts 的 findThread）。

/** 串裡的紀錄，依抽牌時間舊的在前（整串分析的順序）。 */
export async function listThreadReadings(appUserId: string, threadId: string): Promise<Reading[]> {
	const rows = await prisma.reading.findMany({
		where: { appUserId, threadId, deletedAt: null },
		orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
		include: withCards
	});
	return rows.map(toReading);
}

/** 幾個串各自的成員（只有 id 與時間，列表頁用來算筆數、最後一筆時間、分析過期沒）。 */
export async function threadMembers(appUserId: string, threadIds: string[]) {
	const rows = await prisma.reading.findMany({
		where: { appUserId, threadId: { in: threadIds }, deletedAt: null },
		orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
		select: { id: true, threadId: true, createdAt: true, noteUpdatedAt: true, afterwordUpdatedAt: true }
	});
	const members = new Map<string, { id: string; createdAt: Date; noteUpdatedAt: Date | null; afterwordUpdatedAt: Date | null }[]>();
	for (const { id, threadId, createdAt, noteUpdatedAt, afterwordUpdatedAt } of rows) {
		if (!threadId) continue;
		members.set(threadId, [...(members.get(threadId) ?? []), { id, createdAt, noteUpdatedAt, afterwordUpdatedAt }]);
	}
	return members;
}

/** 把一筆紀錄放進某個串（已經在別的串就是搬過去），threadId 給 null＝移出。回 false 表示沒有這筆。 */
export async function setReadingThread(appUserId: string, id: string, threadId: string | null) {
	const { count } = await prisma.reading.updateMany({ where: { id, appUserId, deletedAt: null }, data: { threadId } });
	return count === 1;
}

/** 刪串時把成員放回「不在任何串」：紀錄本身不受影響。刪掉的紀錄也一起放掉，救回來時才不會掛在看不到的串上。 */
export async function detachThreadReadings(appUserId: string, threadId: string) {
	await prisma.reading.updateMany({ where: { appUserId, threadId }, data: { threadId: null } });
}

/** Prisma 的 contains 不會跳脫 LIKE 的萬用字元（實測過：搜「%」會列出全部），自己來。Postgres 預設的跳脫字元是反斜線。 */
function escapeLike(text: string) {
	return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}

interface ReadingRow {
	id: string;
	spreadType: string;
	question: string | null;
	createdAt: Date;
	interpretation: string | null;
	threadId: string | null;
	note: string | null;
	noteUpdatedAt: Date | null;
	useReversals: boolean;
	afterword: string | null;
	afterwordUpdatedAt: Date | null;
	cards: {
		positionIndex: number;
		cardId: string;
		isReversed: boolean;
		supportCardId: string | null;
		supportIsReversed: boolean | null;
		positionLabel: string | null;
		isEye: boolean;
	}[];
}

function toRow({ positionIndex, cardId, isReversed, support, label, isEye }: DrawnCard) {
	return {
		positionIndex,
		cardId,
		isReversed,
		supportCardId: support?.cardId ?? null,
		supportIsReversed: support?.isReversed ?? null,
		positionLabel: label ?? null,
		isEye: Boolean(isEye)
	};
}

// 資料庫不管值域（票 09 的 Q7），讀出來的時候對一次：型別才是真的 SpreadKey／CardId，
// 有人手動寫進髒資料也會在這裡現形，而不是到前端才爆。
function toReading({
	id,
	spreadType,
	question,
	createdAt,
	interpretation,
	threadId,
	note,
	noteUpdatedAt,
	useReversals,
	afterword,
	afterwordUpdatedAt,
	cards
}: ReadingRow): Reading {
	if (!isSpreadKey(spreadType)) throw new Error(`reading ${id} 的 spread_type 不認得：${spreadType}`);
	return {
		id,
		spreadType,
		question,
		createdAt,
		cards: cards.map(({ positionIndex, cardId, isReversed, supportCardId, supportIsReversed, positionLabel, isEye }) => {
			if (!isCardId(cardId)) throw new Error(`reading ${id} 有不認得的 card_id：${cardId}`);
			if (supportCardId !== null && !isCardId(supportCardId)) throw new Error(`reading ${id} 有不認得的 support_card_id：${supportCardId}`);
			return {
				positionIndex,
				cardId,
				isReversed,
				support: supportCardId === null ? null : { cardId: supportCardId, isReversed: supportIsReversed ?? false },
				label: positionLabel,
				isEye
			};
		}),
		interpretation,
		threadId,
		note,
		noteUpdatedAt,
		useReversals,
		afterword,
		afterwordUpdatedAt
	};
}
