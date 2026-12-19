'use client';

import { getCard, type CardId } from '@tarot/content';
import { useState } from 'react';
import styles from './CardImage.module.css';
import { useLightbox } from './Lightbox';

/** 卡面圖檔（public/cards，600px 寬的 webp）。 */
export function cardImageSrc(cardId: CardId) {
	return `/cards/${cardId}.webp`;
}

/** 一張牌的卡面：左側一條月光色標記、逆位整張轉 180 度並微微壓暗，點了放大。圖載不到就改顯示牌名。 */
export function CardImage({ cardId, reversed, size = 'md' }: { cardId: CardId; reversed: boolean; size?: 'md' | 'sm' }) {
	const openLightbox = useLightbox();
	const [failed, setFailed] = useState(false);
	const { nameCht } = getCard(cardId);
	const className = [styles.card, styles[size], reversed ? styles.reversed : ''].join(' ');

	if (failed) {
		return (
			<div className={`${className} ${styles.fallback}`}>
				<span>{nameCht}</span>
			</div>
		);
	}

	return (
		<button
			type="button"
			className={className}
			aria-label={`放大檢視 ${nameCht}`}
			onClick={() => openLightbox({ src: cardImageSrc(cardId), alt: nameCht, reversed })}
		>
			<img
				src={cardImageSrc(cardId)}
				alt={nameCht}
				width={600}
				height={1007}
				loading="lazy"
				decoding="async"
				onError={() => setFailed(true)}
			/>
		</button>
	);
}
