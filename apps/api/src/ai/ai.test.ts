import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request, resetDatabase, signedInAs, signedInWithGoogle } from '../../test/helpers';
import { prisma } from '../db';
import type { AiRequest, AiStreamHandlers } from './claude';

// 第二版 M1（解讀）、M3（追問）的驗收。Claude 換成假的：照劇本吐字，記下收到的 prompt。

const fake = vi.hoisted(() => ({
	calls: [] as AiRequest[],
	script: async (_request: AiRequest, handlers: AiStreamHandlers): Promise<string> => {
		await handlers.onText('第一段，');
		await handlers.onText('第二段。');
		return '第一段，第二段。';
	}
}));

vi.mock('./claude', async (importOriginal) => ({
	...(await importOriginal<typeof import('./claude')>()),
	aiConfigured: true,
	streamReply: (request: AiRequest, handlers: AiStreamHandlers) => {
		fake.calls.push(request);
		return fake.script(request, handlers);
	}
}));

const defaultScript = fake.script;

beforeEach(async () => {
	await resetDatabase();
	fake.calls.length = 0;
	fake.script = defaultScript;
});

/** 把 SSE 回應拆成一個個 event（每個都是 `data: {JSON}`）。 */
async function sseEvents(res: Response) {
	expect(res.headers.get('content-type')).toContain('text/event-stream');
	return (await res.text())
		.split('\n\n')
		.filter((chunk) => chunk.startsWith('data: '))
		.map((chunk) => JSON.parse(chunk.slice('data: '.length)) as Record<string, unknown>);
}

async function drawReading(cookie: string, question = '這份工作該接嗎？') {
	const res = await request('/api/readings', { method: 'POST', cookie, body: { spreadType: 'three-card-time', question } });
	return (await res.json()) as { id: string };
}

type MessagesJson = { items: { role: string; content: string }[] };
const listMessagesOf = async (cookie: string, id: string) =>
	(await (await request(`/api/readings/${id}/messages`, { cookie })).json()) as MessagesJson;

const interpret = (cookie: string, id: string) => request(`/api/readings/${id}/interpret`, { method: 'POST', cookie });
const ask = (cookie: string, id: string, content: string) =>
	request(`/api/readings/${id}/messages`, { method: 'POST', cookie, body: { content } });

