'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { Reading, ThreadSummary } from '@/lib/api';
import { moveReading } from '@/lib/threads';

/** 一筆紀錄所在的問題串：顯示在哪個串、可以加進別的串、開新串、移出。 */
export function ThreadPicker({
	reading,
	threads,
	onChanged,
	className = 'pill'
}: {
	reading: Pick<Reading, 'id' | 'threadId'>;
	threads: ThreadSummary[];
	onChanged: () => void;
	className?: string;
}) {
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const current = threads.find((thread) => thread.id === reading.threadId);

	async function move(to: string | 'new' | null) {
		setBusy(true);
		setError(null);
		const message = await moveReading(reading.id, reading.threadId, to);
		setBusy(false);
		if (message) setError(message);
		else onChanged();
	}

	return (
		<>
			{current && (
				<>
					<Link href={`/threads/${current.id}`} className={className}>
						問題串：{current.title}
					</Link>
					<button type="button" className={className} onClick={() => move(null)} disabled={busy}>
						移出問題串
					</button>
				</>
			)}
			<select
				aria-label={current ? '搬到別的問題串' : '加入問題串'}
				className={className}
				value=""
				disabled={busy}
				onChange={(event) => move(event.target.value)}
			>
				<option value="" disabled>
					{current ? '搬到別的問題串…' : '加入問題串…'}
				</option>
				<option value="new">＋ 開一個新的問題串</option>
				{threads
					.filter((thread) => thread.id !== reading.threadId)
					.map((thread) => (
						<option key={thread.id} value={thread.id}>
							{thread.title}（{thread.readingCount} 筆）
						</option>
					))}
			</select>
			{error && <p className="error-text">{error}</p>}
		</>
	);
}
