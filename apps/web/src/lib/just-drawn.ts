import type { Reading } from './api';

// 剛抽完的那一筆。抽牌頁抽完就換到結果頁（/readings/<id>），結果頁先拿這裡的畫出來，
// 不用等它再跟後端要一次 —— 翻完牌接著就是結果，中間不會閃一下「讀取中」。
// 只是讓畫面接得上：結果頁照樣會跟後端再要一次最新的（之後解讀過、寫了後記、被刪掉，都以後端為準）。
let last: Reading | null = null;

export function rememberReading(reading: Reading) {
	last = reading;
}

export function recallReading(id: string): Reading | null {
	return last?.id === id ? last : null;
}
