import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { isAdmin, isAdminEmail } from './ai/quota';
import { ensureAppUser, loginProviders } from './app-user';
import { auth } from './auth';
import type { AppUser } from './generated/prisma/client';

export interface AuthVariables {
	/** Better Auth 的登入身分（email 等）。 */
	user: (typeof auth.$Infer.Session)['user'];
	/** 你自己的使用者；業務資料一律掛在 appUser.id 底下（票 06）。 */
	appUser: AppUser;
	/** 是不是管理員（ai/quota.ts 的 isAdmin）。每個請求算一次，後台與 AI 額度都看它。 */
	isAdmin: boolean;
}

/**
 * 這個請求是誰送的。沒有有效 session 回 null；有的話順便確保 app_user 存在（lazy 補建）。
 * 不用登入也能打的路由（/api/visitor）直接用這支；要登入的路由掛下面的 requireUser。
 */
export async function currentUser(c: Context): Promise<AuthVariables | null> {
	const { headers, response: session } = await auth.api.getSession({
		headers: c.req.raw.headers,
		returnHeaders: true
	});
	// 滾動續期時 Better Auth 會帶回新的 session cookie，要轉給瀏覽器：
	// 不然資料庫的到期日往後推了，瀏覽器的 cookie 還是照登入那天算 30 天就過期。
	for (const cookie of headers?.getSetCookie() ?? []) c.header('Set-Cookie', cookie, { append: true });

	if (!session) return null;

	// 管理員判斷見 ai/quota.ts（鏡像版是範例）
	const email = session.user.email;
	return {
		user: session.user,
		appUser: await ensureAppUser(session.user),
		isAdmin: isAdminEmail(email) && isAdmin(email, await loginProviders(session.user.id))
	};
}

/** 要登入才能用的路由掛這個：沒有有效 session 回 401。 */
export const requireUser = createMiddleware<{ Variables: AuthVariables }>(async (c, next) => {
	const current = await currentUser(c);
	if (!current) return c.json({ code: 'UNAUTHORIZED', message: '請先登入' }, 401);

	c.set('user', current.user);
	c.set('appUser', current.appUser);
	c.set('isAdmin', current.isAdmin);
	await next();
});
