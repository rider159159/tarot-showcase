import type { Page } from '@playwright/test';
import { setAfterword } from '../support/api';
import { insertThreadAnalysis } from '../support/db';
import { expect, historyItems, test, ui } from '../support/fixtures';

// 後記（GLOSSARY.md「後記」、抽牌流程規劃（未公開）「後記」）：問卜者事後在一筆紀錄上補寫的「後來怎麼樣」，隨時可以改。
// 寫、看的地方：歷史紀錄展開的那一筆、問題串的每一筆。整串分析因為後記過期的提示，用一份塞進資料庫的假分析來看（不呼叫 AI）。

/** 剪貼簿換成假的：按「複製」時把文字記下來，測試再拿出來看（不用跟瀏覽器要剪貼簿權限） */
async function stubClipboard(page: Page) {
	await page.addInitScript(() => {
		const copied: string[] = [];
		Object.assign(window, { __copied: copied });
		Object.defineProperty(navigator, 'clipboard', {
			configurable: true,
			value: { writeText: async (text: string) => void copied.push(text) }
		});
	});
}
const lastCopied = (page: Page) => page.evaluate(() => (window as unknown as { __copied: string[] }).__copied.at(-1) ?? '');

test('歷史紀錄：寫後記、重新整理還在、改、清空；有後記時「複製結果」帶上', async ({ page, registerUser, api }) => {
	await registerUser();
	const reading = await api.createReading({ spreadType: 'three-card-time', question: '要不要換工作' });
	await stubClipboard(page);

	// ?open=<id>：直接展開那一筆（單筆頁）
	await page.goto(`/history?open=${reading.id}`);
	const item = historyItems(page).first();
	await expect(item.getByRole('button', { name: ui.history.delete, exact: true })).toBeVisible();
	await expect(item.getByText(ui.afterword.empty, { exact: true })).toBeVisible();
	await expect(item.getByText(ui.afterword.badge, { exact: true })).toHaveCount(0);
	const input = item.getByRole('textbox', { name: ui.afterword.label, exact: true });

	// 按了取消不會存
	await item.getByRole('button', { name: ui.afterword.write, exact: true }).click();
	await input.fill('還沒想好');
	await item.getByRole('button', { name: ui.afterword.cancel, exact: true }).click();
	await expect(input).toHaveCount(0);
	await expect(item.getByText('還沒想好')).toHaveCount(0);

	// 寫：換行照原樣留著
	await item.getByRole('button', { name: ui.afterword.write, exact: true }).click();
	await input.fill('三個月後真的換了\n新主管人不錯');
	await item.getByRole('button', { name: ui.afterword.save, exact: true }).click();
	await expect(input).toHaveCount(0);
	await expect(item.getByText('三個月後真的換了')).toBeVisible();
	await expect(item.getByText(ui.afterword.empty, { exact: true })).toHaveCount(0);
	await expect(item.getByText(ui.afterword.badge, { exact: true })).toBeVisible();

	// 複製結果（JSON）帶上後記
	await item.getByRole('button', { name: ui.result.copy, exact: true }).click();
	expect(JSON.parse(await lastCopied(page))).toMatchObject({ afterword: '三個月後真的換了\n新主管人不錯' });

	// 重新整理還在
	await page.reload();
	await expect(item.getByText('三個月後真的換了')).toBeVisible();

	// 改：輸入框帶著原本的內容
	await item.getByRole('button', { name: ui.afterword.edit, exact: true }).click();
	await expect(input).toHaveValue('三個月後真的換了\n新主管人不錯');
	await input.fill('做了半年，決定再換一次');
	await item.getByRole('button', { name: ui.afterword.save, exact: true }).click();
	await expect(item.getByText('做了半年，決定再換一次')).toBeVisible();
	await expect(item.getByText('三個月後真的換了')).toHaveCount(0);
	await page.reload();
	await expect(item.getByText('做了半年，決定再換一次')).toBeVisible();

	// 清空再儲存＝刪掉後記
	await item.getByRole('button', { name: ui.afterword.edit, exact: true }).click();
	await input.fill('');
	await item.getByRole('button', { name: ui.afterword.save, exact: true }).click();
	await expect(item.getByText(ui.afterword.empty, { exact: true })).toBeVisible();
	await expect(item.getByText('做了半年，決定再換一次')).toHaveCount(0);
	await expect(item.getByText(ui.afterword.badge, { exact: true })).toHaveCount(0);
	await page.reload();
	await expect(item.getByText(ui.afterword.empty, { exact: true })).toBeVisible();
	expect((await api.listReadings()).items[0]).toMatchObject({ id: reading.id, afterword: null });

	// 沒有後記時，複製結果也沒有這個欄位
	await item.getByRole('button', { name: ui.result.copy, exact: true }).click();
	expect(JSON.parse(await lastCopied(page))).not.toHaveProperty('afterword');
});

