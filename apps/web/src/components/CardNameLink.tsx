import type { CardId } from '@tarot/content';
import styles from './CardNameLink.module.css';

/** 一張牌的牌義頁 */
export function cardHref(cardId: CardId) {
	return `/cards/${cardId}`;
}

/** 卡面圖檔（同 CardImage 的 cardImageSrc；那個檔是 client component，server component 拿不到它的函式） */
export function cardImagePath(cardId: CardId) {
	return `/cards/${cardId}.webp`;
}

/**
 * 結果裡的牌名（主牌、補助牌），連到那張牌的牌義頁，一律開新分頁。
 * 抽完的結果是畫面上的狀態，同一頁開的話按上一頁回來就不見了；歷史紀錄、問題串展開的那筆回來也會收起來（2026-11-29 實測）。
 * 用一般的 <a>：開新分頁用不到 Next 的換頁，也不必替每個牌名預先抓牌義頁。
 */
export function CardNameLink({ cardId, name }: { cardId: CardId; name: string }) {
	return (
		<a href={cardHref(cardId)} target="_blank" rel="noopener" className={styles.link} title={`在新分頁看「${name}」的牌義`}>
			{name}
		</a>
	);
}
