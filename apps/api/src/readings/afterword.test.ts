import { beforeEach, describe, expect, it, vi } from 'vitest';
import { request, resetDatabase, signedInAs } from '../../test/helpers';
import { AFTERWORD_NOTE } from '../ai/prompts';
import type { AiRequest, AiStreamHandlers } from '../ai/claude';

// 後記（GLOSSARY.md「後記」、抽牌流程規劃（未公開）「後記」）的驗收：問卜者事後補寫的「後來怎麼樣」。
// 整串分析讀後記、單筆解讀不讀；後記改了，存起來的整串分析就過期（不自動重跑）。
// Claude 換成假的（同 threads.test.ts）：照劇本吐字，記下收到的 prompt。

const fake = vi.hoisted(() => ({
	calls: [] as AiRequest[],
	reply: '整串來看，事情在慢慢往前走。'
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
});

type ReadingJson = {
	id: string;
	threadId: string | null;
	note: string | null;
	afterword: string | null;
	afterwordUpdatedAt: string | null;
};
type AnalysisJson = { stale: boolean; staleReasons: string[] } | null;

const PROMPT_LABEL = '【後記（問卜者在這次占卜之後補寫的發展）】';

async function draw(cookie: string, body: Record<string, unknown> = {}) {
	const res = await request('/api/readings', { method: 'POST', cookie, body: { spreadType: 'three-card-time', ...body } });
	expect(res.status).toBe(201);
	return (await res.json()) as ReadingJson;
}
const setAfterword = (cookie: string, id: string, afterword: unknown) =>
	request(`/api/readings/${id}/afterword`, { method: 'PUT', cookie, body: { afterword } });
const getReading = async (cookie: string, id: string) =>
	(await (await request(`/api/readings/${id}`, { cookie })).json()) as ReadingJson;
const analysisOf = async (cookie: string, threadId: string) =>
	((await (await request(`/api/threads/${threadId}`, { cookie })).json()) as { analysis: AnalysisJson }).analysis;
const listAnalysis = async (cookie: string) =>
	((await (await request('/api/threads', { cookie })).json()) as { items: { analysis: string }[] }).items.map((item) => item.analysis);

/** 打 SSE 的端點、把整個回應讀完（後端在串流結束時存檔） */
async function runSse(res: Response) {
	expect(res.headers.get('content-type')).toContain('text/event-stream');
	return res.text();
}
const analyze = async (cookie: string, threadId: string) =>
	runSse(await request(`/api/threads/${threadId}/analyze`, { method: 'POST', cookie }));
/** 最後一次送給 AI 的完整內容（system＋所有訊息），拿來找後記有沒有混進去 */
const lastPrompt = () => JSON.stringify(fake.calls.at(-1));

describe('後記', () => {
	it('寫、改、清空：存在紀錄上，單筆與列表都看得到；一樣的內容不算改；跟補充說明互不影響', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const reading = await draw(cookie, { question: '他會回來找我嗎' });
		expect(reading).toMatchObject({ afterword: null, afterwordUpdatedAt: null });

		// 前後空白去掉，回整筆紀錄
		const saved = await setAfterword(cookie, reading.id, '  三個月後他真的傳訊息來了\n我們約了喝咖啡  ');
		expect(saved.status).toBe(200);
		const first = (await saved.json()) as ReadingJson;
		expect(first).toMatchObject({ id: reading.id, afterword: '三個月後他真的傳訊息來了\n我們約了喝咖啡', note: null });
		expect(first.afterwordUpdatedAt).not.toBeNull();
		expect(await getReading(cookie, reading.id)).toMatchObject({ afterword: first.afterword });
		const list = (await (await request('/api/readings', { cookie })).json()) as { items: ReadingJson[] };
		expect(list.items[0]).toMatchObject({ id: reading.id, afterword: first.afterword });

		// 存一樣的內容：不算改，時間不動
		const same = (await (await setAfterword(cookie, reading.id, '三個月後他真的傳訊息來了\n我們約了喝咖啡')).json()) as ReadingJson;
		expect(same.afterwordUpdatedAt).toBe(first.afterwordUpdatedAt);

		// 改
		const edited = (await (await setAfterword(cookie, reading.id, '後來又沒聯絡了')).json()) as ReadingJson;
		expect(edited.afterword).toBe('後來又沒聯絡了');
		expect(new Date(edited.afterwordUpdatedAt!).getTime()).toBeGreaterThan(new Date(first.afterwordUpdatedAt!).getTime());

		// 補充說明跟後記是兩個欄位：改補充說明不動後記，反過來也一樣
		await request(`/api/readings/${reading.id}`, { method: 'PATCH', cookie, body: { note: '分手半年' } });
		expect(await getReading(cookie, reading.id)).toMatchObject({ note: '分手半年', afterword: '後來又沒聯絡了' });

		// 清空＝刪掉後記：空字串、只有空白、null 都一樣；刪掉也算改過（時間會更新）
		const cleared = (await (await setAfterword(cookie, reading.id, '   ')).json()) as ReadingJson;
		expect(cleared).toMatchObject({ afterword: null, note: '分手半年' });
		expect(cleared.afterwordUpdatedAt).not.toBeNull();
		expect((await setAfterword(cookie, reading.id, '再寫一次')).status).toBe(200);
		expect(await (await setAfterword(cookie, reading.id, null)).json()).toMatchObject({ afterword: null });
		expect(await (await setAfterword(cookie, reading.id, '')).json()).toMatchObject({ afterword: null });
	});

	it('別人的、不存在的、刪掉的紀錄寫不了（404）；超過 1000 字、少了欄位擋掉（400）', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const reading = await draw(cookie);
		const stranger = await signedInAs('friend@example.com');

		const theirs = await setAfterword(stranger, reading.id, '偷寫');
		expect(theirs.status).toBe(404);
		expect(await theirs.json()).toMatchObject({ code: 'NOT_FOUND' });
		expect((await getReading(cookie, reading.id)).afterword).toBeNull();
		expect((await setAfterword(cookie, '0190f0e0-0000-7000-8000-000000000000', '不存在')).status).toBe(404);
		expect((await setAfterword(cookie, 'not-a-uuid', '壞掉的 id')).status).toBe(400);

		// 上限 1000 字（前後空白不算）
		expect((await setAfterword(cookie, reading.id, '字'.repeat(1000))).status).toBe(200);
		expect((await setAfterword(cookie, reading.id, ` ${'字'.repeat(1000)} `)).status).toBe(200);
		const tooLong = await setAfterword(cookie, reading.id, '字'.repeat(1001));
		expect(tooLong.status).toBe(400);
		expect(await tooLong.json()).toMatchObject({ code: 'INVALID_REQUEST' });
		// 沒帶 afterword（例如只送補充說明）不算清空，直接擋掉；型別不對也擋
		expect((await request(`/api/readings/${reading.id}/afterword`, { method: 'PUT', cookie, body: {} })).status).toBe(400);
		expect((await setAfterword(cookie, reading.id, 123)).status).toBe(400);
		expect((await getReading(cookie, reading.id)).afterword).toBe('字'.repeat(1000));

		expect((await request(`/api/readings/${reading.id}`, { method: 'DELETE', cookie })).status).toBe(204);
		expect((await setAfterword(cookie, reading.id, '刪掉之後')).status).toBe(404);
	});

	it('整串分析：prompt 帶每筆的後記、標明是事後補寫的；新增、修改、清掉後記都讓分析過期（不自動重跑），沒改不會', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const a = await draw(cookie, { question: '要不要接這份工作' });
		const b = await draw(cookie, { question: '接了之後要注意什麼', continueFrom: a.id });
		const other = await draw(cookie, { question: '別的事' });
		const threadId = b.threadId!;

		// 分析之前就寫好的後記：放進 prompt，分析之後不算過期
		await setAfterword(cookie, a.id, '接了，第一個月很忙');
		await analyze(cookie, threadId);
		expect(fake.calls).toHaveLength(1);
		let prompt = fake.calls[0]!.messages[0]!.content;
		expect(prompt).toContain(AFTERWORD_NOTE);
		expect(prompt).toContain(`${PROMPT_LABEL}\n接了，第一個月很忙`);
		// 後記在那一次的段落裡，排在第 2 次之前；沒寫後記的那筆不出現這一行
		expect(prompt.indexOf('接了，第一個月很忙')).toBeLessThan(prompt.indexOf('═══ 第 2 次'));
		expect(prompt.split(PROMPT_LABEL)).toHaveLength(2);
		expect(await analysisOf(cookie, threadId)).toMatchObject({ stale: false, staleReasons: [] });
		expect(await listAnalysis(cookie)).toEqual(['fresh']);

		// 沒改：存一樣的內容、改串外那筆的後記，都不算過期；再按一次回存檔、不花錢
		await setAfterword(cookie, a.id, ' 接了，第一個月很忙 ');
		await setAfterword(cookie, other.id, '跟這串無關');
		expect(await analysisOf(cookie, threadId)).toMatchObject({ stale: false, staleReasons: [] });
		await analyze(cookie, threadId);
		expect(fake.calls).toHaveLength(1);

		// 修改 → 過期（單一個串與列表都是）；不會自己重跑，按了才重新分析，帶的是新的後記
		await setAfterword(cookie, a.id, '接了，第二個月開始上手');
		expect(await analysisOf(cookie, threadId)).toMatchObject({ stale: true, staleReasons: ['afterword'] });
		expect(await listAnalysis(cookie)).toEqual(['stale']);
		expect(fake.calls).toHaveLength(1);
		await analyze(cookie, threadId);
		expect(fake.calls).toHaveLength(2);
		prompt = fake.calls[1]!.messages[0]!.content;
		expect(prompt).toContain(`${PROMPT_LABEL}\n接了，第二個月開始上手`);
		expect(prompt).not.toContain('第一個月很忙');
		expect(await analysisOf(cookie, threadId)).toMatchObject({ stale: false });

		// 新增（另一筆第一次寫）→ 過期
		await setAfterword(cookie, b.id, '主管人很好');
		expect(await analysisOf(cookie, threadId)).toMatchObject({ stale: true, staleReasons: ['afterword'] });
		await analyze(cookie, threadId);
		expect(fake.calls[2]!.messages[0]!.content.split(PROMPT_LABEL)).toHaveLength(3);

		// 清掉 → 過期；重新分析就不帶那段了
		await setAfterword(cookie, b.id, '');
		expect(await analysisOf(cookie, threadId)).toMatchObject({ stale: true, staleReasons: ['afterword'] });
		expect(await listAnalysis(cookie)).toEqual(['stale']);
		await analyze(cookie, threadId);
		prompt = fake.calls[3]!.messages[0]!.content;
		expect(prompt).not.toContain('主管人很好');
		expect(prompt.split(PROMPT_LABEL)).toHaveLength(2);

		// 跟原本的過期原因並存：串裡多一筆、又改了後記
		await draw(cookie, { question: '要不要轉正', continueFrom: b.id });
		await setAfterword(cookie, a.id, '做滿三個月了');
		expect(await analysisOf(cookie, threadId)).toMatchObject({ stale: true, staleReasons: ['members', 'afterword'] });
	});

	it('單筆解讀、單筆追問的 prompt 沒有後記；整串追問有', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const reading = await draw(cookie, { question: '這次搬家順利嗎' });
		await setAfterword(cookie, reading.id, '搬完才發現樓上很吵');
		// 補充說明照舊會進單筆解讀（對照組：證明 prompt 真的讀了這筆紀錄的欄位）
		await request(`/api/readings/${reading.id}`, { method: 'PATCH', cookie, body: { note: '預算兩萬' } });

		await runSse(await request(`/api/readings/${reading.id}/interpret`, { method: 'POST', cookie }));
		expect(fake.calls).toHaveLength(1);
		expect(lastPrompt()).toContain('預算兩萬');
		expect(lastPrompt()).not.toContain('樓上很吵');
		expect(lastPrompt()).not.toContain('後記');

		await runSse(await request(`/api/readings/${reading.id}/messages`, { method: 'POST', cookie, body: { content: '那接下來呢？' } }));
		expect(fake.calls).toHaveLength(2);
		expect(lastPrompt()).toContain('那接下來呢？');
		expect(lastPrompt()).not.toContain('樓上很吵');
		expect(lastPrompt()).not.toContain('後記');

		// 同一筆放進問題串：整串分析與整串追問都帶得到
		const next = await draw(cookie, { question: '要不要再搬一次', continueFrom: reading.id });
		await analyze(cookie, next.threadId!);
		expect(fake.calls[2]!.messages[0]!.content).toContain(`${PROMPT_LABEL}\n搬完才發現樓上很吵`);
		await runSse(
			await request(`/api/threads/${next.threadId}/messages`, { method: 'POST', cookie, body: { content: '所以呢？' } })
		);
		expect(fake.calls).toHaveLength(4);
		expect(fake.calls[3]!.messages[0]!.content).toContain(`${PROMPT_LABEL}\n搬完才發現樓上很吵`);
	});
});
