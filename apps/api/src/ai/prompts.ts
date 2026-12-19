import { getCard, getSpread, positionOf } from '@tarot/content';
import type { AiTurn } from './claude';

// 【鏡像版】這個檔案是範例（stub）：正式站的提示詞原文不公開。
// 匯出的名稱、函式簽名跟正式版一樣，路由與測試照常能跑；系統提示詞換成固定的短句，
// 送給 AI 的內容只保留「牌陣、問題、每張牌」這些資料欄位的排法。

export const READER_ID = 'default-warm';

export const SUPPORT_CARD_RULE = '（範例）補助牌用來輔助理解同一個位置的主牌。';

export const INTERPRET_SYSTEM = `（範例提示詞，非正式站內容）你是塔羅解讀助手，請依使用者提供的牌陣與問題，用繁體中文給出簡短的解讀。
${SUPPORT_CARD_RULE}`;

export const CHAT_SYSTEM = `${INTERPRET_SYSTEM}
（範例）這是解讀之後的追問，請簡短回答。`;

export const MAX_TOKENS = { interpret: 8000, chat: 4000 } as const;

export const CHAT_HISTORY_LIMIT = 20;

interface ReadingForPrompt {
	spreadType: Parameters<typeof getSpread>[0];
	question: string | null;
	note?: string | null;
	useReversals?: boolean;
	cards: {
		positionIndex: number;
		cardId: Parameters<typeof getCard>[0];
		isReversed: boolean;
		support?: { cardId: Parameters<typeof getCard>[0]; isReversed: boolean } | null;
		label?: string | null;
		isEye?: boolean;
	}[];
}

export const NO_REVERSALS_NOTE = '【逆位】（範例）這次占卜不用逆位。';

/** 解讀的 user 訊息：牌陣、問題、每張牌的位置與牌義。 */
export function readingContext(reading: ReadingForPrompt): string {
	const spread = getSpread(reading.spreadType);
	const lines = [`【牌陣】${spread.name}`];
	if (reading.useReversals === false) lines.push(NO_REVERSALS_NOTE);
	if (reading.question) lines.push(`【使用者的問題】${reading.question}`);
	if (reading.note) lines.push(`【使用者的補充說明】${reading.note}`);
	lines.push('【抽到的牌】');
	for (const card of reading.cards) {
		const position = positionOf(reading.spreadType, card);
		const info = getCard(card.cardId);
		const orientation = card.isReversed ? '逆位' : '正位';
		const marks = [position.role === 'feeling' ? '這張是使用者的感受牌' : null, card.isEye ? '牌眼' : null].filter(Boolean);
		const where = position.group ? `位置 ${card.positionIndex + 1}「${position.label}」` : `位置「${position.label}」`;
		lines.push(
			`- ${where}（${position.description}${marks.length > 0 ? `；${marks.join('；')}` : ''}）：${info.nameCht}（${orientation}）`,
			`  關鍵字：${info.keywords.join('、')}；牌義：${card.isReversed ? info.meaningReversed : info.meaningUpright}`
		);
		if (card.support) {
			const support = getCard(card.support.cardId);
			lines.push(`  補助牌：${support.nameCht}（${card.support.isReversed ? '逆位' : '正位'}）`);
		}
	}
	return lines.join('\n');
}

export function interpretMessages(reading: ReadingForPrompt): AiTurn[] {
	return [{ role: 'user', content: `${readingContext(reading)}\n請開始解讀。` }];
}

/** 追問：第一則是「牌陣＋完整解讀」，再接最近的歷史。 */
export function chatMessages(reading: ReadingForPrompt, interpretation: string, history: AiTurn[]): AiTurn[] {
	return [
		{ role: 'user', content: `${readingContext(reading)}\n\n【本次的完整解讀】\n${interpretation}` },
		...history.slice(-CHAT_HISTORY_LIMIT)
	];
}

// ---- 問題串：整串一起分析 ----

export const THREAD_SYSTEM = `（範例提示詞，非正式站內容）你是塔羅解讀助手，請把使用者針對同一件事的多次占卜放在一起看，用繁體中文給出整體的分析。
${SUPPORT_CARD_RULE}`;

export const THREAD_CHAT_SYSTEM = `${THREAD_SYSTEM}
（範例）這是整串分析之後的追問，請簡短回答。`;

export const THREAD_MAX_TOKENS = { analyze: 12000, chat: 4000 } as const;

export const THREAD_INTERPRETATION_LIMIT = 1500;

