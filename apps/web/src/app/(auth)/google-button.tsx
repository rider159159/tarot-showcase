'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { authClient } from '@/lib/auth-client';
import { loginHref } from '@/lib/return-to';
import styles from './auth.module.css';

/**
 * 後端有沒有設定 Google 登入（GET /api/auth-providers）。undefined＝還在問。
 * 問不到當沒有：沒設定還顯示、按了只會噴錯。
 */
function useGoogleEnabled() {
	const [enabled, setEnabled] = useState<boolean | undefined>(undefined);
	useEffect(() => {
		let cancelled = false;
		(async () => {
			let google = false;
			try {
				const res = await api['auth-providers'].$get();
				if (res.ok) google = (await res.json()).google;
			} catch {
				// 問不到就不顯示
			}
			if (!cancelled) setEnabled(google);
		})();
		return () => {
			cancelled = true;
		};
	}, []);
	return enabled;
}

/**
 * 用 Google 登入（第一次就是註冊，一樣要在名單裡）。失敗時 Better Auth 會把人導回登入頁並帶 ?error=代碼。
 * 後端沒設定 Google 就整塊不顯示（連「或」的分隔線）。
 */
export function GoogleButton({ returnTo }: { returnTo: string }) {
	const enabled = useGoogleEnabled();
	const [starting, setStarting] = useState(false);
	const [error, setError] = useState(false);

	// 去了 Google 又按「上一頁」回來：瀏覽器可能把整頁原封不動還原（bfcache），連「前往 Google...」的狀態也在，
	// 按鈕就一直是不能按的。從 bfcache 回來（persisted）時把它放開
	useEffect(() => {
		const onPageShow = (event: PageTransitionEvent) => {
			if (event.persisted) setStarting(false);
		};
		window.addEventListener('pageshow', onPageShow);
		return () => window.removeEventListener('pageshow', onPageShow);
	}, []);

	async function start() {
		setStarting(true);
		setError(false);
		try {
			const result = await authClient.signIn.social({
				provider: 'google',
				callbackURL: returnTo,
				errorCallbackURL: loginHref(returnTo)
			});
			if (result.error) throw result.error;
			// 成功的話 client 會自己把瀏覽器導去 Google，停在「前往 Google...」就好
		} catch {
			setError(true);
			setStarting(false);
		}
	}

	if (enabled === false) return null;
	// 還在問的時候先佔好一樣高的位置（看不到、點不到）：線上有設定 Google，問到之後按鈕直接出現在原地，
	// 置中的登入卡片不會突然長高、上下跳一下。沒設定的環境才會晚一點收起來
	const pending = enabled === undefined;

	return (
		<div className={pending ? styles.googlePending : undefined}>
			<div className={styles.divider}>或</div>
			<button type="button" className={`pill ${styles.google}`} onClick={start} disabled={starting || pending}>
				<svg viewBox="0 0 18 18" aria-hidden="true" width="18" height="18">
					<path
						fill="#4285F4"
						d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"
					/>
					<path
						fill="#34A853"
						d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.02-3.7H.96v2.34A9 9 0 0 0 9 18z"
					/>
					<path fill="#FBBC05" d="M3.98 10.72a5.4 5.4 0 0 1 0-3.44V4.94H.96a9 9 0 0 0 0 8.12l3.02-2.34z" />
					<path
						fill="#EA4335"
						d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.94l3.02 2.34C4.68 5.16 6.66 3.58 9 3.58z"
					/>
				</svg>
				{starting ? '前往 Google...' : '使用 Google 登入'}
			</button>
			{error && <p className={`error-text ${styles.googleError}`}>無法開始 Google 登入，請稍後再試。</p>}
		</div>
	);
}
