'use client';

import type { InferResponseType } from 'hono/client';
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';
import { api, failureMessage, NETWORK_ERROR } from './api';

type Me = InferResponseType<typeof api.me.$get>;

const MeContext = createContext<Me | null>(null);
const RefreshContext = createContext<() => void>(() => {});

/**
 * 要登入的頁面都包在這裡面：先問後端「我是誰」，確定登入了才畫內容。
 * 沒登入或 session 過期會被送回登入頁；這一問也順便觸發後端的 app_user 補建與 session 續期。
 */
export function SessionGate({ children }: { children: ReactNode }) {
	const [me, setMe] = useState<Me | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [reloadKey, setReloadKey] = useState(0);

	useEffect(() => {
		let cancelled = false;
		(async () => {
			try {
				const res = await api.me.$get();
				if (cancelled) return;
				if (res.ok) setMe(await res.json());
				else setError(await failureMessage(res));
			} catch {
				if (!cancelled) setError(NETWORK_ERROR);
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [reloadKey]);

	const refresh = useCallback(() => setReloadKey((key) => key + 1), []);

	// 重新整理時保留舊的 me，畫面不閃
	if (error && !me) return <p className="page error-text">{error}</p>;
	if (!me) return null;
	return (
		<RefreshContext value={refresh}>
			<MeContext value={me}>{children}</MeContext>
		</RefreshContext>
	);
}

export function useMe(): Me {
	const me = use(MeContext);
	if (!me) throw new Error('useMe() 只能用在 SessionGate 裡面');
	return me;
}

/** 重新問一次 /api/me（例如用掉一次 AI 之後，更新「今天還剩幾次」）。 */
export function useRefreshMe() {
	return use(RefreshContext);
}

/**
 * 問一次「現在是誰在看」，但不把沒登入的人送去登入頁。
 * undefined＝還在問；null＝訪客（連不上、後端出錯也當訪客，頁面照樣能用）。
 * 打 /api/visitor 不打 /api/me：訪客在那一支拿到的是 200 的 null，瀏覽器的 console 不會多一條 401。
 */
function useOptionalMe(): Me | null | undefined {
	const [me, setMe] = useState<Me | null | undefined>(undefined);

	useEffect(() => {
		let cancelled = false;
		(async () => {
			try {
				const res = await api.visitor.$get();
				if (!cancelled) setMe(res.ok ? await res.json() : null);
			} catch {
				if (!cancelled) setMe(null);
			}
		})();
		return () => {
			cancelled = true;
		};
	}, []);

	return me;
}

const VisitorContext = createContext<Me | null | undefined>(undefined);

/**
 * 不用登入也能用的頁面（抽牌、訪客的結果、牌義，都在 app/(open)/ 底下）包在這裡面，整頁只問一次「我是誰」。
 * 底下用 useVisitor() 拿結果；登入的人，底下的元件照樣可以用 useMe()（導覽列就是這樣跟要登入的頁面共用的）。
 */
export function OptionalSession({ children }: { children: ReactNode }) {
	const me = useOptionalMe();
	return (
		<VisitorContext value={me}>
			<MeContext value={me ?? null}>{children}</MeContext>
		</VisitorContext>
	);
}

/** 現在看頁面的人：undefined＝還在問；null＝訪客；其他＝登入的人。只能用在 OptionalSession 裡面。 */
export function useVisitor(): Me | null | undefined {
	return use(VisitorContext);
}
