import { describe, expect, it } from 'vitest';
import { mapLegacyReading, parseCsv, type LegacyReadingRow } from './legacy-readings';

// 舊站紀錄「相容的搬、不相容的不搬」的判斷（票 08 補記）。資料是假的，照舊站 psql 匯出的 CSV 形狀造。

const HEADER = 'id,user_id,spread_type,question,cards,interpretation,notes,created_at,client_token,deleted_at';

function csvLine(values: string[]) {
	return values.map((value) => `"${value.replaceAll('"', '""')}"`).join(',');
}

function legacyRow(id: string, spreadType: string, cards: [string, string, number][], extra: { question?: string; deletedAt?: string } = {}) {
	const json = JSON.stringify(cards.map(([card_id, orientation, position_index]) => ({ card_id, orientation, position_index })));
	return csvLine([id, 'old-user', spreadType, extra.question ?? '', json, '', '', '2026-02-28 05:34:45.255+00', '', extra.deletedAt ?? '']);
}

describe('舊站紀錄搬家', () => {
	it('相容的轉成新格式，不相容的留下原因', () => {
		const csv = [
			HEADER,
			legacyRow('00000000-0000-4000-8000-000000000001', 'three-card-time', [['major_00_fool', 'upright', 0], ['major_13_death', 'reversed', 1], ['minor_cups_09', 'upright', 2], ['minor_swords_02', 'upright', 3]], { question: ' 要搬家嗎？\n還是再等等, 真的 "很難" 決定 ' }),
			legacyRow('00000000-0000-4000-8000-000000000002', 'three-card', [['minor_wands_02', 'upright', 1], ['minor_wands_03', 'reversed', 0], ['minor_cups_01_ace', 'upright', 2]]),
			legacyRow('00000000-0000-4000-8000-000000000003', 'celtic-cross', [['major_01_magician', 'upright', 0]]),
			legacyRow('00000000-0000-4000-8000-000000000004', 'single', [['major_99_nobody', 'upright', 0]]),
			legacyRow('00000000-0000-4000-8000-000000000005', 'single', [['major_02_high_priestess', 'upright', 0]], { deletedAt: '2026-03-01 00:00:00+00' })
		].join('\n');

		const results = parseCsv(csv).map((row) => mapLegacyReading(row as unknown as LegacyReadingRow));
		expect(results.map((result) => (result.ok ? result.reading.spreadType : result.reason))).toEqual([
			'three-card-time',
			'three-card-time', // 舊名字的三張牌就是時間流（那時還沒有感受牌，只有三張）
			'第二版才有的牌陣（celtic-cross）',
			'不認得的牌（major_99_nobody）',
			'舊站已經刪掉的'
		]);

		const [first, second] = results;
		expect(first).toEqual({
			ok: true,
			reading: {
				id: '00000000-0000-4000-8000-000000000001',
				spreadType: 'three-card-time',
				question: '要搬家嗎？\n還是再等等, 真的 "很難" 決定',
				createdAt: new Date('2026-02-28T05:34:45.255Z'),
				cards: [
					{ positionIndex: 0, cardId: 'major_00_fool', isReversed: false, support: null },
					{ positionIndex: 1, cardId: 'major_13_death', isReversed: true, support: null },
					{ positionIndex: 2, cardId: 'minor_cups_09', isReversed: false, support: null },
					{ positionIndex: 3, cardId: 'minor_swords_02', isReversed: false, support: null }
				]
			}
		});
		// 牌照位置排好，沒填問題的是 null
		expect(second?.ok && second.reading.cards.map((card) => card.positionIndex)).toEqual([0, 1, 2]);
		expect(second?.ok && second.reading.question).toBeNull();
	});
});
