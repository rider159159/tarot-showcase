import { majorArcana } from './major-arcana';
import { minorArcana } from './minor-arcana';
import type { TarotCard } from './types';

/** 78 張牌的 id，literal union。資料庫只存這個字串，打錯字靠這個型別擋（票 09）。 */
export type CardId = (typeof majorArcana)[number]['id'] | (typeof minorArcana)[number]['id'];

export type Card = TarotCard & { readonly id: CardId };

export const allCards: readonly Card[] = [...majorArcana, ...minorArcana];

export const cardIds: readonly CardId[] = allCards.map((card) => card.id);

const cardsById = new Map<string, Card>(allCards.map((card) => [card.id, card]));

export function isCardId(value: string): value is CardId {
	return cardsById.has(value);
}

export function getCard(id: CardId): Card {
	const card = cardsById.get(id);
	if (!card) throw new Error(`Unknown card id: ${id}`);
	return card;
}
