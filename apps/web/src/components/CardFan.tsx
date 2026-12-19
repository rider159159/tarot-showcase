'use client';

import { DECK_SIZE } from '@tarot/content';
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import styles from './CardFan.module.css';

const CARD_RATIO = 380 / 220; // 牌高／寬，跟 card-back.svg 一樣

interface TableLayout {
	readonly rows: readonly number[];
	readonly cardWidth: number;
	readonly rowGap: number;
	readonly sag: number;
	readonly maxAngle: number;
	readonly padX: number;
	readonly padTop: number;
	readonly padBottom: number;
}

/**
 * 依容器寬度把 78 張牌一次全展開成多層弧形牌海（無左右捲軸）：
 * - 桌機：3 排弧形（26 / 26 / 26），像占卜師在桌布上劃開整副牌
 * - 平板：4 排弧形（19 / 20 / 20 / 19）
 * - 手機：5 排弧形（15 / 16 / 16 / 16 / 15），每張露邊約 20px，好點又不需左右滑動
 */
function layoutFor(width: number): TableLayout {
	if (width >= 660) {
		return {
			rows: [26, 26, 26],
			cardWidth: 60,
			rowGap: 72,
			sag: 18,
			maxAngle: 14,
			padX: 24,
			padTop: 28,
			padBottom: 18
		};
	}
	if (width >= 480) {
		return {
			rows: [19, 20, 20, 19],
			cardWidth: 50,
			rowGap: 58,
			sag: 14,
			maxAngle: 13,
			padX: 18,
			padTop: 24,
			padBottom: 16
		};
	}
	return {
		rows: [15, 16, 16, 16, 15],
		cardWidth: Math.max(38, Math.min(46, Math.round(width * 0.12))),
		rowGap: 48,
		sag: 10,
		maxAngle: 11,
		padX: 12,
		padTop: 22,
		padBottom: 14
	};
}

/** 固定雜湊微偏（-1 到 1），模擬人手展牌時每張牌細微的高低與傾角差異，且 SSR／重繪一致。 */
function organicJitter(seed: number): number {
	const raw = Math.sin((seed + 1) * 12.9898) * 43758.5453;
	return (raw - Math.floor(raw)) * 2 - 1;
}

/**
 * 現實感牌海：78 張牌一次全展開在桌面上（多層微弧疊牌），完全不用左右滑動。
 * 點一張，它就從牌陣中抽出飛到上方牌位；若觸發自動抽牌（牌眼），該牌會先泛起金光自行跳出。
 */
export function CardFan({
	count,
	picks,
	onPick,
	disabled,
	autoDrawingIndex = null,
	eyeNotice = null
}: {
	count: number;
	picks: readonly number[];
	onPick: (index: number) => void;
	disabled: boolean;
	/** 正在觸發自動抽牌（牌眼）跳出的牌索引，會顯示金光抬起動畫 */
	autoDrawingIndex?: number | null;
	/** 觸發牌眼時顯示的簡短提示 */
	eyeNotice?: string | null;
}) {
	const tableRef = useRef<HTMLDivElement>(null);
	const [width, setWidth] = useState(360);

	useLayoutEffect(() => {
		const element = tableRef.current;
		if (!element) return;
		// 第一次畫出來之前就量好：牌的大小一開始就對，呼叫端掛上後量到的牌海高度也是對的
		if (element.clientWidth > 0) setWidth(element.clientWidth);
		const observer = new ResizeObserver(([entry]) => {
			if (entry && entry.contentRect.width > 0) setWidth(entry.contentRect.width);
		});
		observer.observe(element);
		return () => observer.disconnect();
	}, []);

	const layout = layoutFor(width);
	const cardHeight = layout.cardWidth * CARD_RATIO;
	const maxCols = Math.max(...layout.rows);
	const innerWidth = Math.max(layout.cardWidth + 16, width - layout.padX * 2);
	const step = maxCols > 1 ? (innerWidth - layout.cardWidth) / (maxCols - 1) : 0;
	const boardHeight = layout.padTop + (layout.rows.length - 1) * layout.rowGap + cardHeight + layout.sag + layout.padBottom;

	const full = picks.length >= count;
	const locked = disabled || full || autoDrawingIndex !== null;

	const placed: {
		index: number;
		rowIndex: number;
		colIndex: number;
		left: number;
		top: number;
		rotate: number;
		zIndex: number;
	}[] = [];

	let cursor = 0;
	layout.rows.forEach((rowLen, rowIndex) => {
		const rowSpan = (rowLen - 1) * step + layout.cardWidth;
		const startX = layout.padX + (innerWidth - rowSpan) / 2;
		const half = (rowLen - 1) / 2 || 1;
		for (let colIndex = 0; colIndex < rowLen && cursor < DECK_SIZE; colIndex++, cursor++) {
			const index = cursor;
			const t = (colIndex - half) / half; // -1（最左）到 1（最右）
			const dy = organicJitter(index * 3 + 1) * 1.6;
			const dAngle = organicJitter(index * 3 + 2) * 1.1;
			placed.push({
				index,
				rowIndex,
				colIndex,
				left: startX + colIndex * step,
				top: layout.padTop + rowIndex * layout.rowGap + layout.sag * t * t + dy,
				rotate: t * layout.maxAngle + dAngle,
				zIndex: rowIndex * 30 + colIndex + 1
			});
		}
	});

	return (
		<div>
			<p className={styles.counter} aria-live="polite">
				已選 <strong>{picks.length}</strong> / {count}
				{full && <span className={styles.done}> — 完成</span>}
			</p>
			{eyeNotice && (
				<p className={styles.eyeNotice} role="status" aria-live="polite">
					{eyeNotice}
				</p>
			)}
			<div ref={tableRef} className={styles.table}>
				<div
					className={styles.board}
					role="group"
					aria-label={`牌海，點選 ${count} 張`}
					style={{ height: boardHeight }}
				>
					{placed.map(({ index, rowIndex, colIndex, left, top, rotate, zIndex }) => {
						const picked = picks.includes(index);
						const jumping = autoDrawingIndex === index;
						const className = [styles.card, picked ? styles.picked : '', jumping ? styles.eyeJump : '']
							.filter(Boolean)
							.join(' ');
						const style = {
							left,
							top,
							width: layout.cardWidth,
							zIndex: jumping ? 400 : zIndex,
							'--rotate': `${rotate.toFixed(2)}deg`,
							'--delay': `${rowIndex * 45 + colIndex * 5}ms`
						} as CSSProperties;
						return (
							<button
								key={index}
								type="button"
								className={className}
								style={style}
								disabled={locked || picked}
								aria-label={`第 ${index + 1} 張牌`}
								onClick={() => onPick(index)}
							>
								<img src="/cards/card-back.svg" alt="" aria-hidden />
							</button>
						);
					})}
				</div>
			</div>
			<p className={styles.caption}>78 張牌已全數展開，憑直覺點選</p>
		</div>
	);
}
