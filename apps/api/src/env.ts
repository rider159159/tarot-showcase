import { z } from 'zod';

const emailList = z
	.string()
	.default('')
	.transform((list) =>
		list
			.split(',')
			.map((email) => email.trim().toLowerCase())
			.filter(Boolean)
	);

// 啟動時一次驗完環境變數，缺什麼直接講清楚再退出 —— 不要等到第一個請求才在深處爆掉。
const schema = z.object({
	PORT: z.coerce.number().int().positive().default(8787),
	DATABASE_URL: z.string().min(1),
	BETTER_AUTH_SECRET: z.string().min(32, '請用 `openssl rand -base64 32` 生成'),
	BETTER_AUTH_URL: z.url(),
	GOOGLE_CLIENT_ID: z.string().optional(),
	GOOGLE_CLIENT_SECRET: z.string().optional(),

	// ---- AI 解讀與追問（第二版）。沒設 key 就整個關掉，網站其他功能照常 ----
	ANTHROPIC_API_KEY: z.string().optional(),
	// 管理員的 email，逗號分隔（鏡像版沒有後台，管理員判斷見 ai/quota.ts）
	ADMIN_EMAILS: emailList,
	// 每人每天（台北時間）預設最多幾次 AI 回覆（解讀、追問、整串分析合計）；個別使用者可另外設定（app_user.ai_daily_limit）。
	// 【鏡像版】預設值 10 是範例數字，不是正式站的設定
	AI_DAILY_LIMIT: z.coerce.number().int().min(0).default(10),
	AI_MODEL: z.string().default('claude-sonnet-5-5'),

	// ---- 請求頻率限制（rate-limit.ts）。沒設 REDIS_URL 就把計數放記憶體 ----
	REDIS_URL: z.string().optional(),
	// 一個人一分鐘最多抽幾次牌（POST /api/readings）；同一個 IP 是三倍
	RATE_LIMIT_READINGS_PER_MIN: z.coerce.number().int().positive().default(20),
	// 一個人一分鐘最多送幾次 AI 請求（解讀、追問、整串分析，回放存檔的也算）；同一個 IP 是三倍
	RATE_LIMIT_AI_PER_MIN: z.coerce.number().int().positive().default(10),

	// ---- 寄信（mail.ts，#25）。沒設 key 就不寄：開發時印在 console ----
	RESEND_API_KEY: z.string().optional(),
	// 寄件人，網域要先在 Resend 驗證過（Cloudflare 上加 SPF／DKIM）
	MAIL_FROM: z.string().default('塔羅占卜 <noreply@example.com>'),
	// 一天（台北時間）最多寄幾封。Resend 免費方案一天 100 封，留一點餘裕
	MAIL_DAILY_CAP: z.coerce.number().int().positive().default(90),
	// 其中驗證信最多幾封：留給重設密碼的信
	MAIL_VERIFY_DAILY_CAP: z.coerce.number().int().positive().default(30)
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
	console.error(`[api] 環境變數有問題：\n${z.prettifyError(parsed.error)}`);
	process.exit(1);
}

export const env = parsed.data;
