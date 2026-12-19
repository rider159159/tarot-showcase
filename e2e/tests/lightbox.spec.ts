import { getCard } from '@tarot/content';
import { expect, test } from '../support/fixtures';

// 點卡面放大（apps/web/src/components/Lightbox.tsx，原生 <dialog>）。
// 用鍵盤的人：打開後焦點要在燈箱裡、不會跑到後面的頁面，Esc 關得掉，關掉後回到原本那張牌。

test('燈箱：打開後焦點在關閉鈕、Tab 不會落到後面的頁面；Esc 關閉後焦點回到那張牌；點暗底也能關', async ({ page, registerUser, drawPage }) => {
	await registerUser();
	await drawPage.goto();
	const reading = await drawPage.quickDraw({ question: '今天該注意什麼' });
	const name = getCard(reading.cards[0]!.cardId).nameCht;
	const cardButton = page.getByRole('button', { name: `放大檢視 ${name}`, exact: true }).first();

	await cardButton.focus();
	await page.keyboard.press('Enter');
	const dialog = page.getByRole('dialog', { name: '放大檢視塔羅牌' });
	await expect(dialog).toBeVisible();
	await expect(dialog.getByRole('button', { name: '關閉' })).toBeFocused();

	// 燈箱裡能聚焦的只有關閉鈕：按 Tab 之後焦點要嘛還在燈箱裡，要嘛離開頁面（到瀏覽器自己的介面），不會是後面的牌或按鈕
	await page.keyboard.press('Tab');
	const focus = await dialog.evaluate((element) => {
		const active = document.activeElement;
		return active === null || active === document.body || element.contains(active);
	});
	expect(focus).toBe(true);

	await page.keyboard.press('Escape');
	await expect(dialog).toHaveCount(0);
	await expect(cardButton).toBeFocused();

	await cardButton.click();
	await expect(dialog).toBeVisible();
	await page.mouse.click(5, 5);
	await expect(dialog).toHaveCount(0);
});
