import { prisma } from '../db';
import type { Prisma } from '../generated/prisma/client';

// 問題串（連續提問）的資料存取。跟 readings/repository.ts 同一套規矩：
// 1. prisma.readingThread／threadAnalysis／threadMessage 只在這裡出現（architecture.test.ts 會掃）
// 2. 每一支查詢都帶 appUserId 與「串沒刪掉」
// 3. 串的成員（reading.thread_id）一律經過 readings/repository.ts 查，這裡不碰 reading 表

export interface Thread {
	id: string;
	title: string;
	createdAt: Date;
	updatedAt: Date;
}

export interface ThreadAnalysis {
	id: string;
	content: string;
	/** 分析當下串裡的紀錄，依時間排序 */
	readingIds: string[];
	/** 這次一起看的用意（多題解讀），null＝沒寫 */
	purpose: string | null;
	createdAt: Date;
}

export interface ThreadMessage {
	id: string;
	role: 'user' | 'assistant';
	content: string;
	createdAt: Date;
}

const threadFields = { id: true, title: true, createdAt: true, updatedAt: true } as const;
const analysisFields = { id: true, content: true, readingIds: true, purpose: true, createdAt: true } as const;

export function createThread(appUserId: string, title: string): Promise<Thread> {
	return prisma.readingThread.create({ data: { appUserId, title }, select: threadFields });
}

/** 最近動過（新增、移出成員、改名）的在前。 */
export function listThreads(appUserId: string): Promise<Thread[]> {
	return prisma.readingThread.findMany({
		where: { appUserId, deletedAt: null },
		orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
		select: threadFields
	});
}

/** 找不到、不是你的、刪掉了，一律 null（對外都是 404）。 */
export function findThread(appUserId: string, id: string): Promise<Thread | null> {
	return prisma.readingThread.findFirst({ where: { id, appUserId, deletedAt: null }, select: threadFields });
}

export async function renameThread(appUserId: string, id: string, title: string) {
	const { count } = await prisma.readingThread.updateMany({ where: { id, appUserId, deletedAt: null }, data: { title } });
	return count === 1;
}

/** 成員變了：串排到列表最前面。 */
export async function touchThread(appUserId: string, id: string) {
	await prisma.readingThread.updateMany({ where: { id, appUserId, deletedAt: null }, data: { updatedAt: new Date() } });
}

/** 軟刪除。分析與追問留在資料庫（錢花了，每日用量照算），只是看不到。 */
export async function softDeleteThread(appUserId: string, id: string) {
	const { count } = await prisma.readingThread.updateMany({
		where: { id, appUserId, deletedAt: null },
		data: { deletedAt: new Date() }
	});
	return count === 1;
}

// ---- 整串分析與追問 ----

/** 幾個串各自最新的一次分析（列表頁算「過期沒」用）。 */
export async function latestAnalyses(appUserId: string, threadIds: string[]) {
	const rows = await prisma.threadAnalysis.findMany({
		where: { appUserId, threadId: { in: threadIds }, thread: { deletedAt: null } },
		orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
		distinct: ['threadId'],
		select: { ...analysisFields, threadId: true }
	});
	return new Map(rows.map(({ threadId, ...analysis }) => [threadId, analysis satisfies ThreadAnalysis]));
}

export async function latestAnalysis(appUserId: string, threadId: string): Promise<ThreadAnalysis | null> {
	return (await latestAnalyses(appUserId, [threadId])).get(threadId) ?? null;
}

export function saveAnalysis(
	appUserId: string,
	threadId: string,
	input: { content: string; readingIds: string[]; purpose: string | null; readerId: string }
): Promise<ThreadAnalysis> {
	return prisma.threadAnalysis.create({ data: { appUserId, threadId, ...input }, select: analysisFields });
}

/** 某一次分析底下的追問，舊的在前。呼叫端要先確認分析屬於一個看得到的串。 */
export async function listThreadMessages(appUserId: string, analysisId: string): Promise<ThreadMessage[]> {
	const rows = await prisma.threadMessage.findMany({
		where: { analysisId, appUserId, analysis: { thread: { deletedAt: null } } },
		orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
		select: { id: true, role: true, content: true, createdAt: true }
	});
	return rows.map((row) => {
		if (row.role !== 'user' && row.role !== 'assistant') throw new Error(`thread_message ${row.id} 的 role 不認得：${row.role}`);
		return { ...row, role: row.role };
	});
}

export async function addThreadMessage(appUserId: string, analysisId: string, role: ThreadMessage['role'], content: string) {
	const row = await prisma.threadMessage.create({
		data: { appUserId, analysisId, role, content },
		select: { id: true, createdAt: true }
	});
	return { ...row, role, content } satisfies ThreadMessage;
}

/** 某個時間之後，這個人在問題串拿到幾次 AI 回覆（整串分析＋追問的回答）。刪掉的串也算。db 同 countAiRepliesSince。 */
export async function countThreadRepliesSince(appUserId: string, since: Date, db: Prisma.TransactionClient = prisma) {
	const [analyses, answers] = await Promise.all([
		db.threadAnalysis.count({ where: { appUserId, createdAt: { gte: since } } }),
		db.threadMessage.count({ where: { appUserId, role: 'assistant', createdAt: { gte: since } } })
	]);
	return analyses + answers;
}
