'use client';

import { getCard, getSpread } from '@tarot/content';
import type { InferResponseType } from 'hono/client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { Afterword } from '@/components/Afterword';
import { AiConversation } from '@/components/AiConversation';
import { AiPanel } from '@/components/AiPanel';
import { CopyReadingButton } from '@/components/CopyReadingButton';
import { CopyTextButton } from '@/components/CopyTextButton';
import { MultiReadingPanel } from '@/components/MultiReadingPanel';
import { ReadingDisplay } from '@/components/ReadingDisplay';
import { api, failureMessage, NETWORK_ERROR } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useMe } from '@/lib/session';
import { threadQuestionsText, threadSpreadsText } from '@/lib/thread-copy';
import { moveReading } from '@/lib/threads';
import styles from '../threads.module.css';

type ThreadDetail = InferResponseType<(typeof api.threads)[':id']['$get'], 200>;
type ThreadReading = ThreadDetail['readings'][number];

function gapText(from: string, to: string) {
	const minutes = Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000);
	if (minutes < 60) return `${minutes} 分鐘後`;
	const hours = Math.round(minutes / 60);
	return hours < 48 ? `${hours} 小時後` : `${Math.round(hours / 24)} 天後`;
}

const STALE_HINT = '這份解讀之後，串裡的紀錄有變動（新增、移出、刪除，或改了補充說明），內容可能不完整了';
const AFTERWORD_STALE_HINT = '後記有更新，可以重新解讀';

/**
 * 整串分析過期時的提示，照後端給的原因挑（apps/api/src/threads/routes.ts 的 staleReasons）。
 * 後記改了一定講「後記有更新」（抽牌流程規劃（未公開）「後記」）；還有別的變動就接著講通用的那句。
 * 舊後端沒有 staleReasons，只能用通用的那句。
 */
function staleHintOf(reasons: readonly string[] | undefined) {
	if (!reasons) return STALE_HINT;
	const hints: string[] = [];
	if (reasons.includes('afterword')) hints.push(AFTERWORD_STALE_HINT);
	if (reasons.some((reason) => reason !== 'afterword')) hints.push(STALE_HINT);
	return hints.join('。');
}

/** 串裡出現兩次以上的牌（時間軸上標出來，跟整串分析的 prompt 同一個算法）。 */
function repeatedCardIds(readings: ThreadReading[]) {
	const counts = new Map<string, number>();
	for (const reading of readings) for (const card of reading.cards) counts.set(card.cardId, (counts.get(card.cardId) ?? 0) + 1);
	return new Set([...counts].filter(([, count]) => count > 1).map(([cardId]) => cardId));
}

