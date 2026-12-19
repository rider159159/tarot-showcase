import { draw, getCard, getSpread, type SpreadKey } from '@tarot/content';
import { beforeEach, describe, expect, it } from 'vitest';
import { request, resetDatabase, signedInAs } from '../../test/helpers';
import { prisma } from '../db';
import type { Reading } from './repository';

// 第 3 段的驗收：抽牌與紀錄的四支 API。流程照舊站 —— 按下抽牌就是一筆紀錄，後端抽、後端存。

type ReadingJson = Omit<Reading, 'createdAt'> & { createdAt: string };

beforeEach(resetDatabase);

async function drawReading(cookie: string, spreadType: SpreadKey, question?: string) {
	const res = await request('/api/readings', { method: 'POST', cookie, body: { spreadType, question } });
	expect(res.status).toBe(201);
	return (await res.json()) as ReadingJson;
}

async function listReadings(cookie: string, query = '') {
	const res = await request(`/api/readings${query}`, { cookie });
	expect(res.status).toBe(200);
	return (await res.json()) as { items: ReadingJson[]; totalCount: number; page: number; pageSize: number };
}

describe('占卜紀錄（第 3 段驗收）', () => {
	it('抽牌 → 列表看得到 → 刪除 → 列表看不到（軟刪除，資料其實還在）', async () => {
		const cookie = await signedInAs('allowed@example.com');

		const first = await drawReading(cookie, 'three-card-time', '  這份工作該接嗎？ ');
		expect(first).toMatchObject({ spreadType: 'three-card-time', question: '這份工作該接嗎？' });
		// 三張 ＋ 感受牌：位置照順序，四張不重複
		expect(first.cards.map((card) => card.positionIndex)).toEqual([0, 1, 2, 3]);
		expect(new Set(first.cards.map((card) => card.cardId)).size).toBe(getSpread('three-card-time').positions.length);
		// 每張主牌都有補助牌，且存得進、讀得出
		expect(first.cards.every((card) => card.support !== null)).toBe(true);

		// 問題選填，空字串也當沒填
		const second = await drawReading(cookie, 'single');
		const third = await drawReading(cookie, 'three-card-linear', '');
		expect([second.question, third.question]).toEqual([null, null]);

		// 新的在前，offset 分頁
		const page1 = await listReadings(cookie, '?pageSize=2');
		expect(page1).toMatchObject({ totalCount: 3, page: 1, pageSize: 2 });
		expect(page1.items.map((reading) => reading.id)).toEqual([third.id, second.id]);
		const page2 = await listReadings(cookie, '?page=2&pageSize=2');
		expect(page2.items.map((reading) => reading.id)).toEqual([first.id]);
		// 單筆拿得到，內容跟抽的當下一模一樣
		expect(await (await request(`/api/readings/${first.id}`, { cookie })).json()).toEqual(first);

		// 刪掉之後：列表、單筆都看不到，再刪一次也是 404
		expect((await request(`/api/readings/${first.id}`, { method: 'DELETE', cookie })).status).toBe(204);
		expect((await listReadings(cookie)).items.map((reading) => reading.id)).toEqual([third.id, second.id]);
		expect((await request(`/api/readings/${first.id}`, { cookie })).status).toBe(404);
		expect((await request(`/api/readings/${first.id}`, { method: 'DELETE', cookie })).status).toBe(404);
		// 軟刪除：那一筆跟它的牌都還在資料庫，只是蓋了刪除時間，手滑刪掉救得回來
		const row = await prisma.reading.findUniqueOrThrow({ where: { id: first.id }, include: { cards: true } });
		expect(row.deletedAt).not.toBeNull();
		expect(row.cards).toHaveLength(4);
	});

	it('六芒星：依點選抽牌、自訂位置名稱存得進讀得出；不合法的 picks／labels 擋掉', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const picks = [10, 20, 30, 40, 50, 60, 70];
		const labels = ['', '', '', '他怎麼想', null, '  我能做什麼  ', ''];
		const res = await request('/api/readings', { method: 'POST', cookie, body: { spreadType: 'hexagram', picks, labels } });
		expect(res.status).toBe(201);
		const reading = (await res.json()) as ReadingJson;
		expect(reading.cards.map((card) => card.label)).toEqual([null, null, null, '他怎麼想', null, '我能做什麼', null]);
		expect(new Set(reading.cards.flatMap((card) => [card.cardId, card.support!.cardId])).size).toBe(14);
		expect(await (await request(`/api/readings/${reading.id}`, { cookie })).json()).toEqual(reading);

		const invalid = await Promise.all([
			// 張數不對、重複
			request('/api/readings', { method: 'POST', cookie, body: { spreadType: 'hexagram', picks: [1, 2, 3] } }),
			request('/api/readings', { method: 'POST', cookie, body: { spreadType: 'single', picks: [78] } }),
			// 三張牌陣只要抽 3 張（感受牌由系統代抽），給 4 張或重複都擋掉
			request('/api/readings', { method: 'POST', cookie, body: { spreadType: 'three-card-time', picks: [1, 2, 3, 4] } }),
			request('/api/readings', { method: 'POST', cookie, body: { spreadType: 'three-card-time', picks: [1, 1, 2] } }),
			// 沒帶 picks 不能指定 eyePositionIndex；感受牌（index 3）不能當牌眼
			request('/api/readings', { method: 'POST', cookie, body: { spreadType: 'three-card-linear', eyePositionIndex: 1 } }),
			request('/api/readings', { method: 'POST', cookie, body: { spreadType: 'three-card-linear', picks: [1, 2, 3], eyePositionIndex: 3 } }),
			// 三張牌陣不能自訂名稱；六芒星格數不對；太長
			request('/api/readings', { method: 'POST', cookie, body: { spreadType: 'three-card-time', labels: ['a', 'b', 'c', 'd'] } }),
			request('/api/readings', { method: 'POST', cookie, body: { spreadType: 'hexagram', labels: ['a'] } }),
			request('/api/readings', { method: 'POST', cookie, body: { spreadType: 'hexagram', labels: Array(7).fill('字'.repeat(21)) } })
		]);
		for (const item of invalid) expect(item.status).toBe(400);
		expect(await prisma.reading.count()).toBe(1);

		// 三張線性展開：只抽 3 張、系統代抽感受牌、並標記自動抽牌觸發的牌眼
		const linearRes = await request('/api/readings', {
			method: 'POST',
			cookie,
			body: { spreadType: 'three-card-linear', picks: [2, 12, 22], eyePositionIndex: 1 }
		});
		expect(linearRes.status).toBe(201);
		const linear = (await linearRes.json()) as ReadingJson;
		expect(linear.cards).toHaveLength(4);
		expect(linear.cards.map((card) => card.isEye)).toEqual([false, true, false, false]);
		expect(await (await request(`/api/readings/${linear.id}`, { cookie })).json()).toEqual(linear);
	});

	it('別人的紀錄看不到、刪不掉', async () => {
		const alice = await signedInAs('allowed@example.com');
		const bob = await signedInAs('friend@example.com');
		const reading = await drawReading(alice, 'single');

		expect((await request(`/api/readings/${reading.id}`, { cookie: bob })).status).toBe(404);
		expect((await request(`/api/readings/${reading.id}`, { method: 'DELETE', cookie: bob })).status).toBe(404);
		expect((await listReadings(bob)).totalCount).toBe(0);
		// Bob 那一刀沒砍到：本人照樣看得到
		expect((await request(`/api/readings/${reading.id}`, { cookie: alice })).status).toBe(200);
	});

	it('入口擋掉不合法的輸入，沒登入一律 401', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const invalid = await Promise.all([
			// 凱爾特十字是第二版才有的牌陣
			request('/api/readings', { method: 'POST', cookie, body: { spreadType: 'celtic-cross' } }),
			request('/api/readings', { method: 'POST', cookie, body: { spreadType: 'single', question: '問'.repeat(501) } }),
			request('/api/readings?pageSize=51', { cookie }),
			request('/api/readings/not-a-uuid', { cookie })
		]);
		for (const res of invalid) {
			expect(res.status).toBe(400);
			expect(await res.json()).toMatchObject({ code: 'INVALID_REQUEST' });
		}

		expect((await request('/api/readings', { method: 'POST', body: { spreadType: 'single' } })).status).toBe(401);
		expect(await prisma.reading.count()).toBe(0);
	});
});