test('問題串：每一筆收起來就看得到後記、也能寫；整串複製帶上後記', async ({ page, registerUser, api }) => {
	await registerUser();
	const first = await api.createReading({ question: '要不要搬家' });
	const second = await api.createReading({ question: '搬去哪一區', continueFrom: first.id });
	await setAfterword(page.request, first.id, '搬了，樓上很吵');
	await stubClipboard(page);

	await page.goto(`/threads/${second.threadId}`);
	await expect(page.getByRole('heading', { name: ui.thread.timeline(2) })).toBeVisible();
	const steps = page.getByRole('main').getByRole('listitem');
	await expect(steps).toHaveCount(2);
	// 寫過的那筆：不用展開就看得到；沒寫的那筆只有一顆小按鈕（時間軸上不放提示文字）
	await expect(steps.nth(0).getByText('搬了，樓上很吵', { exact: true })).toBeVisible();
	await expect(steps.nth(0).getByRole('button', { name: ui.afterword.edit, exact: true })).toBeVisible();
	await expect(steps.nth(1).getByRole('button', { name: ui.afterword.write, exact: true })).toBeVisible();
	await expect(page.getByText(ui.afterword.empty, { exact: true })).toHaveCount(0);

	await steps.nth(1).getByRole('button', { name: ui.afterword.write, exact: true }).click();
	await steps.nth(1).getByRole('textbox', { name: ui.afterword.label, exact: true }).fill('選了靠近公司的那區');
	await steps.nth(1).getByRole('button', { name: ui.afterword.save, exact: true }).click();
	await expect(steps.nth(1).getByText('選了靠近公司的那區', { exact: true })).toBeVisible();
	await page.reload();
	await expect(steps.nth(1).getByText('選了靠近公司的那區', { exact: true })).toBeVisible();

	// 展開一樣看得到牌，後記還在
	await steps.nth(0).getByRole('button', { expanded: false }).click();
	await expect(steps.nth(0).getByRole('heading', { level: 2, name: /解讀結果/ })).toBeVisible();
	await expect(steps.nth(0).getByText('搬了，樓上很吵', { exact: true })).toBeVisible();

	// 整串複製：每一題的後記排在那一題的牌後面
	await page.getByRole('button', { name: ui.afterword.threadCopy, exact: true }).click();
	const text = await lastCopied(page);
	expect(text).toContain('後記（事後補寫）：搬了，樓上很吵');
	expect(text).toContain('後記（事後補寫）：選了靠近公司的那區');
	expect(text.indexOf('搬了，樓上很吵')).toBeLessThan(text.indexOf('【第 2 題】'));
});

test('整串分析之後改了後記：顯示「後記有更新，可以重新解讀」，不會自己重跑', async ({ page, registerUser, api }) => {
	await registerUser();
	const first = await api.createReading({ question: '要不要搬家' });
	const second = await api.createReading({ question: '搬去哪一區', continueFrom: first.id });
	const threadId = second.threadId!;
	// 整串分析要呼叫 AI 才做得出來：直接塞一份假的（時間往前推，畫面上寫的後記一定比它新）
	const { id: appUserId } = await api.me();
	await insertThreadAnalysis({ threadId, appUserId, readingIds: [first.id, second.id], content: '（假的整串分析）兩次合起來看。' });
	// 整串分析的區塊要「能用 AI」才出現。e2e 的後端沒開 AI，只把 /api/me 的 ai 換成 true（同 layout.spec.ts 換 isAdmin 的做法）；
	// 這條測試不按任何 AI 的按鈕，也記下有沒有人去打分析的 API
	await page.route('**/api/me', async (route) => {
		const response = await route.fetch();
		await route.fulfill({ response, json: { ...(await response.json()), ai: true } });
	});
	const analyzeRequests: string[] = [];
	page.on('request', (request) => {
		if (new URL(request.url()).pathname.endsWith('/analyze')) analyzeRequests.push(request.url());
	});

	await page.goto(`/threads/${threadId}`);
	await expect(page.getByText('（假的整串分析）兩次合起來看。')).toBeVisible();
	await expect(page.getByText(ui.afterword.stale)).toHaveCount(0);
	await expect(page.getByRole('button', { name: ui.afterword.restart, exact: true })).toHaveCount(0);

	const steps = page.getByRole('main').getByRole('listitem');
	await steps.nth(0).getByRole('button', { name: ui.afterword.write, exact: true }).click();
	await steps.nth(0).getByRole('textbox', { name: ui.afterword.label, exact: true }).fill('搬了，樓上很吵');
	await steps.nth(0).getByRole('button', { name: ui.afterword.save, exact: true }).click();

	// 提示出來、可以按重新解讀；舊的分析還在，沒有自己重跑
	await expect(page.getByText(ui.afterword.stale, { exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: ui.afterword.restart, exact: true })).toBeVisible();
	await expect(page.getByText('（假的整串分析）兩次合起來看。')).toBeVisible();
	await page.reload();
	await expect(page.getByText(ui.afterword.stale, { exact: true })).toBeVisible();
	expect(analyzeRequests).toEqual([]);
});
