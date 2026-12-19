import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { ensureAppUser, MAX_DISPLAY_NAME } from './app-user';
import { onResetPassword, onVerifyEmail } from './auth-mail';
import { prisma } from './db';
import { env } from './env';

const DAY = 60 * 60 * 24;

// 兩個都設了才開 Google 登入。登入頁靠 /api/auth-providers 問這個值決定要不要顯示按鈕（Better Auth 沒有列出登入方式的端點）
const google =
	env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } : null;
export const googleEnabled = google !== null;

// 每一項的理由在票 06 的 Answer；這裡只註記票裡沒寫到的細節。
export const auth = betterAuth({
	baseURL: env.BETTER_AUTH_URL,
	secret: env.BETTER_AUTH_SECRET,
	database: prismaAdapter(prisma, { provider: 'postgresql' }),
	emailAndPassword: {
		enabled: true,
		// 忘記密碼（#25）：信在背景寄（auth-mail.ts）。重設成功就把這個人其他的 session 全部登出
		sendResetPassword: onResetPassword,
		revokeSessionsOnPasswordReset: true
	},
	socialProviders: google ? { google } : {},
	session: {
		expiresIn: 30 * DAY,
		// 滾動續期：session 被用到、而且離上次續期超過一天，到期日就推回 30 天後（這是預設值，寫出來是因為滾動靠它）。
		updateAge: DAY,
		// 開了會少打資料庫，代價是撤銷 session 要等快取的 cookie 過期才生效。
		cookieCache: { enabled: false }
	},
	hooks: {
		// 顯示名稱的上限跟註冊頁一樣（MAX_DISPLAY_NAME）：畫面擋了，直接打 API 也要擋。
		// 改名（update-user）前端沒用到，但 Better Auth 開著這個端點，一起擋。
		before: createAuthMiddleware(async (ctx) => {
			if (ctx.path !== '/sign-up/email' && ctx.path !== '/update-user') return;
			const name = (ctx.body as { name?: unknown } | undefined)?.name;
			if (typeof name === 'string' && name.length > MAX_DISPLAY_NAME) {
				throw APIError.from('BAD_REQUEST', { code: 'NAME_TOO_LONG', message: `顯示名稱不能超過 ${MAX_DISPLAY_NAME} 個字元` });
			}
		})
	},
	databaseHooks: {
		user: {
			create: {
				// 這個 hook 在 Better Auth 的交易 commit 之後才跑，丟錯也收不回已經建好的 user，
				// 只會讓註冊回 500、帳號卻已經存在。所以錯誤吞掉記 log，缺的 app_user 由 requireUser 補建。
				after: async (user) => {
					try {
						await ensureAppUser(user);
					} catch (error) {
						console.error(`[auth] 建立 app_user 失敗（user ${user.id}），等第一次呼叫 API 時補建`, error);
					}
				}
			}
		}
	},
	advanced: {
		// 線上是 Cloudflare → Nginx → 這裡，X-Forwarded-For 會有兩段，而 Better Auth 預設只信單一值，
		// 認不出 IP 時限流會退化成所有人共用一個桶。CF-Connecting-IP 是 Cloudflare 每次都會覆寫的單一值。
		ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
		// Better Auth 在 NODE_ENV=test 時預設關掉來源檢查（CSRF 防護）；明寫 false，測試才跟線上走同一套。
		disableOriginCheck: false
	},
	// 驗證 email（#25）：註冊時**不**自動寄。註冊不用驗證、誰都能填別人的 email，一註冊就寄等於讓人借網域亂寄信，
	// 還會吃掉一天 100 封的額度；要驗證的時候（買點數，#28）才請使用者按「寄驗證信」
	emailVerification: {
		sendVerificationEmail: onVerifyEmail,
		sendOnSignUp: false
	},
	// Better Auth 的限流只在 NODE_ENV=production 生效（線上的 Dockerfile 有設）。預設已經是同一個 IP 一分鐘 3 次，
	// 會寄信的兩支再收緊成一小時 5 次
	rateLimit: {
		customRules: {
			'/request-password-reset': { window: 60 * 60, max: 5 },
			'/send-verification-email': { window: 60 * 60, max: 5 }
		}
	}
});
