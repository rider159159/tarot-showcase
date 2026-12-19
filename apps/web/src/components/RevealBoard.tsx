'use client';

import { getCard, positionOf } from '@tarot/content';
import { useEffect, useRef, useState } from 'react';
import { preload } from 'react-dom';
import type { Reading } from '@/lib/api';
import { cardImageSrc } from './CardImage';
import styles from './RevealBoard.module.css';
import { SpreadLayout } from './SpreadLayout';

const FIRST_DELAY = 600;
const INTERVAL = 1000;
const AFTER_LAST = 900; // 最後一張翻完，等動畫播完再換成結果（逆位的翻到 0.5 秒再轉 0.4 秒，剛好 0.9 秒）

/**
 * 選完牌之後：牌都蓋著放在牌陣上，照位置編號一個一個翻開（主牌與補助牌一起翻）。
 * 「全部翻開」立刻全部打開，不等動畫。全部翻開後才交給 onDone（才能 AI 解讀）。
 */
export function RevealBoard({ reading, onDone }: { reading: Reading; onDone: () => void }) {
	const total = reading.cards.length;
	const [revealed, setRevealed] = useState(0);
	const [instant, setInstant] = useState(false);
	// 呼叫端每次 render 都給新的函式也沒關係：計時器不會因此重來
	const done = useRef(onDone);
	done.current = onDone;

	// 翻開會是哪幾張已經知道了：先載圖，翻的瞬間才不會空白
	for (const card of reading.cards) {
		preload(cardImageSrc(card.cardId), { as: 'image' });
		if (card.support) preload(cardImageSrc(card.support.cardId), { as: 'image' });
	}

	useEffect(() => {
		if (revealed >= total) {
			const timer = setTimeout(() => done.current(), instant ? 0 : AFTER_LAST);
			return () => clearTimeout(timer);
		}
		const timer = setTimeout(() => setRevealed((count) => count + 1), revealed === 0 ? FIRST_DELAY : INTERVAL);
		return () => clearTimeout(timer);
	}, [revealed, total, instant]);

	const labels = reading.cards.map((card) => positionOf(reading.spreadType, card).label);
	const current = reading.cards[revealed - 1];

	return (
		<div>
			<SpreadLayout spreadType={reading.spreadType} labels={labels} cards={reading.cards} revealed={revealed} instant={instant} />
			<p className={styles.status} aria-live="polite">
				{current
					? `${current.isEye ? '✦ 牌眼・' : ''}${labels[revealed - 1]}：${getCard(current.cardId).nameCht}${current.isReversed ? '（逆位）' : ''}`
					: '準備翻牌…'}
			</p>
			{revealed < total && (
				<button
					type="button"
					className={`pill ${styles.all}`}
					onClick={() => {
						setInstant(true);
						setRevealed(total);
					}}
				>
					全部翻開
				</button>
			)}
		</div>
	);
}
