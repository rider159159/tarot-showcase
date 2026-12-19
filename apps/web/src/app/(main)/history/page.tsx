import type { Metadata } from 'next';
import { Suspense } from 'react';
import { HistoryView } from './history-view';

export const metadata: Metadata = { title: '歷史紀錄' };

export default function HistoryPage() {
	// HistoryView 用 useSearchParams 讀頁碼，Next 規定要包在 Suspense 裡
	return (
		<Suspense>
			<HistoryView />
		</Suspense>
	);
}
