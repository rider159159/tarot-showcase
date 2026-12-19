import { cardIds } from '@tarot/content';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request, resetDatabase, signedInAs } from '../../test/helpers';
import { prisma } from '../db';
import type { AiRequest, AiStreamHandlers } from '../ai/claude';

// 問題串（連續提問）的驗收。Claude 換成假的（同 ai.test.ts）：照劇本吐字，記下收到的 prompt。

const fake = vi.hoisted(() => ({
	calls: [] as AiRequest[],
	reply: '整串來看，焦點從履歷收斂到 AI。'
}));

vi.mock('../ai/claude', async (importOriginal) => ({
	...(await importOriginal<typeof import('../ai/claude')>()),
	aiConfigured: true,
	streamReply: async (request: AiRequest, handlers: AiStreamHandlers) => {
		fake.calls.push(request);
		await handlers.onText(fake.reply);
		return fake.reply;
	}
}));

beforeEach(async () => {
	await resetDatabase();
	fake.calls.length = 0;
	fake.reply = '整串來看，焦點從履歷收斂到 AI。';
});

type ReadingJson = { id: string; threadId: string | null; question: string | null; cards: { cardId: string }[] };
type ThreadJson = {
	id: string;
	title: string;
	readings: ReadingJson[];
	analysis: { content: string; stale: boolean; readingIds: string[] } | null;
};

async function draw(cookie: string, body: Record<string, unknown> = {}) {
	const res = await request('/api/readings', { method: 'POST', cookie, body: { spreadType: 'three-card-time', ...body } });
	expect(res.status).toBe(201);
	return (await res.json()) as ReadingJson;
}
const getThread = async (cookie: string, id: string) =>
	(await (await request(`/api/threads/${id}`, { cookie })).json()) as ThreadJson;
const listThreads = async (cookie: string) =>
	((await (await request('/api/threads', { cookie })).json()) as { items: Record<string, unknown>[] }).items;

async function sseEvents(res: Response) {
	expect(res.headers.get('content-type')).toContain('text/event-stream');
	return (await res.text())
		.split('\n\n')
		.filter((chunk) => chunk.startsWith('data: '))
		.map((chunk) => JSON.parse(chunk.slice('data: '.length)) as Record<string, unknown>);
}
const analyze = (cookie: string, id: string) => request(`/api/threads/${id}/analyze`, { method: 'POST', cookie });

