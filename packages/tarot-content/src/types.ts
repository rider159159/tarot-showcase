export type Arcana = 'major' | 'minor';
export type Suit = 'wands' | 'cups' | 'swords' | 'pentacles';

export interface TarotCard {
	readonly id: string;
	readonly name: string;
	readonly nameCht: string;
	readonly arcana: Arcana;
	readonly suit?: Suit;
	readonly number: number;
	readonly meaningUpright: string;
	readonly meaningReversed: string;
	readonly keywords: readonly string[];
}
