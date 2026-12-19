import { Hono } from 'hono';
import { z } from 'zod';
import { followUpBody, retryAction } from '../ai/follow-up';
import {
	THREAD_CHAT_SYSTEM,
	THREAD_MAX_TOKENS,
	THREAD_READER_ID,
	THREAD_SYSTEM,
	threadAnalyzeMessages,
	threadChatMessages
} from '../ai/prompts';
import {
	busyBody,
	claimAiReply,
	dailyLimitBody,
	releaseAiClaim,
	replayAsSse,
	requireAi,
	streamAiReply
} from '../ai/stream';
import {
	detachThreadReadings,
	findReading,
	listThreadReadings,
	setReadingThread,
	threadMembers,
	type Reading
} from '../readings/repository';
import { env } from '../env';
import { rateLimit } from '../rate-limit';
import { requireUser, type AuthVariables } from '../require-user';
import { validate } from '../validate';
import { MAX_THREAD_READINGS, memberCount, threadFullBody, threadTitleFrom } from './membership';
import {
	addThreadMessage,
	createThread,
	findThread,
	latestAnalyses,
	latestAnalysis,
	listThreadMessages,
	listThreads,
	renameThread,
	saveAnalysis,
	softDeleteThread,
	touchThread,
	type ThreadAnalysis
} from './repository';

// 問題串（連續提問）：把針對同一件事連續抽的好幾筆串起來，整串一起讓 AI 分析。
// 成員就是 reading.thread_id；一筆紀錄最多在一個串裡，加進別的串＝搬過去（agent 判斷）。

const idParam = z.object({ id: z.uuid() });
const memberParam = z.object({ id: z.uuid(), readingId: z.uuid() });
const title = z.string().trim().min(1).max(100);

const createBody = z.object({
	title: title.optional(),
	readingIds: z.array(z.uuid()).max(MAX_THREAD_READINGS).default([])
});
const renameBody = z.object({ title });
// 多題解讀：這次一起看的用意（選填）。沒給＝沿用上一次分析的用意；給空字串＝清掉
const analyzeBody = z.object({ purpose: z.string().trim().max(300).optional() });
// 多題解讀：勾選的題目就是串的成員（沒勾的移出、新勾的加進來）
const membersBody = z.object({ readingIds: z.array(z.uuid()).min(1).max(MAX_THREAD_READINGS) });

const notFound = { code: 'NOT_FOUND', message: '找不到這個問題串' } as const;
const readingNotFound = { code: 'NOT_FOUND', message: '找不到這筆占卜紀錄' } as const;

/** 整串分析為什麼過期：members＝成員變了（加、移出、刪除）；note／afterword＝分析之後有人改了某一題的補充說明／後記 */
type StaleReason = 'members' | 'note' | 'afterword';

/** 分析之後有哪些變動。空陣列＝沒過期。改的時間只看現在的成員：移出去的那筆改了什麼，跟這份分析無關 */
function staleReasons(
	analysis: Pick<ThreadAnalysis, 'readingIds' | 'createdAt'>,
	members: { id: string; noteUpdatedAt: Date | null; afterwordUpdatedAt: Date | null }[]
): StaleReason[] {
	const analyzed = new Set(analysis.readingIds);
	const changedAfter = (at: Date | null) => at !== null && at > analysis.createdAt;
	const reasons: StaleReason[] = [];
	if (analyzed.size !== members.length || members.some((member) => !analyzed.has(member.id))) reasons.push('members');
	if (members.some((member) => changedAfter(member.noteUpdatedAt))) reasons.push('note');
	if (members.some((member) => changedAfter(member.afterwordUpdatedAt))) reasons.push('afterword');
	return reasons;
}

/** 分析過期：上面任何一種變動。過期只是標出來、可以重新分析，不會自動重跑（重跑扣額度，要本人決定） */
function isStale(...args: Parameters<typeof staleReasons>) {
	return staleReasons(...args).length > 0;
}

function analysisJson(analysis: ThreadAnalysis | null, members: Reading[]) {
	if (!analysis) return null;
	const reasons = staleReasons(analysis, members);
	return {
		id: analysis.id,
		content: analysis.content,
		purpose: analysis.purpose,
		createdAt: analysis.createdAt,
		readingIds: analysis.readingIds,
		stale: reasons.length > 0,
		// 過期的原因（前端照這個挑提示的文字）。舊前端只看 stale，多這個欄位不影響
		staleReasons: reasons
	};
}

// 跟 readings/routes.ts 同一個名字＝同一個桶：單筆跟問題串的 AI 請求合計
const aiRateLimit = rateLimit('ai', () => env.RATE_LIMIT_AI_PER_MIN);

