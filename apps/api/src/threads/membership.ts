import { findReading, setReadingThread, threadMembers, type Reading } from '../readings/repository';
import { createThread, findThread, touchThread } from './repository';

/** 一個串最多幾筆：整串分析要把每一筆送進 prompt，太長會又貴又慢（agent 判斷）。 */
export const MAX_THREAD_READINGS = 20;

export const threadFullBody = {
	code: 'THREAD_FULL',
	message: `一個問題串最多 ${MAX_THREAD_READINGS} 筆紀錄，開一個新的串吧`
} as const;

/** 沒有問題就拿抽牌時的問題當串名，太長截掉。 */
export function threadTitleFrom(reading: Pick<Reading, 'question'> | undefined) {
	const question = reading?.question?.trim();
	if (!question) return '未命名的問題串';
	return question.length > 40 ? `${question.slice(0, 40)}…` : question;
}

export async function memberCount(appUserId: string, threadId: string) {
	return (await threadMembers(appUserId, [threadId])).get(threadId)?.length ?? 0;
}

type Target = { threadId: string } | { startFrom: Reading };

/**
 * 抽新牌時「要進哪個串」：threadId＝加進那個串；continueFrom＝接續那一筆（那筆在串裡就加進同一串，不在就之後一起開新串）。
 * 都沒給回 null。只檢查、不寫入：真正開串在 ensureThread。
 */
export async function resolveThreadTarget(
	appUserId: string,
	{ threadId, continueFrom }: { threadId?: string; continueFrom?: string }
): Promise<Target | null | 'not-found' | 'full'> {
	if (continueFrom) {
		const previous = await findReading(appUserId, continueFrom);
		if (!previous) return 'not-found';
		if (!previous.threadId) return { startFrom: previous };
		threadId = previous.threadId;
	}
	if (!threadId) return null;
	if (!(await findThread(appUserId, threadId))) return 'not-found';
	if ((await memberCount(appUserId, threadId)) >= MAX_THREAD_READINGS) return 'full';
	return { threadId };
}

/** 拿到要放進去的串 id（需要的話先開新串、把前一筆放進去），並把串排到列表最前面。 */
export async function ensureThread(appUserId: string, target: Target) {
	if ('threadId' in target) {
		await touchThread(appUserId, target.threadId);
		return target.threadId;
	}
	const thread = await createThread(appUserId, threadTitleFrom(target.startFrom));
	await setReadingThread(appUserId, target.startFrom.id, thread.id);
	return thread.id;
}
