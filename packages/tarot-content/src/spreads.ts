// 第一版的三個牌陣（票 09 的 Q10／Q11）加上第二版的六芒星。其餘四個（three-card-problem、celtic-cross、
// weekly-fortune、custom）的設定還在舊站的資料裡（未公開），要加就是加一個 key。
//
// 跟舊站不同的地方：感受牌（舊站 CLAUDE.md 叫「靈感牌」）寫成明確的最後一個位置。
// 舊站是隱式的 —— position_index 超過位置數就 fallback 成一段硬寫的文字，這次消掉那個分支。

export type PositionRole = 'main' | 'feeling';

/** 六芒星的哪一部分：上三角、下三角、中心。其他牌陣沒有。 */
export type PositionGroup = 'upper' | 'lower' | 'center';

export interface SpreadPosition {
	readonly index: number;
	readonly role: PositionRole;
	/** 預設名稱；牌陣允許自訂時，使用者沒填就用這個 */
	readonly label: string;
	readonly description: string;
	readonly group?: PositionGroup;
}

export interface Spread {
	readonly key: string;
	readonly name: string;
	readonly description: string;
	readonly positions: readonly SpreadPosition[];
	/** 抽牌前可以替每個位置改名（六芒星）。改過的名稱跟著那張牌存（DrawnCard.label） */
	readonly customLabels?: boolean;
	/** 只針對一個問題挖深：「先列好題目」一次問好幾題時不提供 */
	readonly singleQuestion?: boolean;
	/** 結果頁的排法；沒寫就是一張一張往下列 */
	readonly layout?: 'hexagram';
}

/** 自訂位置名稱的字數上限 */
export const POSITION_LABEL_MAX = 20;

function feeling(index: number): SpreadPosition {
	return { index, role: 'feeling', label: '你的感受', description: '你對此問題最真實的內心感受' };
}

export const spreads = {
	single: {
		key: 'single',
		name: '單張牌',
		description: '抽取一張牌，適合每日指引或簡單問題。',
		positions: [{ index: 0, role: 'main', label: '指引', description: '此刻對你最重要的訊息' }]
	},
	'three-card-time': {
		key: 'three-card-time',
		name: '三張牌 — 時間流',
		description: '過去、現在、未來的時間線展開。',
		positions: [
			{ index: 0, role: 'main', label: '過去', description: '影響當前情況的過去因素' },
			{ index: 1, role: 'main', label: '現在', description: '目前的狀態與挑戰' },
			{ index: 2, role: 'main', label: '未來', description: '如果沿著目前道路前進的可能發展' },
			feeling(3)
		]
	},
	'three-card-linear': {
		key: 'three-card-linear',
		name: '三張牌 — 線性展開',
		description: '三張牌依序展開，不帶預設含義。',
		positions: [
			{ index: 0, role: 'main', label: '第一張', description: '牌陣中的第一個訊息' },
			{ index: 1, role: 'main', label: '第二張', description: '牌陣中的第二個訊息' },
			{ index: 2, role: 'main', label: '第三張', description: '牌陣中的第三個訊息' },
			feeling(3)
		]
	},
	// 六芒星：上三角預設是時間軸，下三角與中心預設是常見的意義，七個位置都可以改名（使用者決定想看的角度）。
	// 位置只代表「從哪個角度看」，不是另一個問題。不加感受牌。
	hexagram: {
		key: 'hexagram',
		name: '六芒星',
		description: '針對同一個問題挖深：上三角看走向，下三角和中心由你決定想看的角度。',
		customLabels: true,
		singleQuestion: true,
		layout: 'hexagram',
		positions: [
			{ index: 0, role: 'main', group: 'upper', label: '過去', description: '影響這件事的過去因素' },
			{ index: 1, role: 'main', group: 'upper', label: '現在', description: '目前的狀態' },
			{ index: 2, role: 'main', group: 'upper', label: '未來', description: '照目前走下去的可能發展' },
			{ index: 3, role: 'main', group: 'lower', label: '對策', description: '可以採取的做法' },
			{ index: 4, role: 'main', group: 'lower', label: '周遭環境', description: '周圍的人事物帶來的影響' },
			{ index: 5, role: 'main', group: 'lower', label: '你的內心', description: '你內心真正的想法' },
			{ index: 6, role: 'main', group: 'center', label: '核心', description: '這件事的核心' }
		]
	}
} as const satisfies Record<string, Spread>;

/** 牌陣的 key。資料庫存純 TEXT、不設值域約束，守門在 API 入口（票 09 的 Q7）。 */
export type SpreadKey = keyof typeof spreads;

export const spreadKeys = Object.keys(spreads) as SpreadKey[];

export function isSpreadKey(value: string): value is SpreadKey {
	return Object.hasOwn(spreads, value);
}

export function getSpread(key: SpreadKey): Spread {
	return spreads[key];
}

/**
 * 模擬抽牌時要由使用者親手點選的牌位（只含主牌 role === 'main'）。
 * 感受牌（role === 'feeling'）保留在牌陣結果裡，但改由系統代抽，不讓使用者多點一次。
 */
export function pickablePositions(key: SpreadKey): readonly SpreadPosition[] {
	return getSpread(key).positions.filter((position) => position.role === 'main');
}

/** 使用者自訂名稱的位置，說明一律是這句：名稱是使用者定的，照字面看 */
export const CUSTOM_POSITION_DESCRIPTION = '使用者自己定的觀察角度，照字面意思解讀';

/**
 * 一張牌所在位置的名稱與說明：有自訂名稱就用自訂的，否則用牌陣預設。
 * 所有顯示位置的地方（結果頁、歷史、問題串、複製、AI 提示）都經過這裡，自訂名稱才不會漏掉。
 */
export function positionOf(spreadKey: SpreadKey, card: { positionIndex: number; label?: string | null }) {
	const position = getSpread(spreadKey).positions[card.positionIndex];
	const custom = !!card.label && card.label !== position?.label;
	return {
		label: custom ? card.label! : (position?.label ?? `第 ${card.positionIndex + 1} 張`),
		description: custom ? CUSTOM_POSITION_DESCRIPTION : (position?.description ?? ''),
		role: position?.role ?? 'main',
		group: position?.group,
		custom
	};
}

/**
 * 整理使用者送來的自訂名稱：去頭尾空白、空的或跟預設一樣就存 null（＝用預設）。
 * 牌陣不允許自訂就全部 null。
 */
export function normalizeLabels(spreadKey: SpreadKey, labels: readonly (string | null | undefined)[] | undefined): (string | null)[] {
	const spread = getSpread(spreadKey);
	return spread.positions.map((position, i) => {
		const label = spread.customLabels ? labels?.[i]?.trim() : undefined;
		return label && label !== position.label ? label.slice(0, POSITION_LABEL_MAX) : null;
	});
}
