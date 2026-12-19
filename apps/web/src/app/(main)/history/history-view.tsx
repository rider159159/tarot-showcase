'use client';

import { getCard, getSpread } from '@tarot/content';
import type { InferResponseType } from 'hono/client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Afterword } from '@/components/Afterword';
import { AiPanel } from '@/components/AiPanel';
import { CopyReadingButton } from '@/components/CopyReadingButton';
import { ReadingDisplay } from '@/components/ReadingDisplay';
import { ThreadPicker } from '@/components/ThreadPicker';
import { api, failureMessage, NETWORK_ERROR, type Reading, type ThreadSummary } from '@/lib/api';
import { anotherAngleHref } from '@/lib/draw-links';
import { formatDateTime } from '@/lib/format';
import { useThreads } from '@/lib/threads';
import styles from './history-view.module.css';

const PAGE_SIZE = 10; // 跟舊站一樣

type ReadingsPage = InferResponseType<typeof api.readings.$get, 200>;

/** 頁碼與搜尋字都放在網址上：上一頁、重新整理、分享連結都還在原地。 */
function historyHref(page: number, q: string) {
	const params = new URLSearchParams();
	if (q) params.set('q', q);
	if (page > 1) params.set('page', String(page));
	const query = params.toString();
	return query ? `/history?${query}` : '/history';
}

