import {
	allCards,
	DECK_SIZE,
	draw,
	getSpread,
	isCardId,
	isValidDrawnCards,
	isValidEyePosition,
	isValidPicks,
	normalizeLabels,
	POSITION_LABEL_MAX,
	rollAutoDraw,
	spreadKeys,
	type CardId
} from '@tarot/content';
import { Hono } from 'hono';
import { z } from 'zod';
import { followUpBody, retryAction } from '../ai/follow-up';
import { chatMessages, CHAT_SYSTEM, interpretMessages, INTERPRET_SYSTEM, MAX_TOKENS, READER_ID } from '../ai/prompts';
import {
	busyBody,
	claimAiReply,
	dailyLimitBody,
	releaseAiClaim,
	replayAsSse,
	requireAi,
	streamAiReply
} from '../ai/stream';
import { env } from '../env';
import { rateLimit } from '../rate-limit';
import { requireUser, type AuthVariables } from '../require-user';
import { ensureThread, resolveThreadTarget, threadFullBody } from '../threads/membership';
import { validate } from '../validate';
import {
	addMessage,
	createReading,
	findReading,
	listMessages,
	listReadings,
	saveInterpretation,
	saveReadingAfterword,
	saveReadingNote,
	softDeleteReading
} from './repository';

// 舊站沒有上限。500 字對一個問題綽綽有餘，擋掉誤貼整篇文章灌資料庫（agent 判斷）
const questionField = z
	.string()
	.trim()
	.max(500)
	.nullish()
	.transform((question) => question || null);

const createBody = z.object({
	// 值域來自 @tarot/content：第一版只有三個牌陣，第二版加牌陣這裡自動跟上
	spreadType: z.enum(spreadKeys),
	question: questionField,
	// 問題串（二選一）：加進某個串，或接續某一筆（那筆有串就加進去，沒有就兩筆一起開一個新串）
	threadId: z.uuid().optional(),
	continueFrom: z.uuid().optional(),
	// 模擬抽牌：使用者在牌海上依序點的主牌位置（不含感受牌，感受牌系統代抽）。不給＝系統直接抽（快速模式）
	picks: z.array(z.number().int().min(0).max(DECK_SIZE - 1)).optional(),
	// 模擬抽牌時若觸發自動抽牌（牌眼），回報落在哪個主牌位；快速模式由後端自行以 0.5%–2% 動態機率判定
	eyePositionIndex: z.number().int().min(0).optional(),
	// 自訂位置名稱（只有六芒星可以）：每個位置一格，空字串或 null＝用預設
	labels: z.array(z.string().max(200).nullable()).optional(),
	// 這次用不用逆位（抽牌表單的開關）。選填、沒帶＝true：部署時還沒重新整理的舊前端不會送這個欄位，照舊有逆位
	useReversals: z.boolean().default(true)
})
	.refine((body) => !(body.threadId && body.continueFrom), { message: 'threadId 與 continueFrom 只能給一個' })
	.refine((body) => !body.picks || isValidPicks(body.spreadType, body.picks), {
		message: 'picks 的張數要等於需要抽的主牌數，而且不能重複'
	})
	.refine((body) => body.eyePositionIndex === undefined || body.picks !== undefined, {
		message: '只有在模擬抽牌（帶 picks）時才能指定 eyePositionIndex'
	})
	.refine((body) => body.eyePositionIndex === undefined || isValidEyePosition(body.spreadType, body.eyePositionIndex), {
		message: 'eyePositionIndex 不是這個牌陣的主牌位'
	})
	.refine((body) => !body.labels || (getSpread(body.spreadType).customLabels && body.labels.length === getSpread(body.spreadType).positions.length), {
		message: '這個牌陣不能自訂位置名稱，或 labels 的格數不對'
	})
	.refine((body) => !body.labels?.some((label) => label && label.trim().length > POSITION_LABEL_MAX), {
		message: `位置名稱最多 ${POSITION_LABEL_MAX} 字`
	});

// 訪客在瀏覽器裡抽的那一次，登入後帶進帳號（docs/adr/0001-guest-draws-stay-in-browser.md）。
// 牌是瀏覽器說了算（偽造只騙到自己，不影響 AI 額度），這裡只擋不可能出現的形狀：isValidDrawnCards
const guestCardId = z.string().refine((value): value is CardId => isCardId(value), { message: '不認得的牌' });
const guestBody = z
	.object({
		spreadType: z.enum(spreadKeys),
		question: questionField,
		useReversals: z.boolean(),
		cards: z
			.array(
				z.object({
					positionIndex: z.number().int().min(0),
					cardId: guestCardId,
					isReversed: z.boolean(),
					support: z.object({ cardId: guestCardId, isReversed: z.boolean() }),
					// 自訂位置名稱：存之前過 normalizeLabels（不能自訂的牌陣一律丟掉、超過字數截掉）
					label: z.string().max(200).nullish(),
					isEye: z.boolean().optional()
				})
			)
			.max(20)
	})
	.refine((body) => isValidDrawnCards(body.spreadType, body.cards, body.useReversals), {
		message: '這幾張牌不是這個牌陣抽得出來的（張數、位置、重複，或不用逆位卻有逆位）'
	});

