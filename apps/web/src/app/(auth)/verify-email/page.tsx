import type { Metadata } from 'next';
import { Suspense } from 'react';
import { VerifyEmailView } from './verify-email-view';

export const metadata: Metadata = { title: '驗證 email' };

export default function VerifyEmailPage() {
	// 用 useSearchParams 讀驗證結果（?status=ok 或 ?error=代碼），要包在 Suspense 裡
	return (
		<Suspense>
			<VerifyEmailView />
		</Suspense>
	);
}