// 逆位開關（抽牌流程規劃（未公開）「逆位」）。欄位選填：部署時沒重新整理的舊前端不會送，要照舊有逆位
describe('逆位開關', () => {
	const allCards = (reading: ReadingJson) => reading.cards.flatMap((card) => [card.isReversed, card.support!.isReversed]);

	it('沒帶 useReversals：存成 true（照舊會有逆位），回應、資料庫都是 true', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const reading = await drawReading(cookie, 'hexagram');
		expect(reading.useReversals).toBe(true);
		expect(await prisma.reading.findUniqueOrThrow({ where: { id: reading.id } })).toMatchObject({ useReversals: true });

		// 照舊是隨機正逆位：抽 20 次六芒星（280 張），全部正位的機率是 2^-280
		const more = await Promise.all(Array.from({ length: 20 }, () => drawReading(cookie, 'hexagram')));
		expect(more.flatMap(allCards).some(Boolean)).toBe(true);
	});

	it('帶 false：存成 false，每張牌（主牌、補助牌、感受牌）都是正位；快速模式、模擬抽牌都一樣', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const post = (body: Record<string, unknown>) => request('/api/readings', { method: 'POST', cookie, body: { useReversals: false, ...body } });
		const responses = await Promise.all([
			...Array.from({ length: 10 }, () => post({ spreadType: 'hexagram' })),
			...Array.from({ length: 10 }, () => post({ spreadType: 'three-card-time' })),
			post({ spreadType: 'hexagram', picks: [10, 20, 30, 40, 50, 60, 70] })
		]);
		const readings: ReadingJson[] = [];
		for (const res of responses) {
			expect(res.status).toBe(201);
			readings.push((await res.json()) as ReadingJson);
		}
		for (const reading of readings) {
			expect(reading.useReversals).toBe(false);
			expect(allCards(reading).every((isReversed) => isReversed === false)).toBe(true);
		}
		// 讀回來一樣（單筆、列表）
		const [first] = readings;
		expect(await (await request(`/api/readings/${first!.id}`, { cookie })).json()).toEqual(first);
		expect((await listReadings(cookie, '?pageSize=50')).items.every((item) => item.useReversals === false)).toBe(true);
		// 資料庫：紀錄是 false，牌一張逆位都沒有
		expect(await prisma.reading.count({ where: { useReversals: false } })).toBe(readings.length);
		expect(await prisma.readingCard.count({ where: { OR: [{ isReversed: true }, { supportIsReversed: true }] } })).toBe(0);
	});

	it('帶 true 跟沒帶一樣；不是布林值就擋掉', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const res = await request('/api/readings', { method: 'POST', cookie, body: { spreadType: 'single', useReversals: true } });
		expect(res.status).toBe(201);
		expect(((await res.json()) as ReadingJson).useReversals).toBe(true);

		for (const useReversals of ['false', 0, null]) {
			const invalid = await request('/api/readings', { method: 'POST', cookie, body: { spreadType: 'single', useReversals } });
			expect(invalid.status).toBe(400);
		}
		expect(await prisma.reading.count()).toBe(1);
	});
});