const listQuery = z.object({
	page: z.coerce.number().int().min(1).default(1),
	pageSize: z.coerce.number().int().min(1).max(50).default(10),
	// 搜尋：比對問題與牌名。空字串當沒搜（agent 判斷：100 字上限，比問題的 500 字短，搜尋用不到那麼長）
	q: z
		.string()
		.trim()
		.max(100)
		.optional()
		.transform((q) => q || undefined)
});

/** 中文或英文牌名含有這段字的牌，例如「權杖」會對到 14 張權杖牌。 */
function cardIdsMatching(text: string): CardId[] {
	const needle = text.toLowerCase();
	return allCards
		.filter((card) => card.nameCht.includes(text) || card.name.toLowerCase().includes(needle))
		.map((card) => card.id);
}

const idParam = z.object({ id: z.uuid() });

// 補充說明：多題解讀時逐題寫的背景（例如價格、用途）。500 字同問題的上限；空字串＝清掉
const noteBody = z.object({
	note: z
		.string()
		.trim()
		.max(500)
		.nullable()
		.transform((note) => note || null)
});

// 後記（GLOSSARY.md「後記」）：事後補寫的「後來怎麼樣」。做法同補充說明（trim、空字串＝清掉），
// 上限 1000 字：要寫的是一段時間之後的發展，比占卜當時的背景（500 字）長一點；一串最多 20 筆，整串分析的 prompt 撐得住（agent 判斷）。
// 前端的輸入框（components/Afterword.tsx）用同一個數字
const AFTERWORD_MAX = 1000;
const afterwordBody = z.object({
	afterword: z
		.string()
		.trim()
		.max(AFTERWORD_MAX)
		.nullable()
		.transform((afterword) => afterword || null)
});

const notFound = { code: 'NOT_FOUND', message: '找不到這筆占卜紀錄' } as const;

const readingsRateLimit = rateLimit('readings', () => env.RATE_LIMIT_READINGS_PER_MIN);
const aiRateLimit = rateLimit('ai', () => env.RATE_LIMIT_AI_PER_MIN);

