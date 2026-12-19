import { cardGroups } from '@tarot/content';
import type { Metadata } from 'next';
import Link from 'next/link';
import { cardHref, cardImagePath } from '@/components/CardNameLink';
import styles from './cards.module.css';

export const metadata: Metadata = {
	title: '牌義',
	description: '78 張塔羅牌的正位、逆位牌義與關鍵字：大阿爾克那 22 張，權杖、聖杯、寶劍、錢幣各 14 張。'
};

/** 牌義列表：大阿爾克那一組、四個花色各一組，點一張進單張的牌義頁。牌的資料全部在 @tarot/content。 */
export default function CardsPage() {
	return (
		<main className="page">
			<h1 className="page-title">牌義</h1>
			<p className={styles.intro}>
				一副塔羅牌有 78 張：大阿爾克那（大牌）22 張，小阿爾克那分成權杖、聖杯、寶劍、錢幣四個花色，各 14 張。點一張牌看它的正位、逆位牌義。
			</p>
			<ul className={styles.jump} aria-label="跳到分組">
				{cardGroups.map((group) => (
					<li key={group.key}>
						<a href={`#${group.key}`} className={`pill ${styles.jumpLink}`}>
							{group.name}
						</a>
					</li>
				))}
			</ul>
			{cardGroups.map((group) => (
				<section key={group.key} id={group.key} className={styles.group} aria-labelledby={`${group.key}-title`}>
					<header className={styles.groupHeader}>
						<h2 id={`${group.key}-title`} className={styles.groupTitle}>
							{group.name}
						</h2>
						<span className="mono-note">{group.cards.length} 張</span>
					</header>
					<ul className={styles.grid}>
						{group.cards.map((card) => (
							<li key={card.id}>
								<Link href={cardHref(card.id)} className={styles.item}>
									{/* 牌名就在旁邊，圖不用再念一次 */}
									<img src={cardImagePath(card.id)} alt="" width={600} height={1036} loading="lazy" decoding="async" />
									<span className={styles.name}>{card.nameCht}</span>
									<span className={styles.english}>{card.name}</span>
								</Link>
							</li>
						))}
					</ul>
				</section>
			))}
		</main>
	);
}
