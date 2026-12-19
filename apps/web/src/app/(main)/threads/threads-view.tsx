'use client';

import Link from 'next/link';
import { formatDateTime } from '@/lib/format';
import { analysisLabel, useThreads } from '@/lib/threads';
import styles from './threads.module.css';

/** 問題串列表：最近動過的在前，每個串顯示筆數、時間範圍、整串分析的狀態。 */
export function ThreadsView() {
	const { threads, error } = useThreads();

	return (
		<main className="page">
			<h1 className="page-title">問題串</h1>
			<p className={`mono-note ${styles.intro}`}>
				針對同一件事連續抽好幾次牌、每次換個角度問？把它們串起來，整串一起看問題怎麼演變、哪些牌一再出現。
				抽牌時選「接續上一題」，或在歷史紀錄裡把舊的紀錄加進來。
			</p>
			{error && <p className="error-text">{error}</p>}
			{!threads ? (
				!error && <p className="mono-note">讀取中…</p>
			) : threads.length === 0 ? (
				<div className={styles.empty}>
					<p>還沒有問題串</p>
					<Link href="/" className="pill">
						去抽牌
					</Link>
				</div>
			) : (
				<ul className={styles.list}>
					{threads.map((thread) => (
						<li key={thread.id}>
							<Link href={`/threads/${thread.id}`} className={styles.item}>
								<div className={styles.meta}>
									<span className="mono-note">{thread.readingCount} 筆</span>
									{thread.firstReadingAt && thread.lastReadingAt && (
										<span className="mono-note">
											{formatDateTime(thread.firstReadingAt)}
											{thread.readingCount > 1 && ` → ${formatDateTime(thread.lastReadingAt)}`}
										</span>
									)}
									<span className={thread.analysis === 'stale' ? `${styles.badge} ${styles.stale}` : styles.badge}>
										{analysisLabel[thread.analysis]}
									</span>
								</div>
								<p className={styles.title}>{thread.title}</p>
							</Link>
						</li>
					))}
				</ul>
			)}
		</main>
	);
}
