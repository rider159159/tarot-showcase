import { describe, expect, it } from 'vitest';
import { allCards, cardIds, getCard, isCardId } from './cards';
import {
	calculateEyeProbability,
	DECK_SIZE,
	draw,
	EYE_PROBABILITY_MAX,
	EYE_PROBABILITY_MIN,
	isValidDrawnCards,
	isValidEyePosition,
	isValidPicks,
	rollAutoDraw
} from './draw';
import { cardGroupOf, cardGroups, suitNames } from './groups';
import { CUSTOM_POSITION_DESCRIPTION, getSpread, isSpreadKey, normalizeLabels, pickablePositions, positionOf, spreadKeys } from './spreads';

describe('牌卡', () => {
	it('78 張：大牌 22、小牌 56，四個牌組各 14', () => {
		expect(allCards).toHaveLength(78);
		expect(allCards.filter((c) => c.arcana === 'major')).toHaveLength(22);
		for (const suit of ['wands', 'cups', 'swords', 'pentacles'] as const) {
			expect(allCards.filter((c) => c.suit === suit)).toHaveLength(14);
		}
	});

	it('id 不重複', () => {
		expect(new Set(cardIds).size).toBe(78);
	});

	it('每張牌的牌名、正逆位牌義、關鍵字都不是空的', () => {
		for (const card of allCards) {
			expect(card.nameCht, card.id).not.toBe('');
			expect(card.meaningUpright, card.id).not.toBe('');
			expect(card.meaningReversed, card.id).not.toBe('');
			expect(card.keywords.length, card.id).toBeGreaterThan(0);
		}
	});

	it('isCardId 與 getCard', () => {
		expect(isCardId('major_00_fool')).toBe(true);
		expect(isCardId('major_o0_fool')).toBe(false);
		expect(getCard('major_00_fool').nameCht).toBe('愚者');
	});

	it('牌義頁的分組：大阿爾克那＋四個花色，接起來就是整副、順序跟 allCards 一樣；花色名跟牌名對得上', () => {
		expect(cardGroups.map((group) => [group.key, group.name, group.cards.length])).toEqual([
			['major', '大阿爾克那', 22],
			['wands', '權杖', 14],
			['cups', '聖杯', 14],
			['swords', '寶劍', 14],
			['pentacles', '錢幣', 14]
		]);
		expect(cardGroups.flatMap((group) => group.cards)).toEqual(allCards);
		for (const card of allCards) {
			expect(cardGroupOf(card).cards, card.id).toContain(card);
			if (card.suit) expect(card.nameCht.startsWith(suitNames[card.suit]), card.id).toBe(true);
		}
	});
});

describe('牌陣', () => {
	it('第一版的三個牌陣加上六芒星', () => {
		expect([...spreadKeys].sort()).toEqual(['hexagram', 'single', 'three-card-linear', 'three-card-time']);
	});

	it('六芒星：7 個位置、沒有感受牌，上三角 3、下三角 3、中心 1', () => {
		const positions = getSpread('hexagram').positions;
		expect(positions.map((p) => p.role)).toEqual(Array(7).fill('main'));
		expect(positions.map((p) => p.group)).toEqual(['upper', 'upper', 'upper', 'lower', 'lower', 'lower', 'center']);
		expect(positions.slice(0, 3).map((p) => p.label)).toEqual(['過去', '現在', '未來']);
	});

	it('位置 index 從 0 連續排下去，key 跟物件的 key 一致', () => {
		for (const key of spreadKeys) {
			const spread = getSpread(key);
			expect(spread.key).toBe(key);
			expect(spread.positions.map((p) => p.index)).toEqual(spread.positions.map((_, i) => i));
		}
	});

	it('單張沒有感受牌；三張牌陣的感受牌是最後一個位置、只有一個', () => {
		expect(getSpread('single').positions.some((p) => p.role === 'feeling')).toBe(false);
		for (const key of ['three-card-time', 'three-card-linear'] as const) {
			const roles = getSpread(key).positions.map((p) => p.role);
			expect(roles).toEqual(['main', 'main', 'main', 'feeling']);
		}
	});

	it('isSpreadKey 擋掉第二版才有的牌陣與原型鏈上的屬性', () => {
		expect(isSpreadKey('single')).toBe(true);
		expect(isSpreadKey('celtic-cross')).toBe(false);
		expect(isSpreadKey('toString')).toBe(false);
	});
});

