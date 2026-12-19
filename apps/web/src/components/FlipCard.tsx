'use client';

import { getCard, type SupportCard } from '@tarot/content';
import { useState } from 'react';
import { cardImageSrc } from './CardImage';
import styles from './FlipCard.module.css';

/**
 * 一張可以翻面的牌：face 是 null 或還沒 flipped 就是牌背；翻開用 3D 轉面露出卡面，外框亮一下，
 * 逆位的翻到最後再轉成倒的（動畫都在 FlipCard.module.css）。
 * instant＝不要動畫，直接是翻好的樣子（「全部翻開」、歷史紀錄）。
 */
export function FlipCard({ face, flipped, instant = false }: { face: SupportCard | null; flipped: boolean; instant?: boolean }) {
	const [failed, setFailed] = useState(false);
	const name = face ? getCard(face.cardId).nameCht : undefined;
	const className = [styles.card, flipped ? styles.flipped : '', instant ? styles.instant : ''].join(' ');

	return (
		<div className={className} role="img" aria-label={flipped && name ? `${name}${face?.isReversed ? '（逆位）' : ''}` : '牌背'}>
			<div className={styles.inner}>
				<div className={`${styles.face} ${styles.back}`}>
					<img src="/cards/card-back.svg" alt="" aria-hidden />
				</div>
				<div className={`${styles.face} ${styles.front} ${face?.isReversed ? styles.reversed : ''}`}>
					{face &&
						(failed ? (
							<span className={styles.fallback}>{name}</span>
						) : (
							<img src={cardImageSrc(face.cardId)} alt="" onError={() => setFailed(true)} />
						))}
				</div>
			</div>
		</div>
	);
}