describe('問題串', () => {
	it('抽牌時「接續上一題」：前一筆沒有串就一起開一個新串，再接續就加進同一串', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const first = await draw(cookie, { question: '把我這學習經歷當作履歷' });
		expect(first.threadId).toBeNull();

		const second = await draw(cookie, { question: '強調自己使用 AI 的方式', continueFrom: first.id });
		expect(second.threadId).not.toBeNull();
		const third = await draw(cookie, { question: 'AI 懂我說甚麼寫履歷嗎', continueFrom: second.id });
		expect(third.threadId).toBe(second.threadId);

		const thread = await getThread(cookie, second.threadId!);
		// 串名取第一筆的問題；成員依時間舊的在前，第一筆也被放進來了
		expect(thread.title).toBe('把我這學習經歷當作履歷');
		expect(thread.readings.map((reading) => reading.id)).toEqual([first.id, second.id, third.id]);
		expect(thread.readings[0]!.threadId).toBe(thread.id);
		expect(thread.analysis).toBeNull();

		expect(await listThreads(cookie)).toMatchObject([{ id: thread.id, readingCount: 3, analysis: 'none' }]);

		// 也可以直接指定串；兩個一起給是 400、不存在的串是 404（而且不會多一筆沒進串的紀錄）
		expect((await draw(cookie, { threadId: thread.id })).threadId).toBe(thread.id);
		const bad = await request('/api/readings', {
			method: 'POST',
			cookie,
			body: { spreadType: 'single', threadId: thread.id, continueFrom: first.id }
		});
		expect(bad.status).toBe(400);
		const missing = await request('/api/readings', {
			method: 'POST',
			cookie,
			body: { spreadType: 'single', threadId: '0190f0e0-0000-7000-8000-000000000000' }
		});
		expect(missing.status).toBe(404);
		expect(await prisma.reading.count()).toBe(4);
	});

	it('事後整理：開串放進舊紀錄、加進來、移出去、刪串（紀錄留著）；別人的碰不到', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const a = await draw(cookie, { question: '第一題' });
		const b = await draw(cookie, { question: '第二題' });
		const c = await draw(cookie);

		const created = await request('/api/threads', { method: 'POST', cookie, body: { readingIds: [b.id, a.id] } });
		expect(created.status).toBe(201);
		const { id } = (await created.json()) as { id: string };
		expect((await getThread(cookie, id)).readings.map((reading) => reading.id)).toEqual([a.id, b.id]);

		expect((await request(`/api/threads/${id}/readings/${c.id}`, { method: 'PUT', cookie })).status).toBe(200);
		expect((await request(`/api/threads/${id}/readings/${a.id}`, { method: 'DELETE', cookie })).status).toBe(204);
		expect((await getThread(cookie, id)).readings.map((reading) => reading.id)).toEqual([b.id, c.id]);
		// 不在這個串裡的移不出去
		expect((await request(`/api/threads/${id}/readings/${a.id}`, { method: 'DELETE', cookie })).status).toBe(404);

		const renamed = await request(`/api/threads/${id}`, { method: 'PATCH', cookie, body: { title: '履歷那件事' } });
		expect(await renamed.json()).toMatchObject({ title: '履歷那件事' });

		const other = await signedInAs('friend@example.com');
		expect((await request(`/api/threads/${id}`, { cookie: other })).status).toBe(404);
		expect((await request(`/api/threads/${id}/readings/${a.id}`, { method: 'PUT', cookie: other })).status).toBe(404);
		expect(await listThreads(other)).toEqual([]);

		expect((await request(`/api/threads/${id}`, { method: 'DELETE', cookie })).status).toBe(204);
		expect((await request(`/api/threads/${id}`, { cookie })).status).toBe(404);
		expect(await listThreads(cookie)).toEqual([]);
		const back = (await (await request(`/api/readings/${b.id}`, { cookie })).json()) as ReadingJson;
		expect(back.threadId).toBeNull();
	});

	it('整串分析：依時間送每一筆＋單次解讀＋重複的牌；存檔、冪等；串裡多一筆就過期、可以重新分析', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const first = await draw(cookie, { question: '把我這學習經歷當作履歷' });
		const solo = await request(`/api/threads`, { method: 'POST', cookie, body: { readingIds: [first.id] } });
		const threadId = ((await solo.json()) as { id: string }).id;

		// 一筆不夠分析
		const short = await analyze(cookie, threadId);
		expect(short.status).toBe(400);
		expect(await short.json()).toMatchObject({ code: 'THREAD_TOO_SHORT' });

		// 第一筆先有單次解讀；第二筆刻意抽到跟第一筆同一張牌，看重複的牌有沒有算出來
		await sseEvents(await request(`/api/readings/${first.id}/interpret`, { method: 'POST', cookie }));
		const second = await draw(cookie, { question: '強調使用 AI 的方式', threadId });
		await prisma.readingCard.updateMany({
			where: { readingId: second.id, positionIndex: 0 },
			data: { cardId: first.cards[0]!.cardId, isReversed: true }
		});
		// 第二筆其他位置換成第一筆沒有的牌。留著隨機抽的牌，偶爾會又抽到第一筆的牌，
		// 重複的牌就不只上面那一張，下面「出現 2 次」的比對會失敗（2026-11-27 CI 抽到同一張，變成 3 次）
		const firstCardIds = new Set(first.cards.map((card) => card.cardId));
		const unused = cardIds.filter((id) => !firstCardIds.has(id));
		const rest = await prisma.readingCard.findMany({
			where: { readingId: second.id, positionIndex: { gt: 0 } },
			orderBy: { positionIndex: 'asc' }
		});
		for (const [index, card] of rest.entries()) {
			await prisma.readingCard.updateMany({
				where: { readingId: second.id, positionIndex: card.positionIndex },
				data: { cardId: unused[index]! }
			});
		}
		fake.calls.length = 0;

		expect(await sseEvents(await analyze(cookie, threadId))).toEqual([{ delta: fake.reply }, { done: true }]);
		const prompt = fake.calls[0]!.messages[0]!.content;
		expect(fake.calls[0]!.system).toContain('多次占卜放在一起看');
		expect(prompt.indexOf('把我這學習經歷當作履歷')).toBeLessThan(prompt.indexOf('強調使用 AI 的方式'));
		expect(prompt).toContain('═══ 第 2 次');
		expect(prompt).toContain('距離上一次');
		expect(prompt).toContain(`【這次的單次解讀】\n${fake.reply}`);
		expect(prompt).toContain('這張是使用者的感受牌');
		expect(prompt).toMatch(/【重複出現的牌】\n- .+：出現 2 次 —— 第 1 次「.+」.位、第 2 次「.+」逆位/);

		let thread = await getThread(cookie, threadId);
		expect(thread.analysis).toMatchObject({ content: fake.reply, stale: false, readingIds: [first.id, second.id] });
		expect(await listThreads(cookie)).toMatchObject([{ analysis: 'fresh' }]);

		// 沒過期：直接回存檔，不再花錢
		await sseEvents(await analyze(cookie, threadId));
		expect(fake.calls).toHaveLength(1);

		// 串裡多一筆：舊的分析標成過期，重新分析會多一列、新的變成現在的分析
		await draw(cookie, { question: 'AI 懂我說甚麼寫履歷嗎', continueFrom: second.id });
		thread = await getThread(cookie, threadId);
		expect(thread.analysis).toMatchObject({ stale: true });
		expect(await listThreads(cookie)).toMatchObject([{ readingCount: 3, analysis: 'stale' }]);

		fake.reply = '三次合起來看。';
		expect((await sseEvents(await analyze(cookie, threadId))).at(-1)).toEqual({ done: true });
		expect(fake.calls).toHaveLength(2);
		expect((await getThread(cookie, threadId)).analysis).toMatchObject({ content: '三次合起來看。', stale: false });
		expect(await prisma.threadAnalysis.count()).toBe(2);

		// 刪掉串裡一筆也算成員變了
		await request(`/api/readings/${second.id}`, { method: 'DELETE', cookie });
		expect((await getThread(cookie, threadId)).analysis).toMatchObject({ stale: true });
	});

	it('整串追問：要先分析；第一則是整串內容＋整串分析；問答存在那次分析底下；算進每日額度', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const first = await draw(cookie, { question: '第一題' });
		const { threadId } = await draw(cookie, { question: '第二題', continueFrom: first.id });
		const ask = (content: string) =>
			request(`/api/threads/${threadId}/messages`, { method: 'POST', cookie, body: { content } });

		const early = await ask('所以呢？');
		expect(early.status).toBe(400);
		expect(await early.json()).toMatchObject({ code: 'ANALYZE_FIRST' });

		await sseEvents(await analyze(cookie, threadId!));
		fake.reply = '先做最小的一步。';
		expect(await sseEvents(await ask('  所以呢？ '))).toEqual([{ delta: '先做最小的一步。' }, { done: true }]);
		const sent = fake.calls.at(-1)!;
		expect(sent.system).toContain('整串分析之後的追問');
		expect(sent.messages[0]!.content).toContain('【整串分析】\n整串來看');
		expect(sent.messages[0]!.content).toContain('第一題');
		expect(sent.messages.at(-1)).toEqual({ role: 'user', content: '所以呢？' });

		const messages = await (await request(`/api/threads/${threadId}/messages`, { cookie })).json();
		expect(messages).toMatchObject({ items: [{ role: 'user', content: '所以呢？' }, { role: 'assistant' }] });

		// 重試（規則同單筆追問，ai/follow-up.ts）：這一則已經有回答了，回放存檔、不呼叫 AI、問題不會多存一則
		const callsBefore = fake.calls.length;
		const retried = await request(`/api/threads/${threadId}/messages`, { method: 'POST', cookie, body: { content: '所以呢？', retry: true } });
		expect(await sseEvents(retried)).toEqual([{ delta: '先做最小的一步。' }, { done: true }]);
		expect(fake.calls).toHaveLength(callsBefore);
		const afterRetry = (await (await request(`/api/threads/${threadId}/messages`, { cookie })).json()) as { items: unknown[] };
		expect(afterRetry.items).toHaveLength(2);

		// 上限 5（vitest.config.ts）：已用 1 次分析＋1 次回答，再塞 3 次單筆的回答就到頂了
		const appUser = await prisma.appUser.findFirstOrThrow();
		await prisma.readingMessage.createMany({
			data: Array.from({ length: 3 }, () => ({ readingId: first.id, appUserId: appUser.id, role: 'assistant', content: '舊' }))
		});
		const limited = await ask('還有嗎？');
		expect(limited.status).toBe(429);
		expect(await limited.json()).toMatchObject({ code: 'AI_DAILY_LIMIT' });
		const single = await request(`/api/readings/${first.id}/interpret`, { method: 'POST', cookie });
		expect(single.status).toBe(429);
	});

	it('被後台關掉 AI 的人可以整理串，但不能分析', async () => {
		const cookie = await signedInAs('friend@example.com');
		await prisma.appUser.updateMany({ data: { aiDailyLimit: 0 } });
		const first = await draw(cookie);
		const { threadId } = await draw(cookie, { continueFrom: first.id });
		const res = await analyze(cookie, threadId!);
		expect(res.status).toBe(403);
		expect(await res.json()).toMatchObject({ code: 'AI_NOT_ALLOWED' });
		expect(fake.calls).toHaveLength(0);
	});
});