export const readings = new Hono<{ Variables: AuthVariables }>()
	.use(requireUser)
	// 照舊站：按下抽牌就是一筆紀錄。牌在後端抽（加密級亂數、Fisher-Yates），抽完直接存。
	// 模擬抽牌是選完牌才送出：picks 決定主牌取洗好的牌裡哪幾張，所以點到哪張就是哪張。
	.post('/', readingsRateLimit, validate('json', createBody), async (c) => {
		const appUserId = c.get('appUser').id;
		const { spreadType, question, threadId, continueFrom, picks, eyePositionIndex, labels, useReversals } = c.req.valid('json');
		// 先確認串／前一筆存在，再抽牌：找不到就 404，不留下一筆沒進串的紀錄
		const target = await resolveThreadTarget(appUserId, { threadId, continueFrom });
		if (target === 'not-found') return c.json(notFound, 404);
		if (target === 'full') return c.json(threadFullBody, 409);
		const id = target && (await ensureThread(appUserId, target));
		// 快速模式（沒帶 picks）由後端以 0.5%–2% 動態機率判定是否觸發自動抽牌（牌眼）；
		// 模擬抽牌（帶 picks）則沿用現場抽牌觸發的結果。
		const resolvedEye = picks ? (eyePositionIndex ?? null) : rollAutoDraw(spreadType, { hasQuestion: Boolean(question) }).positionIndex;
		const cards = draw(spreadType, { picks, labels, useReversals, eyePositionIndex: resolvedEye });
		const reading = await createReading(appUserId, { spreadType, question, cards, threadId: id, useReversals });
		return c.json(reading, 201);
	})
	// 訪客的那一次帶進帳號：只有他在結果頁按了「登入看 AI 解讀」、登入回來，瀏覽器才會打這一支（ADR 0001）。
	// 存好就是一筆普通的紀錄（時間是存進來的時間），之後解讀、追問、加進問題串都一樣。
	.post('/guest', readingsRateLimit, validate('json', guestBody), async (c) => {
		const { spreadType, question, useReversals, cards } = c.req.valid('json');
		const labels = normalizeLabels(
			spreadType,
			cards.map((card) => card.label)
		);
		const reading = await createReading(c.get('appUser').id, {
			spreadType,
			question,
			useReversals,
			cards: cards.map(({ positionIndex, cardId, isReversed, support, isEye }, i) => ({
				positionIndex,
				cardId,
				isReversed,
				support,
				label: labels[i] ?? null,
				isEye: Boolean(isEye)
			}))
		});
		return c.json(reading, 201);
	})
	.get('/', validate('query', listQuery), async (c) => {
		const { page, pageSize, q } = c.req.valid('query');
		const search = q ? { text: q, cardIds: cardIdsMatching(q) } : undefined;
		const { items, totalCount } = await listReadings(c.get('appUser').id, { page, pageSize, search });
		return c.json({ items, totalCount, page, pageSize });
	})
	.get('/:id', validate('param', idParam), async (c) => {
		const reading = await findReading(c.get('appUser').id, c.req.valid('param').id);
		// 狀態碼寫明，前端 hc 用 res.status 判斷時型別才縮得下來
		return reading ? c.json(reading, 200) : c.json(notFound, 404);
	})
	.patch('/:id', validate('param', idParam), validate('json', noteBody), async (c) => {
		const reading = await saveReadingNote(c.get('appUser').id, c.req.valid('param').id, c.req.valid('json').note);
		return reading ? c.json(reading, 200) : c.json(notFound, 404);
	})
	// 後記獨立一支，不塞進上面的 PATCH：舊後端的 z.object 會默默丟掉不認得的欄位，部署時新前端把後記跟補充說明一起
	// PATCH 到舊後端，會回 200 卻沒存到後記；獨立的路徑在舊後端是 404，前端看得到失敗（草稿留在輸入框裡）
	.put('/:id/afterword', validate('param', idParam), validate('json', afterwordBody), async (c) => {
		const reading = await saveReadingAfterword(c.get('appUser').id, c.req.valid('param').id, c.req.valid('json').afterword);
		return reading ? c.json(reading, 200) : c.json(notFound, 404);
	})
	.delete('/:id', validate('param', idParam), async (c) => {
		const deleted = await softDeleteReading(c.get('appUser').id, c.req.valid('param').id);
		return deleted ? c.body(null, 204) : c.json(notFound, 404);
	})
	// ---- AI（第二版 M1 解讀、M3 追問）。回應是 SSE，格式見 ai/stream.ts ----
	.post('/:id/interpret', validate('param', idParam), aiRateLimit, requireAi, async (c) => {
		const appUserId = c.get('appUser').id;
		const reading = await findReading(appUserId, c.req.valid('param').id);
		if (!reading) return c.json(notFound, 404);
		// 冪等：解讀過就直接回存檔的內容，不再花錢
		if (reading.interpretation) return replayAsSse(c, reading.interpretation);
		const claim = await claimAiReply(c, reading.id);
		if (claim === 'limit') return c.json(dailyLimitBody, 429);
		if (claim === 'busy') return c.json(busyBody, 409);

		return streamAiReply(
			c,
			claim,
			{ system: INTERPRET_SYSTEM, messages: interpretMessages(reading), maxTokens: MAX_TOKENS.interpret },
			async (text) => {
				await saveInterpretation(appUserId, reading.id, text, READER_ID);
			}
		);
	})
	.get('/:id/messages', validate('param', idParam), async (c) => {
		const appUserId = c.get('appUser').id;
		const reading = await findReading(appUserId, c.req.valid('param').id);
		if (!reading) return c.json(notFound, 404);
		return c.json({ items: await listMessages(appUserId, reading.id) }, 200);
	})
	.post('/:id/messages', validate('param', idParam), validate('json', followUpBody), aiRateLimit, requireAi, async (c) => {
		const appUserId = c.get('appUser').id;
		const reading = await findReading(appUserId, c.req.valid('param').id);
		if (!reading) return c.json(notFound, 404);
		if (!reading.interpretation) return c.json({ code: 'INTERPRET_FIRST', message: '要先讓 AI 解讀，才能追問' }, 400);
		const { content, retry } = c.req.valid('json');
		// 重試而且回答其實已經存好了：回放就好。放在拿額度之前，額度剛好用完的人也拿得到
		if (retry) {
			const action = retryAction(content, await listMessages(appUserId, reading.id));
			if (typeof action === 'object') return replayAsSse(c, action.replay);
		}
		const claim = await claimAiReply(c, reading.id);
		if (claim === 'limit') return c.json(dailyLimitBody, 429);
		if (claim === 'busy') return c.json(busyBody, 409);

		let history;
		try {
			// 拿到鎖之後才決定：這時不會有別的回覆同時在寫這筆紀錄，看到的就是定案的樣子
			const action = retry ? retryAction(content, await listMessages(appUserId, reading.id)) : 'ask';
			if (typeof action === 'object') {
				await releaseAiClaim(claim);
				return replayAsSse(c, action.replay);
			}
			// 先存使用者的問題：AI 失敗時問題還在，重新整理也看得到自己問過什麼，可以按重試（重試時問題已經在了，不再存）
			if (action === 'ask') await addMessage(appUserId, reading.id, 'user', content);
			history = await listMessages(appUserId, reading.id);
		} catch (error) {
			await releaseAiClaim(claim);
			throw error;
		}

		const turns = history.map(({ role, content }) => ({ role, content }));
		return streamAiReply(
			c,
			claim,
			{ system: CHAT_SYSTEM, messages: chatMessages(reading, reading.interpretation, turns), maxTokens: MAX_TOKENS.chat },
			async (text) => {
				await addMessage(appUserId, reading.id, 'assistant', text);
			}
		);
	});
