import { failureMessage, NETWORK_ERROR } from './api';

/** 後端 AI 路由的 SSE event（apps/api/src/ai/stream.ts 的 SseEvent）。 */
type SseEvent = { delta?: string; reset?: boolean; done?: boolean; error?: string; code?: string };

const aiMessages: Record<string, string> = {
	AI_NOT_ALLOWED: '你的帳號目前不能使用 AI',
	AI_UNAVAILABLE: 'AI 暫時無法回應，請稍後再試',
	AI_DAILY_LIMIT: '今天的 AI 次數用完了，明天（台北時間午夜過後）再來',
	AI_IN_PROGRESS: 'AI 正在回覆這筆紀錄，請等它說完',
	INTERPRET_FIRST: '要先讓 AI 解讀，才能追問',
	ANALYZE_FIRST: '要先整串一起分析，才能追問',
	THREAD_TOO_SHORT: '問題串至少要有兩筆紀錄，才能整串一起分析'
};

export interface StreamHandlers {
	/** 目前為止的完整文字（每來一段就給一次；模型中途換手時會從頭算） */
	onText: (text: string) => void;
}

/**
 * POST 一支回 SSE 的 API，邊收邊回呼。成功回傳完整文字；失敗回傳給人看的錯誤訊息（不丟例外）。
 * 用 fetch 讀 body，不用 EventSource：EventSource 只能 GET、也不能帶 JSON body。
 */
export async function postStream(
	url: string,
	body: unknown,
	{ onText }: StreamHandlers
): Promise<{ ok: true; text: string } | { ok: false; message: string }> {
	let res: Response;
	try {
		res = await fetch(url, {
			method: 'POST',
			headers: body === undefined ? undefined : { 'content-type': 'application/json' },
			body: body === undefined ? undefined : JSON.stringify(body)
		});
	} catch {
		return { ok: false, message: NETWORK_ERROR };
	}

	// 串流開始前的錯誤是一般的 JSON 回應（401、403、404、409、429…）
	if (!res.ok || !res.body) {
		const clone = res.clone();
		const code = ((await clone.json().catch(() => null)) as { code?: string } | null)?.code;
		return { ok: false, message: (code && aiMessages[code]) || (await failureMessage(res)) };
	}

	let text = '';
	let buffer = '';
	const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
	try {
		for (;;) {
			const { value, done } = await reader.read();
			if (done) break;
			buffer += value;
			// 一個 event 以空行結束；最後一段可能還沒收完，留到下一輪
			const chunks = buffer.split('\n\n');
			buffer = chunks.pop() ?? '';
			for (const chunk of chunks) {
				if (!chunk.startsWith('data: ')) continue;
				const event = JSON.parse(chunk.slice('data: '.length)) as SseEvent;
				if (event.error) return { ok: false, message: (event.code && aiMessages[event.code]) || event.error };
				if (event.reset) text = '';
				if (event.delta) text += event.delta;
				if (event.done) return { ok: true, text };
				onText(text);
			}
		}
	} catch {
		return { ok: false, message: NETWORK_ERROR };
	}
	// 沒收到 done 就斷了（伺服器重啟、網路掉了）。後端多半還是會寫完存檔，稍後重新整理看看
	return { ok: false, message: '連線中斷了，稍後重新整理看看' };
}