/** 歷史紀錄（照舊站）：新的在前、一頁 10 筆，點開看每張牌（跟結果頁同一個 ReadingDisplay），可以刪除。可以用問題或牌名搜尋。 */
export function HistoryView() {
	const router = useRouter();
	const searchParams = useSearchParams();
	const page = Math.max(1, Math.floor(Number(searchParams.get('page'))) || 1);
	const q = searchParams.get('q')?.trim() ?? '';
	const pageHref = (target: number) => historyHref(target, q);
	const [data, setData] = useState<ReadingsPage | null>(null);
	const [error, setError] = useState<string | null>(null);
	// ?open=<紀錄 id>：打開就直接展開那一筆
	const [expandedId, setExpandedId] = useState<string | null>(() => searchParams.get('open'));
	const [deletingId, setDeletingId] = useState<string | null>(null);
	const [reloadKey, setReloadKey] = useState(0);
	const { threads, reload: reloadThreads } = useThreads();

	useEffect(() => {
		let cancelled = false;
		(async () => {
			try {
				const res = await api.readings.$get({
					query: { page: String(page), pageSize: String(PAGE_SIZE), ...(q && { q }) }
				});
				if (cancelled) return;
				if (res.ok) setData(await res.json());
				else setError(await failureMessage(res));
			} catch {
				if (!cancelled) setError(NETWORK_ERROR);
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [page, q, reloadKey]);

	async function remove(id: string) {
		if (!window.confirm('確定要刪除這筆抽牌紀錄嗎？')) return;
		setDeletingId(id);
		setError(null);
		try {
			const res = await api.readings[':id'].$delete({ param: { id } });
			if (res.status === 204) {
				setExpandedId(null);
				// 刪掉的是這一頁的最後一筆，就退回上一頁
				if (data?.items.length === 1 && page > 1) router.push(pageHref(page - 1));
				else setReloadKey((key) => key + 1);
			} else {
				setError(await failureMessage(res));
			}
		} catch {
			setError(NETWORK_ERROR);
		} finally {
			setDeletingId(null);
		}
	}

	const totalPages = data ? Math.ceil(data.totalCount / PAGE_SIZE) : 0;

	return (
		<main className="page">
			<h1 className="page-title">歷史紀錄</h1>
			<p className={styles.threadsLink}>
				<Link href="/threads">問題串 →</Link>
				<span className="mono-note">把針對同一件事連續抽的幾筆串起來，整串一起看</span>
			</p>
			<SearchBox key={q} initial={q} onSearch={(text) => router.push(historyHref(1, text))} />
			{q && data && (
				<p className={`mono-note ${styles.searchSummary}`}>
					「{q}」找到 {data.totalCount} 筆
				</p>
			)}
			{error && <p className={`error-text ${styles.error}`}>{error}</p>}

			{!data ? (
				!error && <p className={`mono-note ${styles.loading}`}>讀取中…</p>
			) : data.items.length === 0 ? (
				<div className={styles.empty}>
					{data.totalCount === 0 && q ? (
						<>
							<p>沒有符合「{q}」的紀錄</p>
							<Link href="/history" className="pill">
								清除搜尋
							</Link>
						</>
					) : data.totalCount === 0 ? (
						<>
							<p>還沒有抽牌紀錄，去抽一張吧！</p>
							<Link href="/" className="pill">
								前往抽牌
							</Link>
						</>
					) : (
						<>
							<p>這一頁沒有紀錄了</p>
							<Link href={pageHref(1)} className="pill">
								回第一頁
							</Link>
						</>
					)}
				</div>
			) : (
				<>
					<div className={styles.list}>
						{data.items.map((reading) => (
							<ReadingItem
								key={reading.id}
								reading={reading}
								highlight={q}
								expanded={expandedId === reading.id}
								onToggle={() => setExpandedId(expandedId === reading.id ? null : reading.id)}
								deleting={deletingId === reading.id}
								onDelete={() => remove(reading.id)}
								threads={threads ?? []}
								onThreadChanged={() => {
									setReloadKey((key) => key + 1);
									reloadThreads();
								}}
								// 解讀完寫回列表：收起再展開時才不會又出現「AI 解讀」按鈕
								onInterpreted={(interpretation) =>
									setData((current) =>
										current && {
											...current,
											items: current.items.map((item) => (item.id === reading.id ? { ...item, interpretation } : item))
										}
									)
								}
								// 後記存好也寫回列表（同上）
								onAfterwordSaved={({ afterword, afterwordUpdatedAt }) =>
									setData((current) =>
										current && {
											...current,
											items: current.items.map((item) =>
												item.id === reading.id ? { ...item, afterword, afterwordUpdatedAt } : item
											)
										}
									)
								}
							/>
						))}
					</div>
					{totalPages > 1 && (
						<nav className={styles.pagination} aria-label="分頁">
							<button
								type="button"
								className={`pill ${styles.small}`}
								onClick={() => router.push(pageHref(page - 1))}
								disabled={page <= 1}
							>
								上一頁
							</button>
							<span className="mono-note">
								{page} / {totalPages}
							</span>
							<button
								type="button"
								className={`pill ${styles.small}`}
								onClick={() => router.push(pageHref(page + 1))}
								disabled={page >= totalPages}
							>
								下一頁
							</button>
						</nav>
					)}
				</>
			)}
		</main>
	);
}

/** 搜尋框：送出才搜（不是邊打邊搜），每次搜尋都打一次資料庫。 */
function SearchBox({ initial, onSearch }: { initial: string; onSearch: (text: string) => void }) {
	const [text, setText] = useState(initial);

	function submit(event: FormEvent) {
		event.preventDefault();
		onSearch(text.trim());
	}

	return (
		<form className={styles.search} role="search" onSubmit={submit}>
			<input
				type="search"
				aria-label="搜尋紀錄"
				placeholder="搜尋問題或牌名，例如：後端、惡魔"
				maxLength={100}
				value={text}
				onChange={(event) => setText(event.target.value)}
			/>
			<button type="submit" className={`pill ${styles.small}`}>
				搜尋
			</button>
			{initial && (
				<button type="button" className={`pill ${styles.small}`} onClick={() => onSearch('')}>
					清除
				</button>
			)}
		</form>
	);
}

/** 把搜尋字在問題裡標出來（不分大小寫）。 */
function Highlighted({ text, term }: { text: string; term: string }) {
	if (!term) return text;
	const lower = text.toLowerCase();
	const needle = term.toLowerCase();
	const parts: ReactNode[] = [];
	let from = 0;
	for (let at = lower.indexOf(needle); at !== -1; at = lower.indexOf(needle, from)) {
		parts.push(text.slice(from, at), <mark key={at}>{text.slice(at, at + term.length)}</mark>);
		from = at + term.length;
	}
	parts.push(text.slice(from));
	return parts;
}

function ReadingItem({
	reading,
	highlight,
	expanded,
	onToggle,
	deleting,
	onDelete,
	onInterpreted,
	onAfterwordSaved,
	threads,
	onThreadChanged
}: {
	reading: Reading;
	highlight: string;
	expanded: boolean;
	onToggle: () => void;
	deleting: boolean;
	onDelete: () => void;
	onInterpreted: (interpretation: string) => void;
	onAfterwordSaved: (saved: Pick<Reading, 'afterword' | 'afterwordUpdatedAt'>) => void;
	threads: ThreadSummary[];
	onThreadChanged: () => void;
}) {
	const spread = getSpread(reading.spreadType);
	const thread = threads.find((item) => item.id === reading.threadId);

	return (
		<article className={styles.item}>
			<button type="button" className={styles.header} onClick={onToggle} aria-expanded={expanded}>
				<div className={styles.meta}>
					<span className="mono-note">{formatDateTime(reading.createdAt)}</span>
					<span className={styles.spread}>{spread.name}</span>
					{reading.cards.some((card) => card.isEye) && <span className={`${styles.badge} ${styles.eyeBadge}`}>✦ 牌眼</span>}
					{reading.interpretation && <span className={styles.badge}>已解讀</span>}
					{reading.afterword && <span className={styles.badge}>有後記</span>}
					{thread && <span className={`${styles.badge} ${styles.threadBadge}`}>串：{thread.title}</span>}
				</div>
				{reading.question && (
					<p className={styles.question}>
						<Highlighted text={reading.question} term={highlight} />
					</p>
				)}
				<p className={styles.names}>{reading.cards.map((card) => getCard(card.cardId).nameCht).join('、')}</p>
				<span className={styles.icon}>{expanded ? '▲' : '▼'}</span>
			</button>

			{expanded && (
				<div className={styles.detail}>
					{/* 跟抽完的結果頁、問題串同一個元件：補助牌的卡面與牌義、感受牌另起一區，三個地方看到的一樣 */}
					<ReadingDisplay reading={reading} />
					<AiPanel reading={reading} onInterpreted={onInterpreted} />
					<Afterword reading={reading} onSaved={onAfterwordSaved} />
					<div className={styles.actions}>
						{/* 事情有新發展、想換方向再問：從這一筆接下去，兩筆會在同一個問題串（docs/reading-rules.md，不是重問） */}
						<Link href={anotherAngleHref(reading)} className={`pill ${styles.small}`}>
							換個角度問
						</Link>
						<Link href={`/readings/${reading.id}`} className={`pill ${styles.small}`}>
							開啟完整頁面
						</Link>
						<CopyReadingButton reading={reading} className={`pill ${styles.small}`} />
						<ThreadPicker reading={reading} threads={threads} onChanged={onThreadChanged} className={`pill ${styles.small}`} />
						<button type="button" className={`pill ${styles.small} ${styles.delete}`} onClick={onDelete} disabled={deleting}>
							{deleting ? '刪除中...' : '刪除此紀錄'}
						</button>
					</div>
				</div>
			)}
		</article>
	);
}