describe('搜尋紀錄', () => {
	const ids = (page: { items: ReadingJson[] }) => page.items.map((reading) => reading.id);

	it('比對問題（不分大小寫）與牌名，只搜自己的、不含刪掉的', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const job = await drawReading(cookie, 'single', '對短時間要強化某些後端、infra 技術觀念');
		const percent = await drawReading(cookie, 'single', '有 100% 的把握嗎');
		const deleted = await drawReading(cookie, 'single', '後端要不要學 Go');
		await request(`/api/readings/${deleted.id}`, { method: 'DELETE', cookie });
		// 別人的同一個問題搜不到
		await drawReading(await signedInAs('friend@example.com'), 'single', '後端');

		const search = (q: string, query = '') => listReadings(cookie, `?q=${encodeURIComponent(q)}${query}`);

		expect(ids(await search('後端'))).toEqual([job.id]);
		expect(ids(await search('INFRA'))).toEqual([job.id]);
		// LIKE 的萬用字元要當普通字比對，不能變成「全部都符合」
		expect(ids(await search('%'))).toEqual([percent.id]);
		expect(ids(await search('_'))).toEqual([]);
		// 空白字串當沒搜
		expect((await search('  ')).totalCount).toBe(2);

		// 牌名：用 job 那筆抽到的牌去搜，中英文都要對得到
		const card = getCard(job.cards[0]!.cardId);
		expect(ids(await search(card.nameCht))).toContain(job.id);
		expect(ids(await search(card.name.toUpperCase()))).toContain(job.id);

		// 分頁跟著搜尋結果走
		const page = await search('的', '&pageSize=1');
		expect(page).toMatchObject({ totalCount: 1, pageSize: 1 });
		expect((await request('/api/readings?q=' + '問'.repeat(101), { cookie })).status).toBe(400);
	});
});

