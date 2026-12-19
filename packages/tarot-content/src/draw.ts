import { cardIds, isCardId, type CardId } from './cards';
import { getSpread, normalizeLabels, pickablePositions, type SpreadKey } from './spreads';

/** 補助牌：陪在主牌旁邊，說明主牌這次是牌義裡的哪一面、以什麼方式呈現（一張牌的牌義很多）。它沒有自己的意思，不單獨解讀。 */
export interface SupportCard {
	readonly cardId: CardId;
	readonly isReversed: boolean;
}

export interface DrawnCard {
	readonly positionIndex: number;
	readonly cardId: CardId;
	readonly isReversed: boolean;
	/** 每個位置都有一張；舊紀錄（補助牌上線前抽的）是 null。 */
	readonly support: SupportCard | null;
	/** 使用者自訂的位置名稱（六芒星）；null 或沒有＝用牌陣預設。顯示一律經過 positionOf */
	readonly label?: string | null;
	/** 抽牌時是否觸發自動抽牌成為「牌眼」（這次塔羅問題的核心）。舊紀錄或未觸發為 false。 */
	readonly isEye?: boolean;
}

/** 一副牌的張數：選牌時牌海上的位置是 0 到 DECK_SIZE - 1 */
export const DECK_SIZE = cardIds.length;

/** 自動抽牌（牌眼）的動態機率區間：0.5% – 2% */
export const EYE_PROBABILITY_MIN = 0.005;
export const EYE_PROBABILITY_MAX = 0.02;

// 以下三個函式照舊站 spread.ts 的演算法：加密級亂數、拒絕取樣避免取餘數偏差、Fisher-Yates 洗牌。

function secureRandomInt(max: number): number {
	if (max <= 0) throw new Error('max must be positive');
	if (max === 1) return 0;

	const buffer = new Uint32Array(1);
	const limit = Math.floor(0x1_0000_0000 / max) * max;

	let value: number;
	do {
		crypto.getRandomValues(buffer);
		value = buffer[0]!;
	} while (value >= limit);

	return value % max;
}

function secureRandomFloat(): number {
	const buffer = new Uint32Array(1);
	crypto.getRandomValues(buffer);
	return buffer[0]! / 0x1_0000_0000;
}

function secureShuffle<T>(items: readonly T[]): T[] {
	const result = [...items];
	for (let i = result.length - 1; i > 0; i--) {
		const j = secureRandomInt(i + 1);
		[result[i], result[j]] = [result[j]!, result[i]!];
	}
	return result;
}

function randomIsReversed(): boolean {
	const buffer = new Uint8Array(1);
	crypto.getRandomValues(buffer);
	return (buffer[0]! & 1) === 0;
}

/**
 * 計算這次抽牌觸發自動抽牌（「牌眼」）的動態機率，嚴格落在 0.5% – 2%（0.005 – 0.02）之間。
 * 會隨牌陣主牌數、是否寫下問題，以及當次隨機共鳴係數在區間內動態浮動。
 */
export function calculateEyeProbability({
	spreadKey,
	hasQuestion = false,
	factor = secureRandomFloat()
}: {
	spreadKey: SpreadKey;
	hasQuestion?: boolean;
	/** 0 到 1 之間的動態浮動係數（預設用加密亂數產生） */
	factor?: number;
}): number {
	const mainCount = pickablePositions(spreadKey).length;
	const spreadBoost = mainCount >= 7 ? 0.006 : mainCount >= 3 ? 0.0035 : 0.001;
	const questionBoost = hasQuestion ? 0.0025 : 0;
	const clampedFactor = Math.min(1, Math.max(0, factor));
	const dynamicJitter = clampedFactor * 0.0065;
	const raw = EYE_PROBABILITY_MIN + spreadBoost + questionBoost + dynamicJitter;
	return Math.min(EYE_PROBABILITY_MAX, Math.max(EYE_PROBABILITY_MIN, raw));
}

export interface AutoDrawRoll {
	readonly triggered: boolean;
	/** 本次實際套用的動態機率（0.005 – 0.02） */
	readonly probability: number;
	/** 觸發時落在哪一個主牌位的 positionIndex；未觸發為 null */
	readonly positionIndex: number | null;
}

/**
 * 以 0.5% – 2% 動態機率判定本次抽牌是否觸發自動抽牌（牌眼）。
 * 觸發時，從該牌陣的主牌位中隨機挑選一個作為本次的牌眼。
 */
export function rollAutoDraw(
	spreadKey: SpreadKey,
	options: { hasQuestion?: boolean; random?: () => number } = {}
): AutoDrawRoll {
	const rng = options.random ?? secureRandomFloat;
	const probability = calculateEyeProbability({
		spreadKey,
		hasQuestion: options.hasQuestion,
		factor: rng()
	});
	const roll = rng();
	if (roll >= probability) {
		return { triggered: false, probability, positionIndex: null };
	}
	const mainPositions = pickablePositions(spreadKey);
	const slotIdx = Math.min(mainPositions.length - 1, Math.floor(rng() * mainPositions.length));
	return {
		triggered: true,
		probability,
		positionIndex: mainPositions[slotIdx]!.index
	};
}

/** picks 合不合法：張數等於需要親手抽的主牌數（不含感受牌）、每個都在牌海範圍內、不重複。 */
export function isValidPicks(spreadKey: SpreadKey, picks: readonly number[]): boolean {
	return (
		picks.length === pickablePositions(spreadKey).length &&
		picks.every((pick) => Number.isInteger(pick) && pick >= 0 && pick < DECK_SIZE) &&
		new Set(picks).size === picks.length
	);
}

