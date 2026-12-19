import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { streamSSE } from 'hono/streaming';
import type { AuthVariables } from '../require-user';
import type { AppUser } from '../generated/prisma/client';
import { dailyLimitOf, releaseAiHold, reserveAiReply } from './quota';
import { AiError, aiConfigured, streamReply, type AiErrorCode, type AiRequest } from './claude';

/**
 * SSE 的每個 event 都是一行 `data: {JSON}`，沒有具名 event（AI 功能設計文件（未公開） 第 2 節）。
 * 文件的三種形狀之外多一個 reset：模型中途換手（server-side fallback）時，前面送出的字作廢。
 */
export type SseEvent = { delta: string } | { reset: true } | { done: true } | { error: string; code: string };

const errorMessages: Record<AiErrorCode | 'INTERNAL_ERROR', string> = {
	AI_UNAVAILABLE: 'AI 暫時無法回應，請稍後再試',
	AI_REFUSED: 'AI 沒辦法回答這個問題，換個問法試試',
	INTERNAL_ERROR: '伺服器出了點問題，請稍後再試'
};

/** 這個人能不能用 AI。沒設 key＝整個關掉；登入的人都能用，除非後台把他的每日上限設成 0。 */
export function aiAccess(appUser: Pick<AppUser, 'aiDailyLimit'>, admin: boolean): 'enabled' | 'not-configured' | 'not-allowed' {
	if (!aiConfigured) return 'not-configured';
	return dailyLimitOf(appUser, admin) === 0 ? 'not-allowed' : 'enabled';
}

/** 要用 AI 的路由掛在 requireUser 後面。 */
export const requireAi = createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
	// 正在關機（部署換版）：新的 AI 回覆寫不完就會被砍，不如請人等幾秒，換好版再按
	if (draining) return c.json({ code: 'AI_UNAVAILABLE', message: '網站正在更新，請等幾秒再試一次' }, 503);
	const access = aiAccess(c.get('appUser'), c.get('isAdmin'));
	if (access === 'not-configured') return c.json({ code: 'AI_UNAVAILABLE', message: '這個網站沒有開啟 AI 功能' }, 503);
	if (access === 'not-allowed') return c.json({ code: 'AI_NOT_ALLOWED', message: '你的帳號沒有開通 AI 功能' }, 403);
	await next();
});

export const dailyLimitBody = { code: 'AI_DAILY_LIMIT', message: '今天的 AI 次數用完了，明天（台北時間午夜過後）再來' } as const;

// 同一筆紀錄同時只能跑一個 AI 請求（連點兩下、開兩個分頁）。後端只有一個容器，記在記憶體就夠（agent 判斷）
// 問題串用串的 id 當鎖（同樣是 UUID，不會跟紀錄撞）。跨紀錄的每日額度不靠這把鎖，靠資料庫的預扣（ai/quota.ts）
const busyReadings = new Set<string>();

function tryLockReading(readingId: string) {
	if (busyReadings.has(readingId)) return false;
	busyReadings.add(readingId);
	return true;
}

/** 開始一次 AI 回覆要拿到的兩樣東西：這筆紀錄的鎖、今天額度的預扣（不限次數的人沒有預扣）。 */
export interface AiClaim {
	lockId: string;
	holdId: string | null;
}

// 還在跑的 AI 回覆（拿到了、還沒放掉的 claim）。關機時要知道還有誰在跑、哪些預扣要退（drainAiReplies）
const activeClaims = new Set<AiClaim>();
let draining = false;

/**
 * 要呼叫 AI 之前先拿：這筆紀錄的鎖＋預扣一次額度。
 * 回 'busy'＝這筆正在跑（409）、'limit'＝今天用完了（429），兩種都什麼都沒佔。
 * 拿到之後一定要交給 streamAiReply（它結束時會放掉）；還沒交出去就出錯，自己呼叫 releaseAiClaim。
 */
export async function claimAiReply(c: Context<{ Variables: AuthVariables }>, lockId: string): Promise<AiClaim | 'busy' | 'limit'> {
	const limit = dailyLimitOf(c.get('appUser'), c.get('isAdmin'));
	if (!tryLockReading(lockId)) return 'busy';
	try {
		const holdId = limit === null ? null : await reserveAiReply(c.get('appUser').id, limit);
		if (limit === null || holdId) {
			const claim = { lockId, holdId };
			activeClaims.add(claim);
			return claim;
		}
	} catch (error) {
		busyReadings.delete(lockId);
		throw error;
	}
	busyReadings.delete(lockId);
	return 'limit';
}

