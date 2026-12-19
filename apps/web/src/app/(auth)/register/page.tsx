import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RegisterView } from './register-view';

export const metadata: Metadata = { title: '註冊' };

export default function RegisterPage() {
	return (
		<Suspense>
			<RegisterView />
		</Suspense>
	);
}
