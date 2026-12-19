import { z } from 'zod';

// 單筆追問（readings/routes.ts）與整串追問（threads/routes.ts）共用的規則。

/**
 * 追問的 body。content：問題（1000 字內，AI 功能設計文件（未公開） 第 3 節的 INVALID_MESSAGE；這裡用統一的 INVALID_REQUEST）。
 * retry：這是「重試」—— 同一個問題剛剛送過、沒拿到回答（AI 失敗、連線斷了），不是又問一次一樣的話。
 */
export const followUpBody = z.object({
	content: z.string().trim().min(1).max(1000),
	retry: z.boolean().optional()
});

type Turn = { role: 'user' | 'assistant'; content: string };

/**
 * 重試的時候，照目前存著的追問紀錄決定要做什麼（問題是先存、再呼叫 AI 的，所以失敗之後有三種可能）：
 * - 'answer'：問題存了、還沒有回答（AI 失敗）→ 直接回答它，不再存一次。不然紀錄裡會多一則一模一樣的問題
 * - { replay }：問題存了、回答其實也寫完了（瀏覽器中途斷線，後端照樣跑完）→ 回放存檔，不再花一次額度
 * - 'ask'：問題根本沒送到（送出的當下就斷線）→ 當成新的問題，照平常存起來再回答
 */
export function retryAction(content: string, history: readonly Turn[]): 'ask' | 'answer' | { replay: string } {
	const last = history.at(-1);
	const previous = history.at(-2);
	if (last?.role === 'user' && last.content === content) return 'answer';
	if (last?.role === 'assistant' && previous?.role === 'user' && previous.content === content) return { replay: last.content };
	return 'ask';
}
