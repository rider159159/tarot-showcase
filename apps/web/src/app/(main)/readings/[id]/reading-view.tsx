'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Afterword } from '@/components/Afterword';
import { AiPanel } from '@/components/AiPanel';
import { CopyReadingButton } from '@/components/CopyReadingButton';
import { MultiReadingPanel } from '@/components/MultiReadingPanel';
import { ReadingDisplay } from '@/components/ReadingDisplay';
import { api, failureMessage, NETWORK_ERROR, type Reading } from '@/lib/api';
import { anotherAngleHref, newQuestionHref } from '@/lib/draw-links';
import { parsePlanDrawn, readPlanDrawnRaw } from '@/lib/draw-plan';
import { shortText } from '@/lib/format';
import { recallReading } from '@/lib/just-drawn';
import { useMe } from '@/lib/session';
import { useThreads } from '@/lib/threads';
import styles from './reading-view.module.css';

const NOT_FOUND = '找不到這筆占卜紀錄，可能已經刪除了';

// sessionStorage 不會自己通知變動；這一頁也只需要掛上那一刻的值
const subscribeNever = () => () => {};

/**
 * 一筆占卜紀錄自己的一頁（/readings/<id>）：抽完牌就換到這裡，所以重新整理、上一頁再回來、存成書籤都還是這一筆。
 * 抽牌頁的「你最近問過一模一樣的問題」、歷史紀錄的「開啟完整頁面」也連到這裡。
 * 內容：每張牌、AI 解讀與追問、後記，底下是接下來可以做的事（docs/reading-rules.md「結果頁的按鈕」：不放一鍵重問的入口）。
 */
export function ReadingView({ id }: { id: string }) {
	const me = useMe();
	// 剛抽完從抽牌頁過來：那一筆已經在手上（lib/just-drawn.ts），先畫出來，畫面不會閃一下「讀取中」
	const [reading, setReading] = useState<Reading | null>(() => recallReading(id));
	const [justDrawn] = useState(() => recallReading(id) !== null);
	const [error, setError] = useState<string | null>(null);
	const [multiOpen, setMultiOpen] = useState(false);
	const { threads } = useThreads();
	// 先列好題目：這一筆是第幾題、下一題是什麼
	const drawnRaw = useSyncExternalStore(subscribeNever, readPlanDrawnRaw, () => null);
	const drawn = useMemo(() => parsePlanDrawn(drawnRaw, id), [drawnRaw, id]);

	// 手上已經有也照樣跟後端要一次：之後再回到這一頁（上一頁、下一頁）時，解讀、後記、有沒有被刪掉都以後端為準
	useEffect(() => {
		let cancelled = false;
		(async () => {
			try {
				const res = await api.readings[':id'].$get({ param: { id } });
				if (cancelled) return;
				if (res.status === 200) {
					setReading(await res.json());
				} else if (res.status === 404 || (res.status as number) === 400) {
					// 400＝網址上的 id 不是 uuid，被後端的驗證擋下：對看的人來說一樣是「沒有這筆」
					setReading(null);
					setError(NOT_FOUND);
				} else {
					setError(await failureMessage(res));
				}
			} catch {
				if (!cancelled) setError(NETWORK_ERROR);
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [id]);

	if (!reading) {
		return (
			<main className="page">
				<h1 className="page-title">塔羅占卜</h1>
				{error ? (
					<div className={styles.missing}>
						<p>{error}</p>
						<div className={styles.actions}>
							<Link href="/history" className="pill">
								查看歷史
							</Link>
							<Link href="/" className="pill">
								前往抽牌
							</Link>
						</div>
					</div>
				) : (
					<p className={`mono-note ${styles.missing}`}>讀取中…</p>
				)}
			</main>
		);
	}

	return (
		<main className="page">
			<h1 className="page-title">塔羅占卜</h1>
			{/* 最後一題：沒開 AI 的帳號看不到「多題解讀」，改指去問題串（結果下面「已加入問題串」那行就是連結） */}
			{drawn && (
				<p className={styles.note}>
					{drawn.next !== null
						? `第 ${drawn.number}／${drawn.total} 題抽完了`
						: `${drawn.total} 題都抽完了，${me.ai ? '可以按「多題解讀」' : '可以到問題串'}把它們放在一起看`}
				</p>
			)}
			<ReadingDisplay reading={reading} guide={{ ai: me.ai }} />
			{reading.threadId && (
				<p className={styles.note}>
					已加入問題串{' '}
					<Link href={`/threads/${reading.threadId}`}>
						{threads?.find((thread) => thread.id === reading.threadId)?.title ?? '查看'}
					</Link>
				</p>
			)}
			<AiPanel
				reading={reading}
				onInterpreted={(interpretation) => setReading((current) => current && { ...current, interpretation })}
			/>
			{/* 剛抽完不放後記：「後來怎麼樣」要過一陣子才有。之後再打開這一頁（重新整理、從歷史紀錄或書籤進來）就有 */}
			{!justDrawn && <Afterword reading={reading} onSaved={(saved) => setReading((current) => current && { ...current, ...saved })} />}
			<div className={styles.actions}>
				<CopyReadingButton reading={reading} />
				{drawn && drawn.next !== null ? (
					// 題目組的進度存在這個分頁裡（lib/draw-plan.ts）：回抽牌頁就接著下一題
					<Link href="/" className="pill">
						下一題：{shortText(drawn.next, 16)}
					</Link>
				) : (
					<>
						<Link href={newQuestionHref(reading.spreadType)} className="pill">
							問新的問題
						</Link>
						<Link href={anotherAngleHref(reading)} className="pill">
							換個角度問
						</Link>
					</>
				)}
				{me.ai && (
					<button type="button" className="pill" onClick={() => setMultiOpen((open) => !open)}>
						多題解讀
					</button>
				)}
				<Link href="/history" className="pill">
					查看歷史
				</Link>
			</div>
			{multiOpen && <MultiReadingPanel key={reading.id} anchor={reading} onClose={() => setMultiOpen(false)} />}
		</main>
	);
}