export const threads = new Hono<{ Variables: AuthVariables }>()
	.use(requireUser)
	.get('/', async (c) => {
		const appUserId = c.get('appUser').id;
		const rows = await listThreads(appUserId);
		const ids = rows.map((thread) => thread.id);
		const [members, analyses] = await Promise.all([threadMembers(appUserId, ids), latestAnalyses(appUserId, ids)]);
		const items = rows.map((thread) => {
			const list = members.get(thread.id) ?? [];
			const analysis = analyses.get(thread.id);
			return {
				...thread,
				readingCount: list.length,
				firstReadingAt: list[0]?.createdAt ?? null,
				lastReadingAt: list.at(-1)?.createdAt ?? null,
				analysis: (!analysis ? 'none' : isStale(analysis, list) ? 'stale' : 'fresh') as
					| 'none'
					| 'fresh'
					| 'stale'
			};
		});
		return c.json({ items }, 200);
	})
	// 開新串，可以順便放進幾筆已存在的紀錄（事後整理）。沒給名字就用第一筆的問題
	.post('/', validate('json', createBody), async (c) => {
		const appUserId = c.get('appUser').id;
		const body = c.req.valid('json');
		const readingIds = [...new Set(body.readingIds)];
		const readings = await Promise.all(readingIds.map((id) => findReading(appUserId, id)));
		if (readings.some((reading) => !reading)) return c.json(readingNotFound, 404);
		const sorted = (readings as Reading[]).toSorted((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

		const thread = await createThread(appUserId, body.title ?? threadTitleFrom(sorted[0]));
		for (const reading of sorted) await setReadingThread(appUserId, reading.id, thread.id);
		return c.json(thread, 201);
	})
	.get('/:id', validate('param', idParam), async (c) => {
		const appUserId = c.get('appUser').id;
		const thread = await findThread(appUserId, c.req.valid('param').id);
		if (!thread) return c.json(notFound, 404);
		const [readings, analysis] = await Promise.all([
			listThreadReadings(appUserId, thread.id),
			latestAnalysis(appUserId, thread.id)
		]);
		return c.json({ ...thread, readings, analysis: analysisJson(analysis, readings) }, 200);
	})
	.patch('/:id', validate('param', idParam), validate('json', renameBody), async (c) => {
		const appUserId = c.get('appUser').id;
		const { id } = c.req.valid('param');
		if (!(await renameThread(appUserId, id, c.req.valid('json').title))) return c.json(notFound, 404);
		return c.json((await findThread(appUserId, id))!, 200);
	})
	// 刪串不刪紀錄：成員放回「不在任何串」
	.delete('/:id', validate('param', idParam), async (c) => {
		const appUserId = c.get('appUser').id;
		const { id } = c.req.valid('param');
		if (!(await findThread(appUserId, id))) return c.json(notFound, 404);
		await detachThreadReadings(appUserId, id);
		await softDeleteThread(appUserId, id);
		return c.body(null, 204);
	})
	// 把一筆已存在的紀錄加進串（在別的串就搬過來）
	.put('/:id/readings/:readingId', validate('param', memberParam), async (c) => {
		const appUserId = c.get('appUser').id;
		const { id, readingId } = c.req.valid('param');
		const [thread, reading] = await Promise.all([findThread(appUserId, id), findReading(appUserId, readingId)]);
		if (!thread) return c.json(notFound, 404);
		if (!reading) return c.json(readingNotFound, 404);
		if (reading.threadId !== id) {
			if ((await memberCount(appUserId, id)) >= MAX_THREAD_READINGS) return c.json(threadFullBody, 409);
			await setReadingThread(appUserId, readingId, id);
			await touchThread(appUserId, id);
		}
		return c.json(Object.assign(reading, { threadId: id }), 200);
	})
	.delete('/:id/readings/:readingId', validate('param', memberParam), async (c) => {
		const appUserId = c.get('appUser').id;
		const { id, readingId } = c.req.valid('param');
		const reading = await findReading(appUserId, readingId);
		if (!(await findThread(appUserId, id))) return c.json(notFound, 404);
		if (!reading || reading.threadId !== id) return c.json(readingNotFound, 404);
		await setReadingThread(appUserId, readingId, null);
		await touchThread(appUserId, id);
		return c.body(null, 204);
	})
	// 一次設定整個串的成員（多題解讀的勾選）：勾的放進來（在別的串就搬過來）、沒勾的移出（紀錄本身不動）
	.put('/:id/members', validate('param', idParam), validate('json', membersBody), async (c) => {
		const appUserId = c.get('appUser').id;
		const thread = await findThread(appUserId, c.req.valid('param').id);
		if (!thread) return c.json(notFound, 404);
		const wanted = [...new Set(c.req.valid('json').readingIds)];
		const found = await Promise.all(wanted.map((id) => findReading(appUserId, id)));
		if (found.some((reading) => !reading)) return c.json(readingNotFound, 404);

		const current = await listThreadReadings(appUserId, thread.id);
		const keep = new Set(wanted);
		for (const reading of current) if (!keep.has(reading.id)) await setReadingThread(appUserId, reading.id, null);
		for (const reading of found as Reading[]) {
			if (reading.threadId !== thread.id) await setReadingThread(appUserId, reading.id, thread.id);
		}
		await touchThread(appUserId, thread.id);
		const readings = await listThreadReadings(appUserId, thread.id);
		return c.json({ ...thread, readings }, 200);
	})
	// ---- 整串一起分析（SSE，格式同單筆解讀）。最新的分析沒過期就直接回存檔，過期或沒有才呼叫 AI ----
	.post('/:id/analyze', validate('param', idParam), validate('json', analyzeBody), aiRateLimit, requireAi, async (c) => {
		const appUserId = c.get('appUser').id;
		const thread = await findThread(appUserId, c.req.valid('param').id);
		if (!thread) return c.json(notFound, 404);
		const [readings, analysis] = await Promise.all([
			listThreadReadings(appUserId, thread.id),
			latestAnalysis(appUserId, thread.id)
		]);
		// 用意沒給就沿用上一次的；空字串＝清掉
		const asked = c.req.valid('json').purpose;
		const purpose = asked === undefined ? (analysis?.purpose ?? null) : asked || null;
		const fresh = analysis && !isStale(analysis, readings);
		// 成員沒變、用意也一樣：直接回存檔，不再花錢
		if (fresh && purpose === analysis.purpose) return replayAsSse(c, analysis.content);
		if (readings.length < 2) {
			return c.json({ code: 'THREAD_TOO_SHORT', message: '問題串至少要有兩筆紀錄，才能整串一起分析' }, 400);
		}
		const claim = await claimAiReply(c, thread.id);
		if (claim === 'limit') return c.json(dailyLimitBody, 429);
		if (claim === 'busy') return c.json(busyBody, 409);

		return streamAiReply(
			c,
			claim,
			{
				system: THREAD_SYSTEM,
				messages: threadAnalyzeMessages(thread.title, readings, purpose),
				maxTokens: THREAD_MAX_TOKENS.analyze
			},
			async (content) => {
				await saveAnalysis(appUserId, thread.id, {
					content,
					readingIds: readings.map((reading) => reading.id),
					purpose,
					readerId: THREAD_READER_ID
				});
			}
		);
	})
	/** 最新一次分析底下的追問（重新分析後從空白開始）。還沒分析過回空陣列。 */
	.get('/:id/messages', validate('param', idParam), async (c) => {
		const appUserId = c.get('appUser').id;
		const thread = await findThread(appUserId, c.req.valid('param').id);
		if (!thread) return c.json(notFound, 404);
		const analysis = await latestAnalysis(appUserId, thread.id);
		return c.json({ items: analysis ? await listThreadMessages(appUserId, analysis.id) : [] }, 200);
	})
	.post('/:id/messages', validate('param', idParam), validate('json', followUpBody), aiRateLimit, requireAi, async (c) => {
		const appUserId = c.get('appUser').id;
		const thread = await findThread(appUserId, c.req.valid('param').id);
		if (!thread) return c.json(notFound, 404);
		const analysis = await latestAnalysis(appUserId, thread.id);
		if (!analysis) return c.json({ code: 'ANALYZE_FIRST', message: '要先整串一起分析，才能追問' }, 400);
		const { content, retry } = c.req.valid('json');
		// 重試的規則同單筆追問（ai/follow-up.ts）：回答已經存好就回放，不用額度
		if (retry) {
			const action = retryAction(content, await listThreadMessages(appUserId, analysis.id));
			if (typeof action === 'object') return replayAsSse(c, action.replay);
		}
		const claim = await claimAiReply(c, thread.id);
		if (claim === 'limit') return c.json(dailyLimitBody, 429);
		if (claim === 'busy') return c.json(busyBody, 409);

		let members: Reading[];
		let history;
		try {
			const action = retry ? retryAction(content, await listThreadMessages(appUserId, analysis.id)) : 'ask';
			if (typeof action === 'object') {
				await releaseAiClaim(claim);
				return replayAsSse(c, action.replay);
			}
			if (action === 'ask') await addThreadMessage(appUserId, analysis.id, 'user', content);
			// 追問的對象是「那一次分析」：只帶分析當下的成員，前綴才固定、會命中 prompt cache
			const analyzed = new Set(analysis.readingIds);
			members = (await listThreadReadings(appUserId, thread.id)).filter((reading) => analyzed.has(reading.id));
			history = await listThreadMessages(appUserId, analysis.id);
		} catch (error) {
			await releaseAiClaim(claim);
			throw error;
		}

		const turns = history.map(({ role, content }) => ({ role, content }));
		return streamAiReply(
			c,
			claim,
			{
				system: THREAD_CHAT_SYSTEM,
				messages: threadChatMessages(thread.title, members, analysis, turns),
				maxTokens: THREAD_MAX_TOKENS.chat
			},
			async (content) => {
				await addThreadMessage(appUserId, analysis.id, 'assistant', content);
			}
		);
	});
