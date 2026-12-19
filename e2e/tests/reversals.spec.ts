import { expect, historyItems, test, type Reading, ui } from '../support/fixtures';

// 逆位開關（抽牌流程規劃（未公開）「逆位」；GLOSSARY.md「逆位」）：抽牌表單上的「使用逆位」，預設開、記在瀏覽器。
// 關掉時這一次的每一張牌（主牌、補助牌、感受牌）都是正位；快速模式、模擬抽牌、先列好題目都吃這個開關。
// 抽到哪張是加密亂數，「全部正位」以後端回的紀錄（useReversals＝false、每張 isReversed＝false）跟畫面一起看。

/** 後端存的紀錄：沒用逆位，主牌、補助牌全部正位 */
function expectUprightReading(reading: Reading) {
	expect(reading.useReversals).toBe(false);
	expect(reading.cards.flatMap((card) => [card.isReversed, card.support?.isReversed])).toEqual(
		Array(reading.cards.length * 2).fill(false)
	);
}

test('預設是開的：勾著「使用逆位」、看得到說明；抽完是有用逆位的紀錄，結果不顯示「沒有用逆位」', async ({ page, registerUser, drawPage }) => {
	await registerUser();
	await drawPage.goto();
	await expect(drawPage.reversalsToggle).toBeChecked();
	await expect(page.getByText(ui.reversals.hint, { exact: true })).toBeVisible();
	// 模擬抽牌跟快速模式是同一個開關
	await drawPage.selectMode('quick');
	await expect(drawPage.reversalsToggle).toBeChecked();

	const reading = await drawPage.quickDraw({ spread: 'single' });
	expect(reading.useReversals).toBe(true);
	await drawPage.result.expectStructure(reading);
	await expect(drawPage.result.noReversalsNote).toHaveCount(0);
});

test('關掉後快速模式抽六芒星：七張主牌、七張補助牌都是正位，結果上寫著這次沒有用逆位', async ({ registerUser, drawPage }) => {
	await registerUser();
	await drawPage.goto();
	await drawPage.setReversals(false);

	const reading = await drawPage.quickDraw({ spread: 'hexagram' });
	expectUprightReading(reading);
	await drawPage.result.expectStructure(reading);
	await drawPage.result.expectAllUpright(reading);
	await expect(drawPage.result.noReversalsNote).toBeVisible();
});

test('關掉後模擬抽牌（靜心、洗牌、選牌、翻牌）：三張牌加感受牌也全部正位', async ({ registerUser, drawPage }) => {
	await registerUser();
	await drawPage.goto();
	await drawPage.setReversals(false);

	const reading = await drawPage.interactiveDraw({ spread: 'three-card-time' });
	expectUprightReading(reading);
	await drawPage.result.expectStructure(reading);
	await drawPage.result.expectAllUpright(reading);
	await expect(drawPage.result.noReversalsNote).toBeVisible();
});

test('關掉後重新整理，開關還是關的；再打開，重新整理也記得', async ({ page, registerUser, drawPage }) => {
	await registerUser();
	await drawPage.goto();
	await drawPage.setReversals(false);

	await page.reload();
	await expect(drawPage.drawButton()).toBeVisible();
	await expect(drawPage.reversalsToggle).not.toBeChecked();
	// 換抽牌方式不會動到它
	await drawPage.selectMode('quick');
	await expect(drawPage.reversalsToggle).not.toBeChecked();
	await drawPage.selectMode('interactive');
	await expect(drawPage.reversalsToggle).not.toBeChecked();

	await drawPage.setReversals(true);
	await page.reload();
	await expect(drawPage.drawButton()).toBeVisible();
	await expect(drawPage.reversalsToggle).toBeChecked();
});

test('先列好題目也吃這個開關；抽到一半鎖住，同一組題目規則一樣', async ({ page, registerUser, drawPage }) => {
	await registerUser();
	await drawPage.goto();
	await drawPage.selectMode('quick');
	await drawPage.setReversals(false);

	const { plan } = ui.draw;
	await page.getByRole('checkbox', { name: plan.toggle }).check();
	await drawPage.selectSpread('three-card-time');
	await page.getByRole('textbox', { name: plan.question(1), exact: true }).fill('A 方案適合我嗎？');
	await page.getByRole('textbox', { name: plan.question(2), exact: true }).fill('B 方案適合我嗎？');
	await drawPage.drawButton(plan.start).click();

	await expect(page.getByText(plan.progress(1, 2))).toBeVisible();
	await expect(drawPage.reversalsToggle).toBeDisabled();
	await expect(drawPage.reversalsToggle).not.toBeChecked();
	const reading = await drawPage.submit(plan.draw(1));
	expectUprightReading(reading);
	await drawPage.result.expectAllUpright(reading);
	await expect(drawPage.result.noReversalsNote).toBeVisible();
});

test('歷史紀錄：沒用逆位的那筆展開後有那行小字，有用逆位的沒有', async ({ page, registerUser, api }) => {
	await registerUser();
	const withReversals = await api.createReading({ spreadType: 'three-card-time', question: '有用逆位的那一筆' });
	const without = await api.createReading({ spreadType: 'three-card-time', question: '沒用逆位的那一筆', useReversals: false });
	expect(withReversals.useReversals).toBe(true);
	expectUprightReading(without);

	const items = historyItems(page);
	const note = page.getByText(ui.reversals.resultNote, { exact: true });

	await page.goto(`/history?open=${without.id}`);
	await expect(items.filter({ hasText: '沒用逆位的那一筆' }).getByText(ui.reversals.resultNote, { exact: true })).toBeVisible();
	await expect(note).toHaveCount(1);

	await page.goto(`/history?open=${withReversals.id}`);
	await expect(items.filter({ hasText: '有用逆位的那一筆' }).getByRole('button', { expanded: true })).toBeVisible();
	await expect(note).toHaveCount(0);
});
