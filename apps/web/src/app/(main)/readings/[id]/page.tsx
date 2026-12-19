import type { Metadata } from 'next';
import { ReadingView } from './reading-view';

export const metadata: Metadata = { title: '占卜結果' };

export default async function ReadingPage({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	return <ReadingView id={id} />;
}
