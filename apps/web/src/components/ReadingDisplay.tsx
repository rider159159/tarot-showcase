import { getCard, getSpread, positionOf } from '@tarot/content';
import type { Reading } from '@/lib/api';
import { CardResult } from './CardResult';
import { NoReversalsNote } from './Reversals';
import { SpreadLayout } from './SpreadLayout';
import styles from './ReadingDisplay.module.css';

/**
 * 結果頁頂端的「怎麼看這一頁」（抽牌流程規劃（未公開） 第一段第 5 項）：先自己看牌，再看 AI（docs/reading-rules.md 第 5 條）。
 * 收在 details 裡，看過的人不會被擋著。不能用 article：e2e 用 article 數結果有幾張牌。
 */
function ReadingGuide({ ai, hasFeeling }: { ai: boolean; hasFeeling: boolean }) {
	return (
		<details className={styles.guide}>
			<summary>怎麼看這一頁？</summary>
			<ol className={styles.guideList}>
				<li>每張牌最上面寫著它的位置，跟這個位置在問什麼。先對著你的問題，一個位置一個位置看。</li>
				<li>牌名旁邊的「正位／逆位」決定看哪一段牌義。</li>
				<li>每個位置以上面那張主牌為主。一張牌的意思很多，底下的補助牌只是告訴你主牌這次是哪一種意思、以什麼方式呈現；補助牌本身不另外解讀。</li>
				<li>點牌名會在新分頁打開那張牌的牌義頁，正位、逆位的意思都看得到。</li>
				{hasFeeling && <li>最後一張「你的感受」，是你自己對這件事內心真正的感受。</li>}
				<li>想想這些牌跟你的處境有什麼關聯，每張牌底下的關鍵字可以幫你抓重點。</li>
				{ai && <li>自己看過一輪之後，再按「AI 解讀」看另一個角度。</li>}
			</ol>
		</details>
	);
}

/** 點星形上的位置捲到牌義：平常滑過去，系統設定「減少動態效果」就直接跳過去 */
function scrollBehavior(): ScrollBehavior {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}

/** 一次占卜的完整結果。六芒星先排一張星形全貌（點一個位置捲到它的牌義），主要的牌依位置排下來，感受牌（舊站叫「靈感牌」）另起一區。 */
export function ReadingDisplay({
	reading,
	guide
}: {
	reading: Reading;
	/** 給了就在問題下面放「怎麼看這一頁」（單筆紀錄的頁面用；歷史、問題串頁展開的不放） */
	guide?: { ai: boolean };
}) {
	const spread = getSpread(reading.spreadType);
	const isFeeling = (positionIndex: number) => spread.positions[positionIndex]?.role === 'feeling';
	const mainCards = reading.cards.filter((card) => !isFeeling(card.positionIndex));
	const feelingCard = reading.cards.find((card) => isFeeling(card.positionIndex));
	const eyeCard = reading.cards.find((card) => card.isEye);
	const anchor = (positionIndex: number) => `card-${reading.id}-${positionIndex}`;

	return (
		<section className={styles.display}>
			<h2 className={styles.title}>{spread.name} — 解讀結果</h2>
			{reading.question && <p className={styles.question}>問題：{reading.question}</p>}
			{eyeCard && (
				<p className={styles.eyeBanner}>
					✦ 觸發自動抽牌・牌眼：「{positionOf(reading.spreadType, eyeCard).label}」{getCard(eyeCard.cardId).nameCht}
					{eyeCard.isReversed ? '（逆位）' : '（正位）'} — 可能是這次塔羅問題的核心
				</p>
			)}
			<NoReversalsNote useReversals={reading.useReversals} />
			{guide && <ReadingGuide ai={guide.ai} hasFeeling={feelingCard !== undefined} />}
			{spread.layout === 'hexagram' && (
				<SpreadLayout
					spreadType={reading.spreadType}
					labels={reading.cards.map((card) => positionOf(reading.spreadType, card).label)}
					cards={reading.cards}
					revealed={reading.cards.length}
					instant
					onSelect={(positionIndex) =>
						document.getElementById(anchor(positionIndex))?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' })
					}
				/>
			)}
			{mainCards.map((card) => (
				<CardResult key={card.positionIndex} id={anchor(card.positionIndex)} spreadType={reading.spreadType} card={card} />
			))}
			{feelingCard && (
				<>
					<hr className={styles.divider} />
					<div className={styles.feeling}>
						<h3 className={styles.feelingTitle}>你的感受</h3>
						<CardResult spreadType={reading.spreadType} card={feelingCard} />
					</div>
				</>
			)}
			<footer className={`mono-note ${styles.footer}`}>
				<time dateTime={reading.createdAt}>{new Date(reading.createdAt).toLocaleString('zh-TW')}</time>
			</footer>
		</section>
	);
}
