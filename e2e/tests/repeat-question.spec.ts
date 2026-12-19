import { expect, test, ui } from '../support/fixtures';

// 重問提醒（docs/reading-rules.md「提醒」）：只比一字不差、不擋人；固定的小字一直都在。

const question = '他現在對我是什麼想法';

test('問題跟最近的紀錄一字不差：多一行提醒，連到上次那筆', async ({ page, registerUser, api, drawPage }) => {
	await registerUser();
	// 最近的紀錄是在打開抽牌頁時抓的，所以要先建好
	const past = await api.createReading({ question });
	await drawPage.goto();

	await expect(drawPage.questionNote).toBeVisible();
	await expect(drawPage.repeatNote).toHaveCount(0);

	// 差一個字就不算（不判斷相不相似）
	await drawPage.questionInput.fill(`${question}？`);
	await expect(drawPage.repeatNote).toHaveCount(0);

	// 前後空白不算差別
	await drawPage.questionInput.fill(`  ${question} `);
	await expect(drawPage.repeatNote).toBeVisible();

	await page.getByRole('link', { name: ui.draw.repeatLink }).click();
	// 連到上次那一筆自己的頁面：每張牌都在
	await expect(page).toHaveURL(`/readings/${past.id}`);
	await drawPage.result.expectStructure(past);
	await expect(drawPage.result.section.getByText(`問題：${question}`)).toBeVisible();
});

test('有提醒照樣可以抽', async ({ registerUser, api, drawPage }) => {
	await registerUser();
	await api.createReading({ question });
	await drawPage.goto();

	await drawPage.questionInput.fill(question);
	await expect(drawPage.repeatNote).toBeVisible();
	const reading = await drawPage.quickDraw({ question });
	expect(reading.question).toBe(question);
	await drawPage.result.expectStructure(reading);
});
