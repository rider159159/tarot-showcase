'use client';

import { getSpread, pickablePositions, type DrawnCard, type SpreadKey } from '@tarot/content';
import type { CSSProperties } from 'react';
import { FlipCard } from './FlipCard';
import styles from './SpreadLayout.module.css';

// 六芒星七個位置的中心點，單位是容器寬 W（容器高 HEIGHT × W）。
// 上三角（正三角）：頂點過去、右下現在、左下未來；下三角（倒三角）：底部、左上、右上；最後是正中間。
const HEIGHT = 1.55;
const CENTER = { x: 0.5, y: 0.76 };
const RADIUS = { x: 0.312, y: 0.56 };
const at = (deg: number) => ({
	x: CENTER.x + RADIUS.x * Math.cos((deg * Math.PI) / 180),
	y: CENTER.y + RADIUS.y * Math.sin((deg * Math.PI) / 180)
});
const HEXAGRAM_POINTS = [at(-90), at(30), at(150), at(90), at(210), at(330), CENTER];

/** 一個牌位現在的樣子：空的、下一張要放這裡、已經放了一張牌背、牌（可能已翻開） */
type Slot = { kind: 'empty'; next: boolean } | { kind: 'back' } | { kind: 'card'; card: DrawnCard; flipped: boolean };

/**
 * 牌陣的排法：六芒星排成星形，其他牌陣排成一列。選牌、翻牌、結果頁、歷史紀錄都用這一個。
 * - 選牌中：cards 是 null，filled 張已經放了牌背，下一個空位會亮起來
 * - 翻牌／結果：cards 有值，前 revealed 個位置翻開（主牌與補助牌一起翻）
 * 補助牌縮小、斜斜壓在主牌的右下角。
 */
export function SpreadLayout({
	spreadType,
	labels,
	cards = null,
	filled = 0,
	revealed = 0,
	instant = false,
	compact = false,
	pickOnly = false,
	eyePositionIndex = null,
	onSelect
}: {
	spreadType: SpreadKey;
	/** 每個位置要顯示的名稱（自訂的或預設的，呼叫端先決定好） */
	labels: readonly string[];
	cards?: readonly DrawnCard[] | null;
	filled?: number;
	revealed?: number;
	instant?: boolean;
	/** 縮小（選牌時：手機上星形和下面的牌海要同時看得到） */
	compact?: boolean;
	/** 選牌中只顯示需要親手抽的主牌位（不含由系統代抽的感受牌） */
	pickOnly?: boolean;
	/** 選牌中已觸發自動抽牌（牌眼）的 positionIndex */
	eyePositionIndex?: number | null;
	/** 點了某個位置（結果頁拿來捲到那張牌的牌義） */
	onSelect?: (positionIndex: number) => void;
}) {
	const spread = getSpread(spreadType);
	const hexagram = spread.layout === 'hexagram';
	const visiblePositions = pickOnly ? pickablePositions(spreadType) : spread.positions;

	const slots: Slot[] = visiblePositions.map((position, i) => {
		const card = cards?.find((item) => item.positionIndex === position.index);
		if (card) return { kind: 'card', card, flipped: i < revealed };
		if (i < filled) return { kind: 'back' };
		return { kind: 'empty', next: !cards && i === filled };
	});

	const renderSlot = (slot: Slot, i: number) => {
		const position = visiblePositions[i]!;
		const label = labels[position.index] ?? position.label;
		const isEye =
			(slot.kind === 'back' && eyePositionIndex === position.index) ||
			(slot.kind === 'card' && slot.flipped && Boolean(slot.card.isEye));
		const body = (
			<>
				<div className={isEye ? `${styles.cardWrap} ${styles.eyeCard}` : styles.cardWrap}>
					{slot.kind === 'empty' ? (
						<div className={slot.next ? `${styles.empty} ${styles.next}` : styles.empty} />
					) : (
						<div className={slot.kind === 'back' ? styles.placed : undefined}>
							<FlipCard
								face={slot.kind === 'card' ? slot.card : null}
								flipped={slot.kind === 'card' && slot.flipped}
								instant={instant}
							/>
						</div>
					)}
					{slot.kind !== 'empty' && (slot.kind === 'back' || slot.card.support) && (
						<div className={styles.support}>
							<FlipCard
								face={slot.kind === 'card' ? slot.card.support : null}
								flipped={slot.kind === 'card' && slot.flipped}
								instant={instant}
							/>
						</div>
					)}
				</div>
				<span className={styles.label} title={label}>
					{hexagram && <span className={styles.number}>{i + 1}</span>}
					{label}
				</span>
				{isEye && <span className={styles.eyeTag}>✦ 牌眼</span>}
			</>
		);
		const name =
			slot.kind === 'card' && slot.flipped
				? `${label}：已翻開`
				: slot.kind === 'empty'
					? `${label}：空位`
					: `${label}：還沒翻開`;
		return onSelect ? (
			<button type="button" className={styles.slotButton} aria-label={name} onClick={() => onSelect(position.index)}>
				{body}
			</button>
		) : (
			<div className={styles.slotButton} aria-label={name}>
				{body}
			</div>
		);
	};

	if (!hexagram) {
		return (
			<div className={styles.row} role="group" aria-label={`${spread.name}的牌位`}>
				{slots.map((slot, i) => (
					<div key={i} className={styles.rowSlot}>
						{renderSlot(slot, i)}
					</div>
				))}
			</div>
		);
	}

	const toPoints = (points: typeof HEXAGRAM_POINTS) => points.map((p) => `${p.x * 100},${p.y * 100}`).join(' ');
	return (
		<div className={compact ? `${styles.star} ${styles.compact}` : styles.star} role="group" aria-label={`${spread.name}的牌位`}>
			<svg className={styles.lines} viewBox={`0 0 100 ${HEIGHT * 100}`} aria-hidden>
				<polygon points={toPoints(HEXAGRAM_POINTS.slice(0, 3))} />
				<polygon points={toPoints(HEXAGRAM_POINTS.slice(3, 6))} />
			</svg>
			{slots.map((slot, i) => {
				const point = HEXAGRAM_POINTS[i]!;
				const style = { left: `${point.x * 100}%`, top: `${(point.y / HEIGHT) * 100}%` } as CSSProperties;
				return (
					<div key={i} className={styles.starSlot} style={style}>
						{renderSlot(slot, i)}
					</div>
				);
			})}
		</div>
	);
}
