import type { Metadata } from 'next';
import { ThreadView } from './thread-view';

export const metadata: Metadata = { title: '問題串' };

export default async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	return <ThreadView id={id} />;
}
