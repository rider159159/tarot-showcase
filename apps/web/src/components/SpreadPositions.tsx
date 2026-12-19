import { getSpread, pickablePositions, positionOf, type SpreadKey } from '@tarot/content';
import styles from './SpreadPositions.module.css';

/**
 * 抽牌前先看這個牌陣每個位置在問什麼（抽牌流程規劃（未公開） 第一段第 4 項）。
 * 會自訂位置名稱的牌陣（六芒星）有自己的輸入框，不用這個。
 */
export function SpreadPositions({ spreadType }: { spreadType: SpreadKey }) {
	const spread = getSpread(spreadType);
	return (
		<div className={styles.positions}>
			<p className={styles.title}>每個位置在問什麼</p>
			<ol className={styles.list}>
				{spread.positions.map((position) => (
					<li key={position.index}>
						<span className={styles.label}>{position.label}</span>
						<span className={styles.description}>{position.description}</span>
					</li>
				))}
			</ol>
		</div>
	);
}

/**
 * 模擬抽牌選牌時：下一張會放到哪個位置、那個位置在問什麼。
 * 點滿之後到送出前還有一小段等待，那時候不顯示（沒有下一張了）。
 */
export function NextPosition({ spreadType, labels, picked }: { spreadType: SpreadKey; labels: readonly string[]; picked: number }) {
	const positions = pickablePositions(spreadType);
	const total = positions.length;
	const position = picked < total ? positions[picked] : null;
	const next = position ? positionOf(spreadType, { positionIndex: position.index, label: labels[position.index] }) : null;
	return (
		<p className={styles.next} aria-live="polite">
			{next ? (
				<>
					<span className={styles.nextLabel}>
						下一張：{next.label}（{picked + 1}／{total}）
					</span>
					<span className={styles.description}>{next.custom ? '你自訂的位置' : next.description}</span>
				</>
			) : (
				<span className={styles.nextLabel}>都選好了</span>
			)}
		</p>
	);
}
