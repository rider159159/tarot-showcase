// 版型檢查用的斷言與極端資料（layout.spec.ts、card-fan.spec.ts 用）。
import { expect, type Locator, type Page } from '@playwright/test';

/** 顯示名稱的上限是 50 字（註冊頁、後端都擋這個數字）：中文、沒有空格的英文各一個塞滿的 */
export const LONG_NAMES = {
	中文: '很長的顯示名稱'.repeat(8).slice(0, 50),
	沒有空格的英文: 'Bartholomew'.repeat(5).slice(0, 50)
} as const;

/** 問題的上限是 500 字。中文會自己斷行；沒有空格的英文（例如貼一串網址）要靠 CSS 才斷得開 */
export const LONG_QUESTIONS = {
	中文: '接下來三個月，我在工作上會遇到什麼樣的挑戰，又該怎麼面對，'.repeat(20).slice(0, 500),
	沒有空格的英文: 'abcdefghijklmnopqrstuvwxyz'.repeat(20).slice(0, 500)
} as const;

/** 六芒星的位置名稱上限 20 字：中文、寬字母各一種塞滿 */
export const LONG_LABELS = ['對方心裡真正的想法與感受到底是什麼樣子呢', 'W'.repeat(20)] as const;

/** 後記的上限是 1000 字：沒有空格的英文塞滿（跟上面的長問題不一樣，免得 getByText 對到兩個地方） */
export const LONG_AFTERWORD = 'thereafterwardsomethinghappened'.repeat(40).slice(0, 1000);

/** 整頁沒有橫向捲軸：內容的寬度沒有超出畫面 */
export async function expectNoHorizontalScroll(page: Page, where: string) {
	const { scrollWidth, clientWidth } = await page.evaluate(() => ({
		scrollWidth: document.documentElement.scrollWidth,
		clientWidth: document.documentElement.clientWidth
	}));
	expect(scrollWidth, `${where}：出現橫向捲軸（內容寬 ${scrollWidth}px，畫面寬 ${clientWidth}px）`).toBeLessThanOrEqual(clientWidth);
}

/**
 * 元素的右緣沒有超出外框。外框是 overflow: hidden 時，超出的部分直接被切掉，整頁的 scrollWidth 量不出來，要逐一確認。
 * （刻意截成「…」的元素用這個：它的內容本來就比自己寬，只要整顆在框裡就好）
 */
export async function expectInside(element: Locator, container: Locator, what: string) {
	const right = await element.evaluate((el) => el.getBoundingClientRect().right);
	const containerRight = await container.evaluate((el) => el.getBoundingClientRect().right);
	expect(right, `${what}：右緣超出外框`).toBeLessThanOrEqual(containerRight + 1);
}

/** 文字有斷行：內容沒有比元素自己寬（沒斷行的長字串會撐出去，或被外框切掉） */
export async function expectTextWraps(element: Locator, what: string) {
	const { scrollWidth, clientWidth } = await element.evaluate((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
	expect(scrollWidth, `${what}：沒有斷行，內容比自己寬`).toBeLessThanOrEqual(clientWidth + 1);
}
