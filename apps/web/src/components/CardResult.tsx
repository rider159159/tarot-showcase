import { getCard, positionOf, type DrawnCard, type SpreadKey } from '@tarot/content';
import { CardImage } from './CardImage';
import { CardNameLink } from './CardNameLink';
import styles from './CardResult.module.css';

/** 補助牌：沒有自己的意思，只說明上面那張主牌這次是哪一面、以什麼方式呈現（GLOSSARY.md）。 */
function SupportCard({ support }: { support: NonNullable<DrawnCard['support']> }) {
	const info = getCard(support.cardId);
	const meaning = support.isReversed ? info.meaningReversed : info.meaningUpright;
	return (
		<aside className={styles.support} aria-label="補助牌">
			<CardImage cardId={support.cardId} reversed={support.isReversed} size="sm" />
			<div className={styles.info}>
				<p className={styles.supportLabel}>補助牌 · 說明主牌這次呈現的方式</p>
				<h4 className={styles.supportName}>
					<CardNameLink cardId={support.cardId} name={info.nameCht} />
					<span className={support.isReversed ? `${styles.orientation} ${styles.reversed}` : styles.orientation}>
						{support.isReversed ? '（逆位）' : '（正位）'}
					</span>
				</h4>
				<p className={styles.meaning}>{meaning}</p>
			</div>
		</aside>
	);
}

/** 結果頁的一張牌：位置、卡面、牌名與正逆位、英文名、牌義、關鍵字。 */
export function CardResult({ spreadType, card, id }: { spreadType: SpreadKey; card: DrawnCard; id?: string }) {
	const position = positionOf(spreadType, card);
	const info = getCard(card.cardId);
	const meaning = card.isReversed ? info.meaningReversed : info.meaningUpright;

	return (
		<article className={card.isEye ? `${styles.result} ${styles.eyeResult}` : styles.result} id={id}>
			<header className={styles.header}>
				<div className={styles.headerTop}>
					<span className={styles.label}>{position.label}</span>
					{card.isEye && <span className={styles.eyeBadge}>✦ 牌眼・自動抽牌核心</span>}
				</div>
				<small className={styles.description}>{position.custom ? '你自訂的位置' : position.description}</small>
			</header>
			<div className={styles.body}>
				<CardImage cardId={card.cardId} reversed={card.isReversed} />
				<div className={styles.info}>
					<h3 className={styles.name}>
						<CardNameLink cardId={card.cardId} name={info.nameCht} />
						<span className={card.isReversed ? `${styles.orientation} ${styles.reversed}` : styles.orientation}>
							{card.isReversed ? '（逆位）' : '（正位）'}
						</span>
					</h3>
					<p className={styles.english}>{info.name}</p>
					<p className={styles.meaning}>{meaning}</p>
					<div className={styles.keywords}>
						{info.keywords.map((keyword) => (
							<span key={keyword} className={styles.keyword}>
								{keyword}
							</span>
						))}
					</div>
				</div>
			</div>
			{card.support && <SupportCard support={card.support} />}
		</article>
	);
}