describe('多題解讀', () => {
	it('勾選的題目就是串的成員；用意放進 prompt、存下來；用意變了就重新分析，沒給就沿用', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const a = await draw(cookie, { question: '耳機 A 適合我嗎' });
		const b = await draw(cookie, { question: '耳機 B 適合我嗎', continueFrom: a.id });
		const c = await draw(cookie, { question: '耳機 C 適合我嗎', continueFrom: b.id });
		const other = await draw(cookie, { question: '別的事' });
		const threadId = b.threadId!;

		// 勾 A、C 和另一筆：B 移出、另一筆加進來
		const set = await request(`/api/threads/${threadId}/members`, {
			method: 'PUT',
			cookie,
			body: { readingIds: [a.id, c.id, other.id] }
		});
		expect(set.status).toBe(200);
		expect(((await set.json()) as ThreadJson).readings.map((reading) => reading.id)).toEqual([a.id, c.id, other.id]);
		expect(((await (await request(`/api/readings/${b.id}`, { cookie })).json()) as ReadingJson).threadId).toBeNull();
		// 勾回來
		await request(`/api/threads/${threadId}/members`, { method: 'PUT', cookie, body: { readingIds: [a.id, b.id, c.id] } });

		const run = (purpose?: string) =>
			request(`/api/threads/${threadId}/analyze`, { method: 'POST', cookie, body: purpose === undefined ? {} : { purpose } });

		await sseEvents(await run('三款耳機哪個最適合我'));
		expect(fake.calls[0]!.messages[0]!.content).toContain('【這次一起看的用意】三款耳機哪個最適合我');
		expect((await getThread(cookie, threadId)).analysis).toMatchObject({ purpose: '三款耳機哪個最適合我', stale: false });

		// 沒給用意：沿用、而且沒過期 → 回存檔
		await sseEvents(await run());
		expect(fake.calls).toHaveLength(1);
		// 用意換了 → 重新分析（算一次）
		await sseEvents(await run('哪個最耐用'));
		expect(fake.calls).toHaveLength(2);
		expect((await getThread(cookie, threadId)).analysis).toMatchObject({ purpose: '哪個最耐用' });
		// 空字串＝清掉用意
		await sseEvents(await run(''));
		expect(fake.calls[2]!.messages[0]!.content).not.toContain('這次一起看的用意');

		// 別人的紀錄塞不進來；太長的用意擋掉
		const stranger = await signedInAs('friend@example.com');
		const theirs = await draw(stranger);
		const bad = await request(`/api/threads/${threadId}/members`, { method: 'PUT', cookie, body: { readingIds: [a.id, theirs.id] } });
		expect(bad.status).toBe(404);
		expect((await run('意'.repeat(301))).status).toBe(400);
	});

	it('逐題補充說明：存在紀錄上、放進 prompt；分析之後改了說明就過期，一樣的內容不算改；別人的改不到', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const a = await draw(cookie, { question: '耳機 A 適合我嗎' });
		const b = await draw(cookie, { question: '耳機 B 適合我嗎', continueFrom: a.id });
		const threadId = b.threadId!;
		const setNote = (id: string, note: string | null, who = cookie) =>
			request(`/api/readings/${id}`, { method: 'PATCH', cookie: who, body: { note } });

		// 前後空白去掉；空字串＝清掉
		const saved = await setNote(a.id, '  7990 元，主要通勤用  ');
		expect(saved.status).toBe(200);
		expect(await saved.json()).toMatchObject({ id: a.id, note: '7990 元，主要通勤用' });
		expect(await (await setNote(b.id, '')).json()).toMatchObject({ note: null });

		await sseEvents(await analyze(cookie, threadId));
		const prompt = fake.calls[0]!.messages[0]!.content;
		expect(prompt).toContain('【使用者的問題】耳機 A 適合我嗎\n【使用者的補充說明】7990 元，主要通勤用');
		// 沒寫說明的那題不出現這一行
		expect(prompt.match(/【使用者的補充說明】/g)).toHaveLength(1);
		expect((await getThread(cookie, threadId)).analysis).toMatchObject({ stale: false });

		// 存一樣的內容：不算改，分析沒過期，再按一次回存檔
		await setNote(a.id, '7990 元，主要通勤用');
		expect((await getThread(cookie, threadId)).analysis).toMatchObject({ stale: false });
		await sseEvents(await analyze(cookie, threadId));
		expect(fake.calls).toHaveLength(1);

		// 改了說明 → 過期（列表也是），重新分析會帶新的說明
		await setNote(b.id, '9490 元，想要降噪');
		expect((await getThread(cookie, threadId)).analysis).toMatchObject({ stale: true });
		expect(await listThreads(cookie)).toMatchObject([{ analysis: 'stale' }]);
		await sseEvents(await analyze(cookie, threadId));
		expect(fake.calls).toHaveLength(2);
		expect(fake.calls[1]!.messages[0]!.content).toContain('【使用者的補充說明】9490 元，想要降噪');

		// 單題解讀也帶得到
		await sseEvents(await request(`/api/readings/${a.id}/interpret`, { method: 'POST', cookie }));
		expect(fake.calls[2]!.messages[0]!.content).toContain('【使用者的補充說明】7990 元，主要通勤用');

		// 別人的紀錄改不到；太長擋掉
		const stranger = await signedInAs('friend@example.com');
		expect((await setNote(a.id, '偷改', stranger)).status).toBe(404);
		expect((await setNote(a.id, '字'.repeat(501))).status).toBe(400);
	});
});
