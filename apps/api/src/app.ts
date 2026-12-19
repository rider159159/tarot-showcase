import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { aiConfigured } from './ai/claude';
import { aiUsage } from './ai/quota';
import { aiAccess } from './ai/stream';
import { auth, googleEnabled } from './auth';
import { env } from './env';
import { readings } from './readings/routes';
import { currentUser, requireUser, type AuthVariables } from './require-user';
import { threads } from './threads/routes';

/** 「我是誰」的內容：/api/me（要登入）跟 /api/visitor（訪客回 null）回的是同一份。 */
async function meBody({ user, appUser, isAdmin }: AuthVariables) {
	return {
		id: appUser.id,
		displayName: appUser.displayName,
		email: user.email,
		// ai：看不看得到 AI 按鈕（沒設 key，或後台把上限設成 0 就是 false）
		ai: aiAccess(appUser, isAdmin) === 'enabled',
		// 今天（台北時間）用了幾次 AI、上限（null＝不限）
		aiUsage: await aiUsage(appUser, isAdmin),
		// 是不是管理員（鏡像版沒有後台，管理員判斷是範例，一律是 false）
		isAdmin
	};
}

// 前後端同網域：Nginx 把 /api/* 送來這裡（票 10），所以整個 app 掛在 /api 底下。
export const app = new Hono()
	.basePath('/api')
	.get('/health', (c) => c.json({ status: 'ok' as const }))
	// 登入、註冊頁問「有哪些登入方式」：沒設定 Google 就不顯示 Google 按鈕。不用登入
	.get('/auth-providers', (c) => c.json({ google: googleEnabled }))
	// 訪客的結果頁問「登入之後有沒有 AI 可以用、一天幾次」：沒設 key（或預設上限是 0）就不放「登入看 AI 解讀」。不用登入
	.get('/features', (c) => c.json({ ai: aiConfigured && env.AI_DAILY_LIMIT > 0, aiDailyLimit: env.AI_DAILY_LIMIT }))
	// 註冊、登入、登出、Google callback 全是 Better Auth 的端點，它預設的 basePath 就是 /api/auth。
	.on(['GET', 'POST'], '/auth/*', (c) => auth.handler(c.req.raw))
	.get('/me', requireUser, async (c) => c.json(await meBody({ user: c.get('user'), appUser: c.get('appUser'), isAdmin: c.get('isAdmin') })))
	// 不用登入也能用的頁面（抽牌、訪客的結果、牌義）問「現在是誰在看」：內容跟 /api/me 一樣，只差沒登入時回 null（200）。
	// 不用 /api/me 的 401 來判斷訪客：那樣每個訪客打開首頁，瀏覽器的 console 都會留一條紅色的錯誤
	.get('/visitor', async (c) => {
		const current = await currentUser(c);
		return c.json(current ? await meBody(current) : null);
	})
	.route('/readings', readings)
	.route('/threads', threads);

// 錯誤一律回 { code, message }，跟 Better Auth 同一個形狀，前端只要認一種。
app.notFound((c) => c.json({ code: 'NOT_FOUND', message: '沒有這個 API' }, 404));

app.onError((error, c) => {
	// Hono 自己丟的 4xx（例如 JSON 格式壞掉）是請求的問題，照它的狀態碼回
	if (error instanceof HTTPException && error.status < 500) {
		return c.json({ code: 'INVALID_REQUEST', message: error.message }, error.status);
	}
	console.error('[api]', error);
	return c.json({ code: 'INTERNAL_ERROR', message: '伺服器出了點問題，請稍後再試' }, 500);
});

/** 給前端 hc<AppType>() 用的型別（第 4 段）。 */
export type AppType = typeof app;
