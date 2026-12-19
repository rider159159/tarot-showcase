const BASE = 'http://localhost';

/**
 * 登入後要回去的頁面。只收同網域的路徑，其他一律回首頁 —— 擋 open redirect。
 * 用 URL 解析而不是比字串開頭：'//evil.com'、'/\evil.com' 這種瀏覽器都會當成別的網域。
 */
export function safeReturnTo(raw: string | null | undefined): string {
	if (!raw) return '/';
	try {
		const url = new URL(raw, BASE);
		if (url.origin !== BASE || url.pathname === '/login' || url.pathname === '/register') return '/';
		return `${url.pathname}${url.search}${url.hash}`;
	} catch {
		return '/';
	}
}

/** 登入頁的網址，登入完回到 returnTo。 */
export function loginHref(returnTo: string) {
	const target = safeReturnTo(returnTo);
	return target === '/' ? '/login' : `/login?returnTo=${encodeURIComponent(target)}`;
}
