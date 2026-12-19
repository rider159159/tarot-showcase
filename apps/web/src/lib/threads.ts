'use client';

import { useCallback, useEffect, useState } from 'react';
import { api, failureMessage, NETWORK_ERROR, type ThreadSummary } from './api';

/** 自己的問題串列表（最近動過的在前）。reload() 在加入、移出、開新串之後重抓。enabled＝false（訪客）就不抓。 */
export function useThreads(enabled = true) {
	const [threads, setThreads] = useState<ThreadSummary[] | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [reloadKey, setReloadKey] = useState(0);

	useEffect(() => {
		if (!enabled) return;
		let cancelled = false;
		(async () => {
			try {
				const res = await api.threads.$get();
				if (cancelled) return;
				if (res.ok) setThreads((await res.json()).items);
				else setError(await failureMessage(res));
			} catch {
				if (!cancelled) setError(NETWORK_ERROR);
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [enabled, reloadKey]);

	const reload = useCallback(() => setReloadKey((key) => key + 1), []);
	return { threads, error, reload };
}

/** 把一筆紀錄加進串（threadId）或移出（null）。成功回 null，失敗回給人看的訊息。 */
export async function moveReading(readingId: string, from: string | null, to: string | 'new' | null) {
	try {
		let res: Response;
		if (to === 'new') res = await api.threads.$post({ json: { readingIds: [readingId] } });
		else if (to) res = await api.threads[':id'].readings[':readingId'].$put({ param: { id: to, readingId } });
		else if (from) res = await api.threads[':id'].readings[':readingId'].$delete({ param: { id: from, readingId } });
		else return null;
		return res.ok ? null : await failureMessage(res);
	} catch {
		return NETWORK_ERROR;
	}
}

export const analysisLabel: Record<ThreadSummary['analysis'], string> = {
	none: '尚未整串分析',
	fresh: '已整串分析',
	stale: '分析已過期'
};