describe('AI 解讀與追問', () => {
	it('登入的人都能用 AI；後台把上限設成 0 的人不能用，/api/me 告訴前端要不要顯示按鈕', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const blocked = await signedInAs('friend@example.com');
		await prisma.appUser.updateMany({ where: { user: { email: 'friend@example.com' } }, data: { aiDailyLimit: 0 } });

		expect(await (await request('/api/me', { cookie })).json()).toMatchObject({
			ai: true,
			isAdmin: false,
			aiUsage: { used: 0, limit: 5 }
		});
		expect(await (await request('/api/me', { cookie: blocked })).json()).toMatchObject({ ai: false });

		const reading = await drawReading(blocked);
		const res = await interpret(blocked, reading.id);
		expect(res.status).toBe(403);
		expect(await res.json()).toMatchObject({ code: 'AI_NOT_ALLOWED' });
		expect(fake.calls).toHaveLength(0);
	});

	it('解讀：邊生成邊送、存進紀錄；第二次直接回存檔，不再花錢', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const reading = await drawReading(cookie);

		expect(await sseEvents(await interpret(cookie, reading.id))).toEqual([
			{ delta: '第一段，' },
			{ delta: '第二段。' },
			{ done: true }
		]);
		// prompt 帶了問題、牌陣、每張牌；感受牌有標註
		const prompt = fake.calls[0]!.messages[0]!.content;
		expect(prompt).toContain('【使用者的問題】這份工作該接嗎？');
		expect(prompt).toContain('【牌陣】三張牌 — 時間流');
		expect(prompt).toContain('這張是使用者的感受牌');

		// 存檔了：單筆、列表都帶 interpretation
		const saved = await (await request(`/api/readings/${reading.id}`, { cookie })).json();
		expect(saved).toMatchObject({ interpretation: '第一段，第二段。' });
		const row = await prisma.reading.findUniqueOrThrow({ where: { id: reading.id } });
		expect(row).toMatchObject({ readerId: 'default-warm' });
		expect(row.interpretedAt).not.toBeNull();

		// 冪等
		expect(await sseEvents(await interpret(cookie, reading.id))).toEqual([{ delta: '第一段，第二段。' }, { done: true }]);
		expect(fake.calls).toHaveLength(1);
	});

	it('追問：要先解讀；問題與回答都存起來，送給 AI 的第一則是牌陣＋完整解讀', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const reading = await drawReading(cookie);

		const early = await ask(cookie, reading.id, '那我該怎麼做？');
		expect(early.status).toBe(400);
		expect(await early.json()).toMatchObject({ code: 'INTERPRET_FIRST' });

		await sseEvents(await interpret(cookie, reading.id));
		fake.script = async (_request, handlers) => {
			await handlers.onText('先休息。');
			return '先休息。';
		};
		expect(await sseEvents(await ask(cookie, reading.id, '  那我該怎麼做？ '))).toEqual([{ delta: '先休息。' }, { done: true }]);

		const sent = fake.calls[1]!;
		expect(sent.messages[0]).toMatchObject({ role: 'user' });
		expect(sent.messages[0]!.content).toContain('【本次的完整解讀】\n第一段，第二段。');
		expect(sent.messages.at(-1)).toEqual({ role: 'user', content: '那我該怎麼做？' });

		const { items } = await listMessagesOf(cookie, reading.id);
		expect(items.map((item) => [item.role, item.content])).toEqual([
			['user', '那我該怎麼做？'],
			['assistant', '先休息。']
		]);

		// 太長的問題擋在入口
		expect((await ask(cookie, reading.id, '問'.repeat(1001))).status).toBe(400);
	});

	it('AI 失敗：串流送 error，解讀不存；追問的問題留著', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const reading = await drawReading(cookie);
		const { AiError } = await import('./claude');

		fake.script = async (_request, handlers) => {
			await handlers.onText('寫到一半');
			throw new AiError('AI_UNAVAILABLE', 'boom');
		};
		const events = await sseEvents(await interpret(cookie, reading.id));
		expect(events.at(-1)).toMatchObject({ code: 'AI_UNAVAILABLE' });
		expect((await prisma.reading.findUniqueOrThrow({ where: { id: reading.id } })).interpretation).toBeNull();

		// 失敗過也能重試；鎖有放掉
		fake.script = defaultScript;
		expect((await sseEvents(await interpret(cookie, reading.id))).at(-1)).toEqual({ done: true });

		fake.script = async () => {
			throw new AiError('AI_REFUSED', 'no');
		};
		expect((await sseEvents(await ask(cookie, reading.id, '還有呢？'))).at(-1)).toMatchObject({ code: 'AI_REFUSED' });
		const { items } = await listMessagesOf(cookie, reading.id);
		expect(items.map((item) => item.role)).toEqual(['user']);
	});

	it('追問失敗後重試：同一個問題不再存一次；回答其實已經存好就回放；問題根本沒送到就當新的問題', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const reading = await drawReading(cookie);
		const { AiError } = await import('./claude');
		await sseEvents(await interpret(cookie, reading.id));
		const retry = (content: string) =>
			request(`/api/readings/${reading.id}/messages`, { method: 'POST', cookie, body: { content, retry: true } });
		const stored = async () => (await listMessagesOf(cookie, reading.id)).items.map((item) => [item.role, item.content]);

		// AI 失敗：問題留著、沒有回答
		fake.script = async () => {
			throw new AiError('AI_UNAVAILABLE', 'boom');
		};
		expect((await sseEvents(await ask(cookie, reading.id, '還有呢？'))).at(-1)).toMatchObject({ code: 'AI_UNAVAILABLE' });
		expect(await stored()).toEqual([['user', '還有呢？']]);

		// 重試：回答接在原本那一則問題後面，問題沒有變成兩則；送給 AI 的也只有一則
		fake.script = async (_request, handlers) => {
			await handlers.onText('慢慢來。');
			return '慢慢來。';
		};
		expect(await sseEvents(await retry('還有呢？'))).toEqual([{ delta: '慢慢來。' }, { done: true }]);
		expect(await stored()).toEqual([
			['user', '還有呢？'],
			['assistant', '慢慢來。']
		]);
		expect(fake.calls.at(-1)!.messages.filter((turn) => turn.content === '還有呢？')).toHaveLength(1);

		// 回答其實已經存好了（瀏覽器中途斷線，後端照樣寫完）：再按重試只是回放，不呼叫 AI、不花額度
		const callsBefore = fake.calls.length;
		const usedBefore = ((await (await request('/api/me', { cookie })).json()) as { aiUsage: { used: number } }).aiUsage.used;
		expect(await sseEvents(await retry('還有呢？'))).toEqual([{ delta: '慢慢來。' }, { done: true }]);
		expect(fake.calls).toHaveLength(callsBefore);
		expect(await (await request('/api/me', { cookie })).json()).toMatchObject({ aiUsage: { used: usedBefore } });

		// 問題根本沒送到（紀錄裡沒有這一則）：重試就當成新的問題，存起來再回答
		expect((await sseEvents(await retry('那下一步呢？'))).at(-1)).toEqual({ done: true });
		expect(await stored()).toEqual([
			['user', '還有呢？'],
			['assistant', '慢慢來。'],
			['user', '那下一步呢？'],
			['assistant', '慢慢來。']
		]);

		// 沒帶 retry 的同一句話就是又問一次（使用者自己要問兩次），照常存
		expect((await sseEvents(await ask(cookie, reading.id, '那下一步呢？'))).at(-1)).toEqual({ done: true });
		expect((await stored()).filter(([role]) => role === 'user')).toHaveLength(3);
	});

	it('模型中途換手時送 reset，存的是換手之後的完整文字', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const reading = await drawReading(cookie);
		fake.script = async (_request, handlers) => {
			await handlers.onText('被擋下的半句');
			await handlers.onReset();
			await handlers.onText('重來的解讀');
			return '重來的解讀';
		};
		expect(await sseEvents(await interpret(cookie, reading.id))).toEqual([
			{ delta: '被擋下的半句' },
			{ reset: true },
			{ delta: '重來的解讀' },
			{ done: true }
		]);
		expect((await prisma.reading.findUniqueOrThrow({ where: { id: reading.id } })).interpretation).toBe('重來的解讀');
	});

	it('今天（台北時間）的回覆數到上限就 429；別人的、刪掉的紀錄碰不到', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const reading = await drawReading(cookie);
		const appUser = await prisma.appUser.findFirstOrThrow();
		// 上限 5（vitest.config.ts）：先塞 5 則今天的 AI 回答
		await prisma.readingMessage.createMany({
			data: Array.from({ length: 5 }, () => ({ readingId: reading.id, appUserId: appUser.id, role: 'assistant', content: '舊回答' }))
		});
		const limited = await interpret(cookie, reading.id);
		expect(limited.status).toBe(429);
		expect(await limited.json()).toMatchObject({ code: 'AI_DAILY_LIMIT' });

		// 昨天（台北時間）的不算
		const { taipeiDayStart } = await import('./quota');
		await prisma.readingMessage.updateMany({ data: { createdAt: new Date(taipeiDayStart().getTime() - 1000) } });
		expect((await sseEvents(await interpret(cookie, reading.id))).at(-1)).toEqual({ done: true });

		// 別人看不到你的追問；刪掉紀錄後自己也看不到
		const other = await signedInAs('friend@example.com');
		expect((await request(`/api/readings/${reading.id}/messages`, { cookie: other })).status).toBe(404);
		await request(`/api/readings/${reading.id}`, { method: 'DELETE', cookie });
		expect((await request(`/api/readings/${reading.id}/messages`, { cookie })).status).toBe(404);
		expect((await interpret(cookie, reading.id)).status).toBe(404);
	});
});