/** 一個問題串：時間軸（每一筆可以展開看牌、單筆解讀、移出）＋整串分析與追問。 */
export function ThreadView({ id }: { id: string }) {
	const router = useRouter();
	const { ai } = useMe();
	const [thread, setThread] = useState<ThreadDetail | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [expandedId, setExpandedId] = useState<string | null>(null);
	const [reloadKey, setReloadKey] = useState(0);
	const [editing, setEditing] = useState(false);
	const [picking, setPicking] = useState(false);

	useEffect(() => {
		let cancelled = false;
		(async () => {
			try {
				const res = await api.threads[':id'].$get({ param: { id } });
				if (cancelled) return;
				if (res.ok) setThread(await res.json());
				else setError(res.status === 404 ? '找不到這個問題串，可能已經刪除了' : await failureMessage(res));
			} catch {
				if (!cancelled) setError(NETWORK_ERROR);
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [id, reloadKey]);

	const reload = () => setReloadKey((key) => key + 1);

	/** 後記存好：先把這一筆換成新的，再重新載入整個串 —— 整串分析有沒有過期是後端算的 */
	function afterwordSaved(readingId: string, { afterword, afterwordUpdatedAt }: Pick<ThreadReading, 'afterword' | 'afterwordUpdatedAt'>) {
		setThread(
			(current) =>
				current && {
					...current,
					readings: current.readings.map((item) => (item.id === readingId ? { ...item, afterword, afterwordUpdatedAt } : item))
				}
		);
		reload();
	}

	async function removeReading(readingId: string) {
		const message = await moveReading(readingId, id, null);
		if (message) setError(message);
		else reload();
	}

	async function removeThread() {
		if (!window.confirm('確定要刪除這個問題串嗎？裡面的紀錄會留著，只是不再串在一起。')) return;
		try {
			const res = await api.threads[':id'].$delete({ param: { id } });
			if (res.status === 204) router.push('/threads');
			else setError(await failureMessage(res));
		} catch {
			setError(NETWORK_ERROR);
		}
	}

	if (!thread) {
		return <main className="page">{error ? <p className="error-text">{error}</p> : <p className="mono-note">讀取中…</p>}</main>;
	}

	const repeated = repeatedCardIds(thread.readings);
	const last = thread.readings.at(-1);

	return (
		<main className="page">
			<p className="mono-note">
				<Link href="/threads">← 所有問題串</Link>
			</p>
			<header className={styles.header}>
				{editing ? (
					<TitleForm
						id={id}
						initial={thread.title}
						onDone={(title) => {
							if (title) setThread({ ...thread, title });
							setEditing(false);
						}}
					/>
				) : (
					<div className={styles.titleRow}>
						<h1 className={styles.heading}>{thread.title}</h1>
						<button type="button" className={`pill ${styles.small}`} onClick={() => setEditing(true)}>
							改名
						</button>
					</div>
				)}
				<div className={styles.actions}>
					<Link href={`/?thread=${id}`} className={`pill ${styles.small}`}>
						在這個串裡再抽一張
					</Link>
					<button type="button" className={`pill ${styles.small}`} onClick={removeThread}>
						刪除問題串
					</button>
				</div>
			</header>
			{error && <p className="error-text">{error}</p>}

			<h2 className={styles.sectionTitle}>時間軸（{thread.readings.length} 筆）</h2>
			{thread.readings.length === 0 ? (
				<p className="mono-note">這個串還沒有紀錄。去抽一張，或在歷史紀錄裡把舊的加進來。</p>
			) : (
				<>
					<div className={`${styles.actions} ${styles.copyActions}`}>
						<CopyTextButton
							label="複製所有問題"
							text={() => threadQuestionsText(thread.title, thread.readings)}
							className={`pill ${styles.small}`}
						/>
						<CopyTextButton
							label="複製問題與牌陣"
							text={() => threadSpreadsText(thread.title, thread.readings)}
							className={`pill ${styles.small}`}
						/>
					</div>
					<ol className={styles.timeline}>
						{thread.readings.map((reading, index) => {
							const spread = getSpread(reading.spreadType);
							const previous = thread.readings[index - 1];
							const expanded = expandedId === reading.id;
							return (
								<li key={reading.id} className={styles.step}>
									<span className={`mono-note ${styles.gap}`}>
										第 {index + 1} 次・{formatDateTime(reading.createdAt)}
										{previous && `（${gapText(previous.createdAt, reading.createdAt)}）`}
									</span>
									<button
										type="button"
										className={styles.stepButton}
										aria-expanded={expanded}
										onClick={() => setExpandedId(expanded ? null : reading.id)}
									>
										<div className={styles.meta}>
											<span className={styles.badge}>{spread.name}</span>
											{reading.interpretation && <span className={styles.badge}>已解讀</span>}
										</div>
										<p className={styles.question}>{reading.question || '（沒寫問題）'}</p>
										{reading.note && <p className={`mono-note ${styles.note}`}>補充：{reading.note}</p>}
										<p className={styles.cards}>
											{reading.cards.map((card, cardIndex) => (
												<span key={card.positionIndex}>
													{cardIndex > 0 && '、'}
													<span className={repeated.has(card.cardId) ? styles.repeated : undefined}>
														{card.isEye && '✦ '}
														{getCard(card.cardId).nameCht}
														{card.isReversed ? '（逆）' : ''}
													</span>
												</span>
											))}
										</p>
									</button>
									{expanded && (
										<div className={styles.detail}>
											<ReadingDisplay reading={reading} />
											<AiPanel
												reading={reading}
												onInterpreted={(interpretation) =>
													setThread({
														...thread,
														readings: thread.readings.map((item) => (item.id === reading.id ? { ...item, interpretation } : item))
													})
												}
											/>
											<div className={styles.actions}>
												<CopyReadingButton reading={reading} className={`pill ${styles.small}`} />
												<button type="button" className={`pill ${styles.small}`} onClick={() => removeReading(reading.id)}>
													移出這個串
												</button>
											</div>
										</div>
									)}
									{/* 收起來也看得到、寫得了：時間軸上一眼看出每一次後來怎麼樣。放在展開的內容後面，照時間的順序 */}
									<Afterword reading={reading} compact onSaved={(saved) => afterwordSaved(reading.id, saved)} />
								</li>
							);
						})}
					</ol>
				</>
			)}
			{repeated.size > 0 && <p className="mono-note">有底線的是在這個串裡出現不只一次的牌。</p>}

			{ai && last && (
				<div className={styles.actions}>
					<button type="button" className={`pill ${styles.small}`} onClick={() => setPicking((open) => !open)}>
						多題解讀：換題目或用意
					</button>
				</div>
			)}
			{picking && last && (
				<MultiReadingPanel
					anchor={{ id: last.id, threadId: id, question: last.question }}
					onClose={() => {
						setPicking(false);
						reload();
					}}
				/>
			)}
			{ai &&
				!picking &&
				(thread.readings.length < 2 && !thread.analysis ? (
					<p className="mono-note">串裡有兩筆以上的紀錄，就可以多題解讀（整串一起看）。</p>
				) : (
					<AiConversation
						// 重新載入（成員變了）時重建，過期狀態才會跟著更新
						key={`${thread.analysis?.id ?? 'none'}-${thread.analysis?.stale}-${last?.id}`}
						initialText={thread.analysis?.content ?? null}
						stale={thread.analysis?.stale}
						subtitle={thread.analysis?.purpose}
						startUrl={`/api/threads/${id}/analyze`}
						messagesUrl={`/api/threads/${id}/messages`}
						title="多題解讀"
						startLabel="整串一起解讀"
						startHint="讓 AI 依時間順序看完這幾題：問題怎麼演變、哪些牌一再出現、哪裡呼應或矛盾，最後收斂出結論。要寫用意就按上面的「多題解讀」"
						staleHint={staleHintOf(thread.analysis?.staleReasons)}
						restartLabel="重新解讀"
						askPlaceholder="對這幾題合起來的解讀還有疑問？繼續問"
					/>
				))}
		</main>
	);
}

function TitleForm({ id, initial, onDone }: { id: string; initial: string; onDone: (title: string | null) => void }) {
	const [title, setTitle] = useState(initial);
	const [error, setError] = useState<string | null>(null);

	async function submit(event: FormEvent) {
		event.preventDefault();
		const value = title.trim();
		if (!value) return;
		try {
			const res = await api.threads[':id'].$patch({ param: { id }, json: { title: value } });
			if (res.ok) onDone(value);
			else setError(await failureMessage(res));
		} catch {
			setError(NETWORK_ERROR);
		}
	}

	return (
		<form className={styles.titleRow} onSubmit={submit}>
			<input aria-label="問題串名稱" maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} />
			<button type="submit" className={`pill ${styles.small}`} disabled={!title.trim()}>
				儲存
			</button>
			<button type="button" className={`pill ${styles.small}`} onClick={() => onDone(null)}>
				取消
			</button>
			{error && <p className="error-text">{error}</p>}
		</form>
	);
}