/** 牌眼位置合不合法：必須是該牌陣的一個主牌位（感受牌不當牌眼）。 */
export function isValidEyePosition(spreadKey: SpreadKey, positionIndex: number): boolean {
	return Number.isInteger(positionIndex) && pickablePositions(spreadKey).some((position) => position.index === positionIndex);
}

export interface DrawOptions {
	/** 使用者在牌海上依序點的主牌位置（模擬抽牌，不含感受牌）；不給＝系統直接抽（快速模式） */
	readonly picks?: readonly number[];
	/** 自訂位置名稱，整理規則見 normalizeLabels */
	readonly labels?: readonly (string | null | undefined)[];
	/**
	 * 這一次用不用逆位（GLOSSARY.md「逆位」：由問卜者決定）。預設 true＝照舊隨機正逆位；
	 * false＝每一張牌都是正位，主牌、補助牌、感受牌都一樣。
	 */
	readonly useReversals?: boolean;
	/** 若觸發自動抽牌（牌眼），標記落在哪一個主牌位的 positionIndex */
	readonly eyePositionIndex?: number | null;
}

/**
 * 依牌陣抽牌：每個位置一張主牌加一張補助牌，全部不重複、各自隨機正逆位（useReversals: false 時全部正位）。
 *
 * picks：使用者在牌海上依序點的位置（只對應 role === 'main' 的牌位；感受牌由系統從剩下的牌代抽）。
 * 先用加密亂數洗好一副牌，主牌就是洗好的牌裡那幾個位置的牌 —— 點到哪張就是哪張，隨機程度跟不點一樣。
 * 感受牌與補助牌從剩下的牌依序取。不給 picks 就是系統直接抽（快速模式）。
 * labels 是自訂位置名稱，整理規則見 normalizeLabels。
 * 後端與（訪客模式）瀏覽器用的都是這一支，所以逆位與牌眼都在這裡處理。
 */
export function draw(spreadKey: SpreadKey, options: DrawOptions = {}): DrawnCard[] {
	const positions = getSpread(spreadKey).positions;
	const mainPositions = pickablePositions(spreadKey);
	const deck = secureShuffle(cardIds);
	const picks = options.picks ?? mainPositions.map((_, i) => i);
	if (!isValidPicks(spreadKey, picks)) throw new Error('picks 的張數、範圍或重複不對');
	if (options.eyePositionIndex != null && !isValidEyePosition(spreadKey, options.eyePositionIndex)) {
		throw new Error('eyePositionIndex 不是這個牌陣的主牌位');
	}

	const pickedSet = new Set(picks);
	const rest = deck.filter((_, i) => !pickedSet.has(i));
	let restCursor = 0;
	let mainCursor = 0;

	const primaries = positions.map((position) => {
		if (position.role === 'main') {
			return deck[picks[mainCursor++]!]!;
		}
		return rest[restCursor++]!;
	});

	const labels = normalizeLabels(spreadKey, options.labels);
	const useReversals = options.useReversals ?? true;
	const orientation = () => (useReversals ? randomIsReversed() : false);
	const eyeIndex = options.eyePositionIndex ?? null;

	return positions.map((position, i) => ({
		positionIndex: position.index,
		cardId: primaries[i]!,
		isReversed: orientation(),
		support: { cardId: rest[restCursor++]!, isReversed: orientation() },
		label: labels[i] ?? null,
		isEye: position.index === eyeIndex
	}));
}

/** 還沒確認過的一組牌（例如瀏覽器傳上來的）：形狀跟 DrawnCard 一樣，只是牌的 id 還是一般字串。 */
export interface DrawnCardInput {
	readonly positionIndex: number;
	readonly cardId: string;
	readonly isReversed: boolean;
	readonly support: { readonly cardId: string; readonly isReversed: boolean } | null;
	readonly isEye?: boolean;
}

/**
 * 這組牌是不是「這個牌陣抽得出來的樣子」。訪客的牌在瀏覽器裡抽，登入後要帶進帳號的那一次由瀏覽器傳上來
 * （docs/adr/0001-guest-draws-stay-in-browser.md），後端用這支檢查；瀏覽器把存著的結果讀回來時也用。
 * 規則就是 draw() 一定會做到的事：每個位置一張、照位置順序；每張主牌都有補助牌；主牌、補助牌都是認得的牌，全部不重複；
 * 不用逆位的話每一張都是正位；牌眼最多一張且只能落在主牌位。位置名稱不在這裡管（存之前一律過 normalizeLabels）。
 * 只擋不可能出現的形狀 —— 牌是不是真的隨機抽的驗不出來，也不用驗（偽造只騙到自己）。
 */
export function isValidDrawnCards(spreadKey: SpreadKey, cards: readonly DrawnCardInput[], useReversals: boolean): boolean {
	const positions = getSpread(spreadKey).positions;
	if (cards.length !== positions.length) return false;
	const ids: string[] = [];
	let eyeCount = 0;
	for (const [i, card] of cards.entries()) {
		const position = positions[i]!;
		if (card.positionIndex !== position.index || !card.support) return false;
		if (!useReversals && (card.isReversed || card.support.isReversed)) return false;
		if (card.isEye) {
			if (position.role !== 'main') return false;
			eyeCount++;
			if (eyeCount > 1) return false;
		}
		ids.push(card.cardId, card.support.cardId);
	}
	return ids.every(isCardId) && new Set(ids).size === ids.length;
}
