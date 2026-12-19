import type { Metadata } from 'next';
import { ThreadsView } from './threads-view';

export const metadata: Metadata = { title: '問題串' };

export default function ThreadsPage() {
	return <ThreadsView />;
}
