import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';
import { loginHref } from './lib/return-to';

// 沒有 session cookie 的人直接導去登入頁，頁面殼都不必送出去。
// 這只是「樂觀」檢查（看 cookie 在不在，不驗真假）；真正的把關在後端 API，cookie 過期或偽造的會在那裡拿到 401。
// 刻意不做反方向（有 cookie 就把人從 /login 導走）：過期的 cookie 會讓兩邊互踢、無限轉址，那個判斷交給登入頁自己問後端。
// 忘記密碼、重設密碼、驗證 email 都是從信裡點進來的，沒登入也要打得開（#25）
const publicPaths = new Set(['/login', '/register', '/forgot-password', '/reset-password', '/verify-email']);

/** 訪客也能用的頁面（app/(open)/）：抽牌、訪客自己那一次的結果、牌義。 */
function isOpenPath(pathname: string) {
	return pathname === '/' || pathname === '/readings/guest' || /^\/cards(\/|$)/.test(pathname);
}

export function proxy(request: NextRequest) {
	const { pathname, search } = request.nextUrl;
	if (publicPaths.has(pathname) || isOpenPath(pathname) || getSessionCookie(request)) return NextResponse.next();
	return NextResponse.redirect(new URL(loginHref(`${pathname}${search}`), request.url));
}

export const config = {
	// API、Next 自己的檔案、public 底下的靜態檔（卡面圖、icon）都不經過這裡
	matcher: ['/((?!api|_next/static|_next/image|.*\\.[a-z0-9]+$).*)']
};
