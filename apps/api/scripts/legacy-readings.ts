import { getSpread, isCardId, isSpreadKey, type DrawnCard, type SpreadKey } from '@tarot/content';

// 舊站（Supabase）的備份是 psql 匯出的 CSV（~/tarot-backup/，票 03）。
// 這裡把一列舊紀錄轉成新 schema 的形狀；轉不過去的標上原因跳過 ——
// 使用者 2026-09-25 拍板「相容的搬、不相容的不搬」（票 08 的補記）。

/** readings.csv 的一列（欄位名照舊站的 schema）。 */
export interface LegacyReadingRow {
	id: string;
	user_id: string;
	spread_type: string;
	question: string;
	cards: string;
	interpretation: string;
	notes: string;
	created_at: string;
	deleted_at: string;
}

export interface ImportableReading {
	id: string;
	spreadType: SpreadKey;
	question: string | null;
	createdAt: Date;
	cards: DrawnCard[];
}

export type MappedReading = { ok: true; reading: ImportableReading } | { ok: false; reason: string };

// 舊站早期的「三張牌」就是後來的時間流（舊站自己也這樣顯示），只是那時還沒有靈感牌
const renamedSpreads: Record<string, SpreadKey> = { 'three-card': 'three-card-time' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function mapLegacyReading(row: LegacyReadingRow): MappedReading {
	if (row.deleted_at) return { ok: false, reason: '舊站已經刪掉的' };
	if (row.interpretation.trim() || row.notes.trim()) return { ok: false, reason: '有 AI 解讀或筆記，第一版沒有地方放' };
	if (!UUID.test(row.id)) return { ok: false, reason: 'id 不是 UUID' };

	const spreadType = renamedSpreads[row.spread_type] ?? row.spread_type;
	if (!isSpreadKey(spreadType)) return { ok: false, reason: `第二版才有的牌陣（${row.spread_type}）` };

	// Postgres 的 timestamptz 文字格式（2026-02-28 05:34:45.255+00）補成 ISO 才給 Date 解析
	const createdAt = new Date(row.created_at.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00'));
	if (Number.isNaN(createdAt.getTime())) return { ok: false, reason: '時間格式看不懂' };

	let raw: unknown;
	try {
		raw = JSON.parse(row.cards);
	} catch {
		return { ok: false, reason: '牌的資料壞了' };
	}

	const positionCount = getSpread(spreadType).positions.length;
	const cards: DrawnCard[] = [];
	for (const card of Array.isArray(raw) ? (raw as Record<string, unknown>[]) : []) {
		const { card_id: cardId, orientation, position_index: positionIndex } = card;
		if (typeof cardId !== 'string' || !isCardId(cardId)) return { ok: false, reason: `不認得的牌（${String(cardId)}）` };
		if (orientation !== 'upright' && orientation !== 'reversed') return { ok: false, reason: '正逆位不明' };
		if (typeof positionIndex !== 'number' || !Number.isInteger(positionIndex) || positionIndex < 0 || positionIndex >= positionCount) {
			return { ok: false, reason: '牌的位置超出牌陣' };
		}
		cards.push({ positionIndex, cardId, isReversed: orientation === 'reversed', support: null });
	}
	if (cards.length === 0 || new Set(cards.map((card) => card.positionIndex)).size !== cards.length) {
		return { ok: false, reason: '牌是空的或位置重複' };
	}

	return {
		ok: true,
		reading: {
			id: row.id,
			spreadType,
			question: row.question.trim() || null,
			createdAt,
			cards: cards.sort((a, b) => a.positionIndex - b.positionIndex)
		}
	};
}

/** psql 匯出的 CSV（RFC 4180：欄位裡可以有逗號、換行，引號用 "" 跳脫）。第一列是欄位名。 */
export function parseCsv(text: string): Record<string, string>[] {
	const rows: string[][] = [];
	let row: string[] = [];
	let field = '';
	let quoted = false;

	for (let i = 0; i < text.length; i++) {
		const char = text[i]!;
		if (quoted) {
			if (char !== '"') field += char;
			else if (text[i + 1] === '"') {
				field += '"';
				i++;
			} else quoted = false;
		} else if (char === '"') quoted = true;
		else if (char === ',') {
			row.push(field);
			field = '';
		} else if (char === '\n') {
			row.push(field);
			rows.push(row);
			row = [];
			field = '';
		} else if (char !== '\r') field += char;
	}
	if (field || row.length > 0) {
		row.push(field);
		rows.push(row);
	}

	const [header = [], ...body] = rows;
	return body.map((cells) => Object.fromEntries(header.map((key, index) => [key, cells[index] ?? ''])));
}
