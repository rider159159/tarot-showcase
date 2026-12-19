import { allCards, type Card } from './cards';
import type { Suit } from './types';

/** 四個花色的中文名，跟牌名一致（權杖一、聖杯侍者、寶劍國王、錢幣十）。 */
export const suitNames: Record<Suit, string> = {
	wands: '權杖',
	cups: '聖杯',
	swords: '寶劍',
	pentacles: '錢幣'
};

const suits = ['wands', 'cups', 'swords', 'pentacles'] as const satisfies readonly Suit[];

export type CardGroupKey = 'major' | Suit;

export interface CardGroup {
	/** 也是牌義列表上那一組的錨點（/cards#wands） */
	readonly key: CardGroupKey;
	readonly name: string;
	readonly cards: readonly Card[];
}

/**
 * 牌義頁（/cards）的分組：大阿爾克那一組，小阿爾克那照花色分四組。
 * 組內照 allCards 的順序（號碼由小到大），整副的順序也就是牌義頁「上一張／下一張」的順序。
 */
export const cardGroups: readonly CardGroup[] = [
	{ key: 'major', name: '大阿爾克那', cards: allCards.filter((card) => card.arcana === 'major') },
	...suits.map((suit) => ({ key: suit, name: suitNames[suit], cards: allCards.filter((card) => card.suit === suit) }))
];

/** 這張牌在哪一組 */
export function cardGroupOf(card: Card): CardGroup {
	return cardGroups.find((group) => group.cards.includes(card))!;
}
