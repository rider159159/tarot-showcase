import type { Metadata } from 'next';
import { Suspense } from 'react';
import { GuestReadingView } from './guest-reading-view';

export const metadata: Metadata = { title: '占卜結果' };

export default function GuestReadingPage() {
	// GuestReadingView 用 useSearchParams 讀 ?claim=，Next 規定要包在 Suspense 裡
	return (
		<Suspense>
			<GuestReadingView />
		</Suspense>
	);
}