export const THREAD_READER_ID = 'default-warm-thread';

interface ThreadReadingForPrompt extends ReadingForPrompt {
	createdAt: Date;
	interpretation: string | null;
	afterword?: string | null;
}

export const AFTERWORD_NOTE = '【後記說明】（範例）標著「後記」的段落是事後補寫的發展。';

const taipeiTime = new Intl.DateTimeFormat('zh-TW', {
	timeZone: 'Asia/Taipei',
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
	hour: '2-digit',
	minute: '2-digit',
	hour12: false
});

function gapText(ms: number) {
	const minutes = Math.round(ms / 60_000);
	if (minutes < 60) return `${minutes} 分鐘`;
	const hours = Math.round(minutes / 60);
	return hours < 48 ? `${hours} 小時` : `${Math.round(hours / 24)} 天`;
}

/** 在串裡出現兩次以上的牌（只數主牌）。 */
export function repeatedCards(members: ThreadReadingForPrompt[]) {
	const seen = new Map<string, { nth: number; position: string; isReversed: boolean; useReversals: boolean }[]>();
	members.forEach((reading, index) => {
		const useReversals = reading.useReversals !== false;
		for (const card of reading.cards) {
			const position = positionOf(reading.spreadType, card);
			const hit = { nth: index + 1, position: position.label, isReversed: card.isReversed, useReversals };
			seen.set(card.cardId, [...(seen.get(card.cardId) ?? []), hit]);
		}
	});
	return [...seen]
		.filter(([, hits]) => hits.length > 1)
		.map(([cardId, hits]) => ({ name: getCard(cardId as Parameters<typeof getCard>[0]).nameCht, hits }));
}

/** 整串的 user 訊息：依時間排好的每一筆，最後是重複出現的牌。 */
export function threadContext(title: string, members: ThreadReadingForPrompt[], purpose: string | null = null): string {
	const lines = [`【問題串】${title}（共 ${members.length} 次占卜，依時間排序）`];
	if (purpose) lines.push(`【這次一起看的用意】${purpose}`);
	const noReversals = members.flatMap((reading, index) => (reading.useReversals === false ? [index + 1] : []));
	if (noReversals.length > 0) lines.push(`【逆位】（範例）第 ${noReversals.join('、')} 次不用逆位。`);
	if (members.some((reading) => reading.afterword)) lines.push(AFTERWORD_NOTE);
	members.forEach((reading, index) => {
		const previous = members[index - 1];
		const gap = previous ? `，距離上一次 ${gapText(reading.createdAt.getTime() - previous.createdAt.getTime())}` : '';
		lines.push('', `═══ 第 ${index + 1} 次（${taipeiTime.format(reading.createdAt)}${gap}）═══`, readingContext(reading));
		if (reading.interpretation) {
			const text = reading.interpretation;
			const clipped = text.length > THREAD_INTERPRETATION_LIMIT ? `${text.slice(0, THREAD_INTERPRETATION_LIMIT)}…` : text;
			lines.push(`【這次的單次解讀】\n${clipped}`);
		}
		if (reading.afterword) lines.push(`【後記（問卜者在這次占卜之後補寫的發展）】\n${reading.afterword}`);
	});
	const repeats = repeatedCards(members);
	lines.push('', '【重複出現的牌】');
	if (repeats.length === 0) lines.push('（沒有重複出現的牌）');
	for (const { name, hits } of repeats) {
		const where = hits.map((hit) => `第 ${hit.nth} 次「${hit.position}」${hit.isReversed ? '逆位' : '正位'}`).join('、');
		lines.push(`- ${name}：出現 ${hits.length} 次 —— ${where}`);
	}
	return lines.join('\n');
}

export function threadAnalyzeMessages(title: string, members: ThreadReadingForPrompt[], purpose: string | null = null): AiTurn[] {
	return [{ role: 'user', content: `${threadContext(title, members, purpose)}\n\n請開始分析整串。` }];
}

/** 整串追問：第一則是「整串內容＋整串分析」，再接最近的歷史。 */
export function threadChatMessages(
	title: string,
	members: ThreadReadingForPrompt[],
	analysis: { content: string; purpose: string | null },
	history: AiTurn[]
): AiTurn[] {
	return [
		{ role: 'user', content: `${threadContext(title, members, analysis.purpose)}\n\n【整串分析】\n${analysis.content}` },
		...history.slice(-CHAT_HISTORY_LIMIT)
	];
}
