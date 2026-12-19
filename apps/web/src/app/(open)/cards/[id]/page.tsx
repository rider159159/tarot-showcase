import { allCards, cardGroupOf, cardIds, getCard, isCardId } from '@tarot/content';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cardHref, cardImagePath } from '@/components/CardNameLink';
import styles from '../cards.module.css';

// 78 張在 build 時全部產好；不在裡面的 id 直接 404，不會在執行時才去產
export const dynamicParams = false;

export function generateStaticParams() {
	return cardIds.map((id) => ({ id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
	const { id } = await params;
	if (!isCardId(id)) return {};
	const card = getCard(id);
	return {
		title: `${card.nameCht}（${card.name}）牌義`,
		description: `塔羅牌「${card.nameCht}」（${card.name}）的正位、逆位牌義。關鍵字：${card.keywords.join('、')}。`
	};
}

/** 一張牌的牌義：卡面、牌名、關鍵字、正位與逆位牌義，回列表與上一張／下一張（照 allCards 的順序，第一張沒有上一張、最後一張沒有下一張）。 */
export default async function CardPage({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	if (!isCardId(id)) notFound();
	const card = getCard(id);
	const group = cardGroupOf(card);
	const index = allCards.indexOf(card);
	const previous = index > 0 ? allCards[index - 1] : undefined;
	const next = allCards[index + 1];

	return (
		<main className="page">
			<p className={styles.back}>
				<Link href={`/cards#${group.key}`}>← 回牌義列表</Link>
			</p>
			<article className={styles.card}>
				<img
					className={styles.cardImage}
					src={cardImagePath(card.id)}
					alt={card.nameCht}
					width={600}
					height={1036}
					decoding="async"
				/>
				<div className={styles.cardInfo}>
					<header>
						<p className="mono-note">{card.arcana === 'major' ? group.name : `小阿爾克那・${group.name}`}</p>
						<h1 className={styles.cardName}>{card.nameCht}</h1>
						<p className={styles.cardEnglish}>{card.name}</p>
					</header>
					<ul className={styles.keywords} aria-label="關鍵字">
						{card.keywords.map((keyword) => (
							<li key={keyword} className={styles.keyword}>
								{keyword}
							</li>
						))}
					</ul>
					<section className={styles.meaning} aria-labelledby="upright">
						<h2 id="upright" className={styles.meaningTitle}>
							正位
						</h2>
						<p>{card.meaningUpright}</p>
					</section>
					<section className={styles.meaning} aria-labelledby="reversed">
						<h2 id="reversed" className={`${styles.meaningTitle} ${styles.reversedTitle}`}>
							逆位
						</h2>
						<p>{card.meaningReversed}</p>
					</section>
				</div>
			</article>
			<footer className={styles.pager}>
				{previous ? (
					<Link href={cardHref(previous.id)} rel="prev">
						← 上一張：{previous.nameCht}
					</Link>
				) : (
					<span />
				)}
				{next && (
					<Link href={cardHref(next.id)} rel="next" className={styles.next}>
						下一張：{next.nameCht} →
					</Link>
				)}
			</footer>
		</main>
	);
}
