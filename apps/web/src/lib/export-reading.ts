import { getCard, getSpread, positionOf } from '@tarot/content';
import type { Reading } from './api';

const NOTES = {
	fact: '這張是對事實／情境的描述。',
	user_feeling: '這張是使用者的感受牌：代表使用者主觀的內心感受，不是對事件的客觀描述。'
} as const;

// 沒用逆位時要講明：不然拿到的人（或 AI）會把「全部正位」讀成牌面特別順（抽牌流程規劃（未公開）「逆位」）
const NO_REVERSALS_NOTE = '這次占卜不用逆位（問卜者自己選的）：每張牌都是正位，不代表牌面特別順利。';

// 跟 AI 解讀的規則同一個定義（apps/api/src/ai/prompts.ts 的 SUPPORT_CARD_RULE、GLOSSARY.md「補助牌」）
const SUPPORT_NOTE =
	'補助牌：沒有自己的意思。一張牌的牌義很多，補助牌只用來指出這張主牌這次是哪一面、以什麼方式呈現；不要把它當成獨立的一張牌另外解讀。';
const EYE_NOTE = '牌眼：抽牌時觸發自動抽牌自行跳出的牌，往往直指這次塔羅問題的核心。';

// 後記是問卜者自己寫的，可以帶出去；講明是占卜之後補寫的，拿到的人（或 AI）才不會當成當時的問題或牌義
const AFTERWORD_NOTE = '後記：問卜者在這次占卜之後補寫的「後來怎麼樣」，是事後實際的發展，不是牌面的一部分。';

/** 把一筆占卜整理成可貼給別人（或 AI）的 JSON 字串：牌、正逆位、有沒有用逆位、牌陣、問題、後記；感受牌特別標註，每張主牌附一張補助牌；不含牌義與關鍵字。 */
export function readingToJson(reading: Reading): string {
	const spread = getSpread(reading.spreadType);
	const cards = [...reading.cards]
		.sort((a, b) => a.positionIndex - b.positionIndex)
		.map((card) => {
			const position = positionOf(reading.spreadType, card);
			const info = getCard(card.cardId);
			const type = position.role === 'feeling' ? 'user_feeling' : 'fact';
			return {
				position: position.label,
				positionDescription: position.description,
				name: info.nameCht,
				nameEn: info.name,
				orientation: card.isReversed ? 'reversed' : 'upright',
				orientationLabel: card.isReversed ? '逆位' : '正位',
				type,
				note: NOTES[type],
				...(card.isEye ? { isEye: true, eyeNote: EYE_NOTE } : {}),
				supportCard: card.support
					? {
							name: getCard(card.support.cardId).nameCht,
							nameEn: getCard(card.support.cardId).name,
							orientation: card.support.isReversed ? 'reversed' : 'upright',
							orientationLabel: card.support.isReversed ? '逆位' : '正位',
							note: SUPPORT_NOTE
						}
					: null
			};
		});

	return JSON.stringify(
		{
			exportedAt: new Date().toISOString(),
			drawnAt: reading.createdAt,
			spread: { key: spread.key, name: spread.name },
			question: reading.question || null,
			// 舊後端回的紀錄沒有這個欄位：只有明確是 false 才算沒用逆位
			useReversals: reading.useReversals !== false,
			...(reading.useReversals === false ? { reversalsNote: NO_REVERSALS_NOTE } : {}),
			legend: { ...NOTES, support: SUPPORT_NOTE, ...(reading.cards.some((card) => card.isEye) ? { eye: EYE_NOTE } : {}) },
			cards,
			// 有寫才帶（舊後端回的紀錄沒有這個欄位，也當成沒寫）
			...(reading.afterword ? { afterword: reading.afterword, afterwordNote: AFTERWORD_NOTE } : {})
		},
		null,
		2
	);
}
