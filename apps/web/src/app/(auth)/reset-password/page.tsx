import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ResetPasswordView } from './reset-password-view';

export const metadata: Metadata = { title: '重設密碼' };

export default function ResetPasswordPage() {
	// 用 useSearchParams 讀信裡連結帶過來的 token，要包在 Suspense 裡
	return (
		<Suspense>
			<ResetPasswordView />
		</Suspense>
	);
}
