import { expect, historyItems, test, ui } from '../support/fixtures';

// e2e 不測 AI（解讀、追問、多題解讀），也絕對不打真的 Claude：後端沒設 ANTHROPIC_API_KEY（support/env.ts）。
// 這裡只確認「沒開 AI」時 AI 的入口都不出現、頁面照常。

test('沒開 AI：抽牌結果、歷史紀錄、問題串都沒有 AI 的按鈕', async ({ page, registerUser, api, drawPage }) => {
	await registerUser();
	// 後端確實沒開 AI；直接打解讀的 API 也只會拿到 503，不會呼叫到 Claude
	expect((await api.me()).ai).toBe(false);

	await drawPage.goto();
	const reading = await drawPage.quickDraw({ question: '沒有 AI 也能看結果嗎' });
	const interpret = await page.request.post(`/api/readings/${reading.id}/interpret`);
	expect(interpret.status()).toBe(503);
	expect((await interpret.json()).code).toBe('AI_UNAVAILABLE');

	await expect(drawPage.result.cards.first()).toBeVisible();
	await expect(page.getByRole('button', { name: ui.ai.interpret })).toHaveCount(0);
	await expect(page.getByRole('button', { name: ui.ai.multi })).toHaveCount(0);

	await page.goto('/history');
	const item = historyItems(page).first();
	await item.getByRole('button', { expanded: false }).click();
	await expect(item.getByRole('button', { name: ui.history.delete, exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: ui.ai.interpret })).toHaveCount(0);

	// 兩筆的問題串（夠格整串分析）也不出現多題解讀
	const next = await api.createReading({ question: '換個角度再問', continueFrom: reading.id });
	await page.goto(`/threads/${next.threadId}`);
	await expect(page.getByRole('heading', { name: ui.thread.timeline(2) })).toBeVisible();
	await expect(page.getByRole('button', { name: ui.ai.analyzeThread })).toHaveCount(0);
	await expect(page.getByRole('button', { name: new RegExp(ui.ai.multi) })).toHaveCount(0);
});
