import type { SpreadKey } from '@tarot/content';

// 從結果頁、歷史紀錄回抽牌頁的連結（docs/reading-rules.md「結果頁的按鈕」）。
// 都帶著那一筆的牌陣：回到表單時牌陣不用重選。抽牌頁讀 ?spread=、?continue=（app/(open)/draw-view.tsx）。

/** 問新的問題：空白的表單，不接在任何一筆後面。 */
export function newQuestionHref(spreadType: SpreadKey) {
	return `/?${new URLSearchParams({ spread: spreadType })}`;
}

/** 換個角度問（不是重問）：下一次抽的接續這一筆，進同一個問題串（沒有串就兩筆一起開一個）。 */
export function anotherAngleHref(reading: { id: string; spreadType: SpreadKey }) {
	return `/?${new URLSearchParams({ continue: reading.id, spread: reading.spreadType })}`;
}
