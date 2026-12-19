// 不主推重問（docs/reading-rules.md）：新問題跟最近的紀錄一字不差時，在抽牌鈕下面多一行提醒、附上那一筆的連結。
// 只比「一字不差」（去掉前後空白），不判斷相不相似；照樣可以抽，不擋。
// 這個檔不 import 任何東西，讓 node --test 直接跑得動。

/** 拿最近幾筆來比：抽牌頁本來就要抓最新一筆給「接續上一題」用，順便多抓一些（agent 判斷：20 筆，一兩週的量） */
export const RECENT_FOR_REPEAT = 20;

interface PastReading {
	id: string;
	question: string | null;
}

/** recent 是新的在前；有好幾筆一樣時回最新的那筆。沒寫問題就不比。 */
export function findRepeat<T extends PastReading>(question: string, recent: readonly T[]): T | null {
	const text = question.trim();
	if (!text) return null;
	return recent.find((reading) => reading.question === text) ?? null;
}

/** 連到上次那一筆自己的頁面（/readings/<id>）：每張牌、當時的解讀都在那裡 */
export function repeatHref(reading: PastReading): string {
	return `/readings/${reading.id}`;
}