/** 放掉鎖、刪掉預扣。刪失敗只記 log：預扣會自己過期，不要讓它蓋掉原本的回應。 */
export async function releaseAiClaim(claim: AiClaim) {
	// 已經放過就不再放一次：關機時 drainAiReplies 先退了預扣，回覆自己結束時又會走到這裡
	if (!activeClaims.delete(claim)) return;
	busyReadings.delete(claim.lockId);
	if (!claim.holdId) return;
	try {
		await releaseAiHold(claim.holdId);
	} catch (error) {
		console.error('[ai] 刪除額度預扣失敗', error);
	}
}

/**
 * 關機前呼叫（index.ts）：不再開新的 AI 回覆，等還在跑的寫完、存完，最多等 timeoutMs。
 * 等不到的把預扣退掉 —— 不退的話，被部署砍掉的那次回覆會佔住那個人一次額度，直到預扣過期（AI_HOLD_TTL_MS，15 分鐘），
 * 額度少的人會很有感。回傳來不及寫完的有幾個。
 */
export async function drainAiReplies(timeoutMs: number) {
	draining = true;
	const deadline = Date.now() + timeoutMs;
	while (activeClaims.size > 0 && Date.now() < deadline) {
		await new Promise((resolve) => setTimeout(resolve, 50));
	}
	const unfinished = [...activeClaims];
	await Promise.all(unfinished.map(releaseAiClaim));
	return unfinished.length;
}

/** 只給測試用：drainAiReplies 之後把「關機中」的狀態清掉，下一條測試才能照常用 AI。 */
export function resetDrainingForTest() {
	draining = false;
}

export const busyBody = { code: 'AI_IN_PROGRESS', message: 'AI 正在回覆這筆紀錄，請等它說完' } as const;

/** 已經有的文字直接用 SSE 一次送完（例如已經解讀過）：前端只要認一種回應格式。 */
export function replayAsSse(c: Context, text: string) {
	return sse(c, async (send) => {
		await send({ delta: text });
		await send({ done: true });
	});
}

/**
 * 呼叫 Claude 並把文字邊生成邊用 SSE 推給瀏覽器；生成完呼叫 save 存檔，最後送 done。
 * 瀏覽器中途關掉也照樣跑完、照樣存，下次打開就看得到完整的內容。
 * 串流開始後 HTTP 狀態碼已經送出，錯誤只能用 {"error"} event 傳（Hono 的 onError 接不到這裡面的錯）。
 */
export function streamAiReply(c: Context, claim: AiClaim, request: AiRequest, save: (text: string) => Promise<void>) {
	return sse(c, async (send) => {
		let failure: AiErrorCode | 'INTERNAL_ERROR' | null = null;
		try {
			const text = await streamReply(request, {
				onText: (delta) => send({ delta }),
				onReset: () => send({ reset: true })
			});
			await save(text);
		} catch (error) {
			failure = error instanceof AiError ? error.code : 'INTERNAL_ERROR';
			if (!(error instanceof AiError)) console.error('[ai]', error);
		} finally {
			// 存完（或失敗）就放：不等最後一個 event 送出去。瀏覽器讀得慢、沒在讀時，送 event 會卡住，鎖跟預扣不能陪它卡
			await releaseAiClaim(claim);
		}
		await send(failure ? { error: errorMessages[failure], code: failure } : { done: true });
	});
}

function sse(c: Context, run: (send: (event: SseEvent) => Promise<void>) => Promise<void>) {
	// Nginx 看到這個 header 就不 buffer，字才會一段一段到瀏覽器（AI 功能設計文件（未公開） 第 2 節）
	c.header('X-Accel-Buffering', 'no');
	const response = streamSSE(c, (stream) =>
		run(async (event) => {
			if (stream.aborted) return;
			try {
				await stream.writeSSE({ data: JSON.stringify(event) });
			} catch {
				// 瀏覽器斷線：不用再送，生成與存檔照常
			}
		})
	);
	// no-transform：叫中間層別壓縮。本機開發時 Next 的 rewrites 代理會 gzip，整段壓完才送，字就變成最後一次全吐（實測過）；
	// Cloudflare 也看這個 header。streamSSE 自己會設 no-cache，所以在它之後改
	response.headers.set('Cache-Control', 'no-cache, no-transform');
	return response;
}
