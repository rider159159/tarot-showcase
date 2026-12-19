import { expect, historyItems, test, ui } from '../support/fixtures';

test('歷史紀錄：剛抽的在最上面、搜尋找得到、刪除後不見了', async ({ page, registerUser, api, drawPage }) => {
	await registerUser();
	// 先放一筆不相干的舊紀錄，搜尋時才看得出有沒有篩掉
	await api.createReading({ question: '要不要搬家' });

	await drawPage.goto();
	const question = '下半年適合換工作嗎';
	await drawPage.quickDraw({ spread: 'three-card-linear', question });
	await page.getByRole('link', { name: ui.result.history, exact: true }).click();

	await expect(page).toHaveURL('/history');
	await expect(page.getByRole('heading', { level: 1, name: ui.history.title })).toBeVisible();
	const items = historyItems(page);
	await expect(items).toHaveCount(2);
	// 新的在前
	await expect(items.first()).toContainText(question);
	await expect(items.nth(1)).toContainText('要不要搬家');

	// 搜尋：送出才搜，搜尋字放在網址上
	await page.getByRole('searchbox', { name: ui.history.search }).fill('換工作');
	await page.getByRole('button', { name: ui.history.searchButton, exact: true }).click();
	await expect(page).toHaveURL('/history?q=%E6%8F%9B%E5%B7%A5%E4%BD%9C');
	await expect(page.getByText(ui.history.found('換工作', 1))).toBeVisible();
	await expect(items).toHaveCount(1);
	await expect(items.first()).toContainText(question);

	// 展開 → 刪除（會跳 confirm，先掛好按確定）
	await items.first().getByRole('button', { expanded: false }).click();
	page.once('dialog', (dialog) => void dialog.accept());
	await items.first().getByRole('button', { name: ui.history.delete, exact: true }).click();
	await expect(page.getByText(ui.history.notFound('換工作'))).toBeVisible();

	// 沒有搜尋的列表也只剩那筆舊的
	await page.goto('/history');
	await expect(items).toHaveCount(1);
	await expect(items.first()).toContainText('要不要搬家');
	expect((await api.listReadings({ q: '換工作' })).totalCount).toBe(0);
});