describe('每日額度的預扣（同時送很多請求）', () => {
	/** 讓假的 AI 卡在半路，等 open() 才說完：模擬「好幾個回覆同時在跑」。 */
	function gate() {
		let open!: () => void;
		const opened = new Promise<void>((resolve) => (open = resolve));
		fake.script = async (_request, handlers) => {
			await handlers.onText('想一下…');
			await opened;
			return '想好了。';
		};
		return open;
	}

	it('同時對 12 筆不同紀錄按解讀，只有額度內的 5 個會開始，跑完預扣都清掉', async () => {
		const cookie = await signedInAs('allowed@example.com');
		// 一筆一筆建，同一筆紀錄的鎖才不會把它們變成 409；12 個超過資料庫連線池的 10 條
		const readings = [];
		for (let i = 0; i < 12; i++) readings.push(await drawReading(cookie, `第 ${i} 題`));

		const open = gate();
		const responses = await Promise.all(readings.map((reading) => interpret(cookie, reading.id)));
		const statuses = responses.map((res) => res.status).sort();
		expect(statuses).toEqual([...Array(5).fill(200), ...Array(7).fill(429)]);
		// 跑到一半的也算進今天的用量
		expect(await (await request('/api/me', { cookie })).json()).toMatchObject({ aiUsage: { used: 5, limit: 5 } });

		open();
		for (const res of responses.filter((res) => res.status === 200)) {
			expect((await sseEvents(res)).at(-1)).toEqual({ done: true });
		}
		expect(fake.calls).toHaveLength(5);
		expect(await prisma.aiUsageHold.count()).toBe(0);
		expect(await prisma.reading.count({ where: { interpretation: { not: null } } })).toBe(5);
		expect(await (await request('/api/me', { cookie })).json()).toMatchObject({ aiUsage: { used: 5, limit: 5 } });
	});

	it('AI 失敗就退回額度；部署砍掉留下的預扣過期後不算', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const reading = await drawReading(cookie);
		const appUser = await prisma.appUser.findFirstOrThrow();
		const { AiError } = await import('./claude');
		const { AI_HOLD_TTL_MS } = await import('./quota');

		// 先用掉 4 次，剩最後 1 次
		await prisma.readingMessage.createMany({
			data: Array.from({ length: 4 }, () => ({ readingId: reading.id, appUserId: appUser.id, role: 'assistant', content: '舊回答' }))
		});
		fake.script = async () => {
			throw new AiError('AI_UNAVAILABLE', 'boom');
		};
		expect((await sseEvents(await interpret(cookie, reading.id))).at(-1)).toMatchObject({ code: 'AI_UNAVAILABLE' });
		expect(await prisma.aiUsageHold.count()).toBe(0);
		expect(await (await request('/api/me', { cookie })).json()).toMatchObject({ aiUsage: { used: 4 } });

		// 跑到一半被砍的預扣：還沒過期就佔著最後 1 次
		const hold = await prisma.aiUsageHold.create({ data: { appUserId: appUser.id } });
		expect((await interpret(cookie, reading.id)).status).toBe(429);
		// 過期了（今天之內）就不算
		await prisma.aiUsageHold.update({ where: { id: hold.id }, data: { createdAt: new Date(Date.now() - AI_HOLD_TTL_MS - 1000) } });
		fake.script = defaultScript;
		expect((await sseEvents(await interpret(cookie, reading.id))).at(-1)).toEqual({ done: true });
	});

	it('關機：來不及寫完的回覆，預扣退回、額度不被佔住；關機中不再開新的 AI 回覆', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const reading = await drawReading(cookie);
		const other = await drawReading(cookie, '另一題');
		const { drainAiReplies, resetDrainingForTest } = await import('./stream');
		const open = gate();
		const res = await interpret(cookie, reading.id);
		expect(res.status).toBe(200);
		expect(await prisma.aiUsageHold.count()).toBe(1);

		try {
			// 等了 100 毫秒還沒寫完：算一個來不及的，預扣退回
			expect(await drainAiReplies(100)).toBe(1);
			expect(await prisma.aiUsageHold.count()).toBe(0);
			expect(await (await request('/api/me', { cookie })).json()).toMatchObject({ aiUsage: { used: 0 } });
			// 關機中：新的 AI 請求直接請人稍後再試，不呼叫 AI
			const blocked = await interpret(cookie, other.id);
			expect(blocked.status).toBe(503);
			expect(await blocked.json()).toMatchObject({ code: 'AI_UNAVAILABLE' });
			expect(fake.calls).toHaveLength(1);
		} finally {
			resetDrainingForTest();
			open();
		}
		// 程序還沒被砍掉的話，那個回覆照樣寫完、存檔（預扣已經退過，不會再退一次出錯）
		expect((await sseEvents(res)).at(-1)).toEqual({ done: true });
		expect((await prisma.reading.findUniqueOrThrow({ where: { id: reading.id } })).interpretation).toBe('想好了。');
	});

	it('關機：等得到的回覆就等它寫完，一個都不砍', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const reading = await drawReading(cookie);
		const { drainAiReplies, resetDrainingForTest } = await import('./stream');
		const open = gate();
		const res = await interpret(cookie, reading.id);
		// 瀏覽器照常在收字
		const events = sseEvents(res);

		try {
			const drained = drainAiReplies(5_000);
			open();
			expect(await drained).toBe(0);
		} finally {
			resetDrainingForTest();
		}
		expect((await events).at(-1)).toEqual({ done: true });
		expect((await prisma.reading.findUniqueOrThrow({ where: { id: reading.id } })).interpretation).toBe('想好了。');
	});

});
