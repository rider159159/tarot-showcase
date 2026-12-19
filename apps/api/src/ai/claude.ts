import Anthropic from '@anthropic-ai/sdk';
import { env } from '../env';

// 整個專案只有這個檔案碰 Anthropic SDK。測試用 vi.mock 換掉它，不會真的打 API。

export interface AiTurn {
	role: 'user' | 'assistant';
	content: string;
}

export interface AiRequest {
	system: string;
	messages: AiTurn[];
	/** 思考（adaptive thinking）也算在這裡面，所以比要的字數寬鬆很多 */
	maxTokens: number;
}

export interface AiStreamHandlers {
	/** 一段新生成的文字 */
	onText: (text: string) => Promise<void>;
	/** 模型中途換手（server-side fallback）：之前送出的文字作廢，從頭重來 */
	onReset: () => Promise<void>;
}

export type AiErrorCode = 'AI_UNAVAILABLE' | 'AI_REFUSED';

export class AiError extends Error {
	constructor(
		readonly code: AiErrorCode,
		message: string,
		options?: ErrorOptions
	) {
		super(message, options);
	}
}

// SDK 預設會對 429／5xx／連線錯誤重試 2 次。逾時給 2 分鐘：串流中只要有字在跑就不會斷
const client = env.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: 120_000 }) : null;

export const aiConfigured = client !== null;

/** 串流呼叫 Claude，邊生成邊回呼 onText；回傳最後完整的文字。失敗一律丟 AiError。 */
export async function streamReply(request: AiRequest, handlers: AiStreamHandlers): Promise<string> {
	if (!client) throw new AiError('AI_UNAVAILABLE', '伺服器沒有設定 ANTHROPIC_API_KEY');

	let text = '';
	try {
		const stream = client.beta.messages.stream({
			model: env.AI_MODEL,
			max_tokens: request.maxTokens,
			// 對話型的回覆用 low：品質夠、回得快、思考的 token 少（Sonnet 5.5 預設是 high）
			output_config: { effort: 'low' },
			// 自動快取到最後一個區塊：追問時「牌陣＋解讀」那一大段前綴會命中快取，輸入變成一折
			cache_control: { type: 'ephemeral' },
			// 被安全分類器擋下時，由伺服器自動換模型重跑（照官方建議預設開；塔羅內容幾乎碰不到）
			betas: ['server-side-fallback-2026-07-01'],
			fallbacks: 'default',
			system: request.system,
			messages: request.messages
		});

		for await (const event of stream) {
			if (event.type === 'content_block_start' && event.content_block.type === 'fallback') {
				text = '';
				await handlers.onReset();
			} else if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
				text += event.delta.text;
				await handlers.onText(event.delta.text);
			}
		}

		const message = await stream.finalMessage();
		if (message.stop_reason === 'refusal') {
			throw new AiError('AI_REFUSED', `模型拒絕回答（${message.stop_details?.category ?? '未分類'}）`);
		}
	} catch (error) {
		if (error instanceof AiError) throw error;
		// 401（key 錯）、429（額度或速率）、5xx、連線斷掉：對使用者都是「AI 暫時不能用」，細節留在後端 log
		console.error('[ai]', error);
		throw new AiError('AI_UNAVAILABLE', 'AI 呼叫失敗', { cause: error });
	}

	if (!text.trim()) throw new AiError('AI_UNAVAILABLE', 'AI 沒有回任何文字');
	return text;
}
