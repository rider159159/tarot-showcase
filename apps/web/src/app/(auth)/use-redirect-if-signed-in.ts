'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { authClient } from '@/lib/auth-client';

/**
 * 已經登入的人打開登入、註冊頁，直接送回去（照舊站）。
 * 問後端確認 session 真的有效才導 —— 只看 cookie 在不在的話，過期的 cookie 會跟 proxy 互踢、無限轉址。
 */
export function useRedirectIfSignedIn(returnTo: string) {
	const router = useRouter();

	useEffect(() => {
		let cancelled = false;
		authClient
			.getSession()
			.then(({ data }) => {
				if (!cancelled && data) router.replace(returnTo);
			})
			.catch(() => {});
		return () => {
			cancelled = true;
		};
	}, [router, returnTo]);
}
