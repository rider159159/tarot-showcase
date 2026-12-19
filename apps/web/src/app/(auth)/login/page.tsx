import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginView } from './login-view';

export const metadata: Metadata = { title: '登入' };

export default function LoginPage() {
	// LoginView 用 useSearchParams 讀 returnTo 與 Google 的錯誤代碼，要包在 Suspense 裡
	return (
		<Suspense>
			<LoginView />
		</Suspense>
	);
}
