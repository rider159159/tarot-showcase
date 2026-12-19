import { isSpreadKey, isValidDrawnCards, type DrawnCard, type SpreadKey, type SupportCard } from '@tarot/content';
import type { Reading } from './api';

// 訪客（沒登入）抽的那一次（docs/adr/0001-guest-draws-stay-in-browser.md）：牌在瀏覽器裡抽，問題跟牌都不上傳。
// 結果只放在這個分頁的 sessionStorage：重新整理還在，關掉分頁就沒有了；再抽一次就換成新的那一次。
// 唯一會送出去的時候：在結果頁按「登入看 AI 解讀」，登入回來由瀏覽器把這一次傳上去存成紀錄（POST /api/readings/guest）。

/** 訪客看結果的頁面。不是後端的紀錄，所以沒有自己的 id。 */
export const GUEST_READING_PATH = '/readings/guest';
/** 登入完回到這裡，就把這一次存成紀錄。 */
export const GUEST_CLAIM_PATH = `${GUEST_READING_PATH}?claim=1`;

const KEY = 'tarot:guest-reading';

/** 跟後端的一筆紀錄同一個形狀（ReadingDisplay、複製結果直接拿來用）；每張牌一定有補助牌。 */
export type GuestReading = Omit<Reading, 'cards'> & { cards: (DrawnCard & { support: SupportCard })[] };

export function makeGuestReading(input: { spreadType: SpreadKey; question: string; useReversals: boolean; cards: DrawnCard[] }): Reading {
	return {
		id: 'guest',
		spreadType: input.spreadType,
		question: input.question.trim() || null,
		createdAt: new Date().toISOString(),
		cards: input.cards,
		interpretation: null,
		threadId: null,
		note: null,
		noteUpdatedAt: null,
		useReversals: input.useReversals,
		afterword: null,
		afterwordUpdatedAt: null
	};
}

export function saveGuestReading(reading: Reading | null) {
	try {
		if (reading) sessionStorage.setItem(KEY, JSON.stringify(reading));
		else sessionStorage.removeItem(KEY);
	} catch {
		// 存不了（例如瀏覽器關掉了儲存空間）：結果頁會說找不到，重抽一次就好
	}
}

/** sessionStorage 裡存的原樣（給 useSyncExternalStore 當 snapshot：同樣的內容要回同一個值，所以回字串）。 */
export function readGuestReadingRaw(): string | null {
	try {
		return sessionStorage.getItem(KEY);
	} catch {
		return null;
	}
}

/** 讀回來的時候對一次形狀：存的東西被改壞、或是舊版存的，就當成沒有。 */
export function parseGuestReading(raw: string | null): GuestReading | null {
	if (!raw) return null;
	try {
		const reading = JSON.parse(raw) as Reading;
		const ok =
			isSpreadKey(reading.spreadType) &&
			Array.isArray(reading.cards) &&
			isValidDrawnCards(reading.spreadType, reading.cards, reading.useReversals !== false) &&
			(reading.question === null || typeof reading.question === 'string') &&
			typeof reading.createdAt === 'string';
		return ok ? (reading as GuestReading) : null;
	} catch {
		return null;
	}
}
