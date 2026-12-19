import { getCard, getSpread, positionOf } from '@tarot/content';
import type { Reading } from './api';
import { formatDateTime } from './format';

// 問題串的「整串複製」：純文字，貼到 LINE、筆記或其他 AI 都能直接讀。
// 只放使用者自己的東西（問題、補充說明、抽到的牌、後記），不放 AI 的解讀。

type CopyReading = Pick<Reading, 'question' | 'note' | 'createdAt' | 'spreadType' | 'cards' | 'useReversals' | 'afterword'>;

const questionOf = (reading: CopyReading) => reading.question || '（沒寫問題）';
const orientation = (isReversed: boolean) => (isReversed ? '逆位' : '正位');

/** 只有題目：一題一行，依時間編號 */
export function threadQuestionsText(title: string, readings: CopyReading[]): string {
	return [`問題串：${title}`, ...readings.map((reading, index) => `${index + 1}. ${questionOf(reading)}`)].join('\n');
}

/** 每題的時間、補充說明、牌陣、有沒有用逆位與每個位置的牌（含補助牌），最後是後記 */
export function threadSpreadsText(title: string, readings: CopyReading[]): string {
	const blocks = readings.map((reading, index) => {
		const spread = getSpread(reading.spreadType);
		const lines = [`【第 ${index + 1} 題】${questionOf(reading)}`, `時間：${formatDateTime(reading.createdAt)}`];
		if (reading.note) lines.push(`補充說明：${reading.note}`);
		lines.push(`牌陣：${spread.name}`);
		// 沒用逆位的那題講明，不然拿到的人會把全部正位當成牌面特別順（舊後端沒有這個欄位：只有明確 false 才算）
		if (reading.useReversals === false) lines.push('逆位：這題沒有用逆位，每張牌都是正位。');
		for (const card of reading.cards) {
			const position = positionOf(reading.spreadType, card).label;
			const eye = card.isEye ? '【牌眼】' : '';
			const support = card.support ? `／補助牌：${getCard(card.support.cardId).nameCht}（${orientation(card.support.isReversed)}）` : '';
			lines.push(`- ${position}${eye}：${getCard(card.cardId).nameCht}（${orientation(card.isReversed)}）${support}`);
		}
		// 後記是問卜者自己事後補寫的，照時間的順序排在牌後面（舊後端沒有這個欄位，沒寫一樣不出現）
		if (reading.afterword) lines.push(`後記（事後補寫）：${reading.afterword}`);
		return lines.join('\n');
	});
	return [`問題串：${title}（共 ${readings.length} 題）`, ...blocks].join('\n\n');
}
