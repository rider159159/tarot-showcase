import type { AppType } from '@tarot/api';
import { hc, type InferResponseType } from 'hono/client';
import { loginHref } from './return-to';

/**
 * 自己的後端（Hono）。型別直接從後端的路由推出來，改了 API 這裡就會跟著紅。
 * 同網域，瀏覽器自動帶 session cookie；本機由 next.config.ts 的 rewrites 代到 8787。
 */
export const api = hc<AppType>('/').api;

/** 一筆占卜紀錄（牌只有 cardId，牌名牌義拿 @tarot/content 查）。 */
export type Reading = InferResponseType<typeof api.readings.$post, 201>;

const messages: Record<string, string> = {
	INVALID_REQUEST: '送出的資料有誤，請重新整理後再試',
	NOT_FOUND: '找不到這筆占卜紀錄，可能已經刪除了',
	// 後端的頻率限制（apps/api/src/rate-limit.ts）：抽牌、AI 都可能遇到
	RATE_LIMITED: '操作太頻繁了，請稍等一下再試',
	THREAD_FULL: '這個問題串已經滿了（最多 20 筆），開一個新的串吧'
};

export const NETWORK_ERROR = '連不上伺服器，請稍後再試';

/** 非 2xx 的回應轉成給人看的訊息；401 代表登入過期，直接送回登入頁。 */
export async function failureMessage(res: Response): Promise<string> {
	if (res.status === 401) {
		window.location.assign(loginHref(`${window.location.pathname}${window.location.search}`));
		return '請重新登入';
	}
	const body = (await res.json().catch(() => null)) as { code?: string } | null;
	return (body?.code && messages[body.code]) || '伺服器出了點問題，請稍後再試';
}

/** 問題串列表的一項（筆數、時間範圍、整串分析的狀態）。 */
export type ThreadSummary = InferResponseType<typeof api.threads.$get, 200>['items'][number];