describe('位置名稱', () => {
	it('有自訂名稱就用自訂的，說明換成「照字面解讀」；沒有就用預設', () => {
		expect(positionOf('hexagram', { positionIndex: 6, label: '對方的想法' })).toMatchObject({
			label: '對方的想法',
			description: CUSTOM_POSITION_DESCRIPTION,
			custom: true,
			group: 'center'
		});
		expect(positionOf('hexagram', { positionIndex: 6, label: null })).toMatchObject({ label: '核心', custom: false });
		expect(positionOf('single', { positionIndex: 0 })).toMatchObject({ label: '指引', custom: false });
	});

	it('normalizeLabels：空白、跟預設一樣都存 null，超過字數截掉；不能自訂的牌陣全部 null', () => {
		const long = '字'.repeat(30);
		expect(normalizeLabels('hexagram', ['  ', '現在', ' 他的想法 ', undefined, null, long])).toEqual([
			null,
			null,
			'他的想法',
			null,
			null,
			'字'.repeat(20),
			null
		]);
		expect(normalizeLabels('single', ['亂改'])).toEqual([null]);
	});
});

describe('抽牌', () => {
	it('依點選抽牌：主牌就是洗好的牌裡點到的位置，補助牌不跟主牌重複，自訂名稱跟著位置走', () => {
		const picks = [77, 0, 40, 3, 12, 60, 5];
		const drawn = draw('hexagram', { picks, labels: ['', '', '', '他怎麼想'] });
		expect(drawn).toHaveLength(7);
		expect(drawn.map((d) => d.label)).toEqual([null, null, null, '他怎麼想', null, null, null]);
		const all = drawn.flatMap((d) => [d.cardId, d.support!.cardId]);
		expect(new Set(all).size).toBe(14);
	});

	it('picks 張數等於主牌數（三張牌陣只抽 3 張，感受牌系統代抽），超出範圍、重複都擋掉', () => {
		expect(pickablePositions('three-card-time')).toHaveLength(3);
		expect(pickablePositions('three-card-linear')).toHaveLength(3);
		expect(isValidPicks('three-card-time', [0, 1, 2])).toBe(true);
		expect(isValidPicks('three-card-linear', [10, 20, 30])).toBe(true);
		expect(isValidPicks('three-card-time', [0, 1, 2, 3])).toBe(false);
		expect(isValidPicks('three-card-time', [0, 1])).toBe(false);
		expect(isValidPicks('three-card-time', [0, 1, DECK_SIZE])).toBe(false);
		expect(isValidPicks('three-card-time', [0, 1, 1])).toBe(false);
		expect(isValidPicks('single', [0.5])).toBe(false);
		expect(() => draw('single', { picks: [-1] })).toThrow();

		// 三張牌陣傳 3 個 picks：依然回傳 4 張（3 張主牌 + 1 張系統代抽的感受牌），且含補助牌共 8 張全不重複
		const drawn = draw('three-card-linear', { picks: [5, 15, 25] });
		expect(drawn).toHaveLength(4);
		expect(drawn.map((d) => d.positionIndex)).toEqual([0, 1, 2, 3]);
		expect(new Set(drawn.flatMap((d) => [d.cardId, d.support!.cardId])).size).toBe(8);
	});

	it('自動抽牌（牌眼）：動態機率嚴格落在 0.5%–2%，觸發時標記對應主牌位，感受牌不能當牌眼', () => {
		for (const key of spreadKeys) {
			for (const hasQuestion of [false, true]) {
				for (const factor of [0, 0.25, 0.5, 0.75, 1]) {
					const p = calculateEyeProbability({ spreadKey: key, hasQuestion, factor });
					expect(p).toBeGreaterThanOrEqual(EYE_PROBABILITY_MIN);
					expect(p).toBeLessThanOrEqual(EYE_PROBABILITY_MAX);
				}
			}
		}

		const triggered = rollAutoDraw('three-card-linear', { hasQuestion: true, random: () => 0.001 });
		expect(triggered.triggered).toBe(true);
		expect(triggered.positionIndex).toBe(0);

		const missed = rollAutoDraw('three-card-linear', { hasQuestion: true, random: () => 0.5 });
		expect(missed.triggered).toBe(false);
		expect(missed.positionIndex).toBeNull();

		expect(isValidEyePosition('three-card-linear', 1)).toBe(true);
		expect(isValidEyePosition('three-card-linear', 3)).toBe(false);
		expect(() => draw('three-card-linear', { eyePositionIndex: 3 })).toThrow();

		const withEye = draw('three-card-linear', { picks: [1, 2, 3], eyePositionIndex: 1 });
		expect(withEye.map((c) => c.isEye)).toEqual([false, true, false, false]);
		expect(isValidDrawnCards('three-card-linear', withEye, true)).toBe(true);
		// 感受牌標成牌眼或兩張牌眼都擋掉
		expect(isValidDrawnCards('three-card-linear', withEye.with(3, { ...withEye[3]!, isEye: true }), true)).toBe(false);
		expect(isValidDrawnCards('three-card-linear', withEye.with(0, { ...withEye[0]!, isEye: true }), true)).toBe(false);
	});

	it('每個位置一張、不重複、位置對得上、id 都合法（跑 500 次）', () => {
		for (let run = 0; run < 500; run++) {
			for (const key of spreadKeys) {
				const drawn = draw(key);
				const positions = getSpread(key).positions;
				expect(drawn).toHaveLength(positions.length);
				expect(drawn.map((d) => d.positionIndex)).toEqual(positions.map((p) => p.index));
				// 主牌加補助牌，整副都不重複
				const all = drawn.flatMap((d) => [d.cardId, d.support!.cardId]);
				expect(new Set(all).size).toBe(positions.length * 2);
				for (const id of all) expect(isCardId(id)).toBe(true);
			}
		}
	});

	it('正逆位兩種都會出現（2000 張裡各至少 800，機率上不會誤判）', () => {
		const reversed = Array.from({ length: 2000 }, () => draw('single')[0]!.isReversed);
		const count = reversed.filter(Boolean).length;
		expect(count).toBeGreaterThan(800);
		expect(count).toBeLessThan(1200);
	});

	it('不用逆位：每個牌陣的主牌、補助牌、感受牌全部正位（跑 200 次）', () => {
		for (let run = 0; run < 200; run++) {
			for (const key of spreadKeys) {
				const drawn = draw(key, { useReversals: false });
				expect(drawn).toHaveLength(getSpread(key).positions.length);
				expect(drawn.every((card) => !card.isReversed && card.support?.isReversed === false)).toBe(true);
			}
		}
		// 模擬抽牌（給 picks）也一樣
		const picked = draw('hexagram', { picks: [77, 0, 40, 3, 12, 60, 5], useReversals: false });
		expect(picked.flatMap((card) => [card.isReversed, card.support!.isReversed])).toEqual(Array(14).fill(false));
	});

	it('不給 useReversals 或給 true：照舊會有逆位（主牌、補助牌都會出現）', () => {
		for (const options of [{}, { useReversals: true }]) {
			const cards = Array.from({ length: 300 }, () => draw('single', options)[0]!);
			// 300 張全部正位的機率是 2^-300，不會誤判
			expect(cards.some((card) => card.isReversed)).toBe(true);
			expect(cards.some((card) => card.support!.isReversed)).toBe(true);
		}
	});

	it('isValidDrawnCards：draw() 抽出來的一定過；張數、位置、重複、不認得的牌、沒有補助牌、不用逆位卻有逆位都擋掉', () => {
		for (const key of spreadKeys) {
			for (const useReversals of [true, false]) {
				for (let i = 0; i < 50; i++) expect(isValidDrawnCards(key, draw(key, { useReversals }), useReversals)).toBe(true);
			}
		}
		const cards = draw('three-card-time', { useReversals: false });
		const support = cards[0]!.support!;
		expect(isValidDrawnCards('three-card-time', cards, false)).toBe(true);
		// 全部正位的牌，在「有用逆位」的那一次也抽得出來（只是機率低）
		expect(isValidDrawnCards('three-card-time', cards, true)).toBe(true);
		// 張數不對、拿去當別的牌陣
		expect(isValidDrawnCards('three-card-time', cards.slice(0, 3), false)).toBe(false);
		expect(isValidDrawnCards('single', cards, false)).toBe(false);
		// 位置順序不對
		expect(isValidDrawnCards('three-card-time', [cards[1]!, cards[0]!, cards[2]!, cards[3]!], false)).toBe(false);
		// 兩個位置同一張、主牌跟別人的補助牌同一張
		expect(isValidDrawnCards('three-card-time', cards.with(1, { ...cards[1]!, cardId: cards[0]!.cardId }), false)).toBe(false);
		expect(isValidDrawnCards('three-card-time', cards.with(1, { ...cards[1]!, cardId: support.cardId }), false)).toBe(false);
		// 不認得的牌、沒有補助牌
		expect(isValidDrawnCards('three-card-time', [{ ...cards[0]!, cardId: 'major_99_nothing' }, ...cards.slice(1)], false)).toBe(false);
		expect(isValidDrawnCards('three-card-time', cards.with(0, { ...cards[0]!, support: null }), false)).toBe(false);
		// 說了不用逆位，卻有逆位的牌（主牌或補助牌）
		expect(isValidDrawnCards('three-card-time', cards.with(0, { ...cards[0]!, isReversed: true }), false)).toBe(false);
		expect(isValidDrawnCards('three-card-time', cards.with(0, { ...cards[0]!, support: { ...support, isReversed: true } }), false)).toBe(false);
	});
});