// 訪客模式（docs/adr/0001-guest-draws-stay-in-browser.md）：訪客的牌在瀏覽器裡抽、不上傳；
// 只有在結果頁按「登入看 AI 解讀」登入回來的那一次，由瀏覽器把牌傳上來存成紀錄。
describe('訪客的那一次帶進帳號（POST /api/readings/guest）', () => {
	const guestReading = (spreadType: SpreadKey, options: { labels?: string[]; useReversals?: boolean } = {}) => ({
		spreadType,
		question: '  該不該換工作？ ',
		useReversals: options.useReversals ?? true,
		cards: draw(spreadType, options)
	});
	const post = (cookie: string | undefined, body: unknown) => request('/api/readings/guest', { method: 'POST', cookie, body });

	it('存成一筆普通的紀錄：牌、正逆位、補助牌照瀏覽器傳上來的，列表跟單筆都拿得到', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const body = guestReading('three-card-time');
		const res = await post(cookie, body);
		expect(res.status).toBe(201);
		const saved = (await res.json()) as ReadingJson;
		expect(saved).toMatchObject({ spreadType: 'three-card-time', question: '該不該換工作？', useReversals: true, interpretation: null, threadId: null });
		expect(saved.cards).toEqual(body.cards);

		expect((await listReadings(cookie)).items.map((reading) => reading.id)).toEqual([saved.id]);
		expect(await (await request(`/api/readings/${saved.id}`, { cookie })).json()).toEqual(saved);
	});

	it('六芒星的自訂位置名稱跟著存；別的牌陣帶了名稱就丟掉；不用逆位的那一次照樣記著', async () => {
		const cookie = await signedInAs('allowed@example.com');
		const labels = ['過去', '現在', '未來', '對策', '環境', '願望', ' 對方的想法 '];
		const hexagram = (await (await post(cookie, guestReading('hexagram', { labels }))).json()) as ReadingJson;
		// 跟預設一樣的存 null，自訂的去掉頭尾空白
		expect(hexagram.cards.map((card) => card.label)).toEqual([null, null, null, '對策', '環境', '願望', '對方的想法'].map((label, i) =>
			label === getSpread('hexagram').positions[i]!.label ? null : label
		));

		const single = guestReading('single', { useReversals: false });
		const res = await post(cookie, { ...single, cards: single.cards.map((card) => ({ ...card, label: '亂帶的名稱' })) });
		expect(res.status).toBe(201);
		const saved = (await res.json()) as ReadingJson;
		expect(saved.cards.map((card) => card.label)).toEqual([null]);
		expect(saved.useReversals).toBe(false);
	});

	it('沒登入 401；不是這個牌陣抽得出來的牌 400，什麼都不存', async () => {
		const body = guestReading('three-card-time', { useReversals: false });
		expect((await post(undefined, body)).status).toBe(401);

		const cookie = await signedInAs('allowed@example.com');
		const [first, second] = body.cards as [(typeof body.cards)[number], (typeof body.cards)[number]];
		const broken: unknown[] = [
			// 張數不對
			{ ...body, cards: body.cards.slice(0, 2) },
			// 拿去當別的牌陣
			{ ...body, spreadType: 'single' },
			// 同一張牌出現兩次
			{ ...body, cards: body.cards.with(1, { ...second, cardId: first.cardId }) },
			// 不認得的牌
			{ ...body, cards: [{ ...first, cardId: 'major_99_nothing' }, ...body.cards.slice(1)] },
			// 沒有補助牌
			{ ...body, cards: body.cards.with(0, { ...first, support: null }) },
			// 說了不用逆位，卻有逆位的牌
			{ ...body, cards: body.cards.with(0, { ...first, isReversed: true }) },
			// 問題太長、少了 useReversals
			{ ...body, question: '問'.repeat(501) },
			{ spreadType: body.spreadType, cards: body.cards }
		];
		for (const item of broken) expect((await post(cookie, item)).status).toBe(400);
		expect(await prisma.reading.count()).toBe(0);
	});
});
