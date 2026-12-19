import { expect, test, ui } from '../support/fixtures';

// 先列好題目（多擇一，例如比較三款耳機）：牌陣與題目先定好，一題一個畫面自己按抽牌，全部進同一個問題串。

test('先列好三題，一題一題抽完，最後都在同一個問題串', async ({ page, registerUser, drawPage }) => {
	await registerUser();
	await drawPage.goto();
	await drawPage.selectMode('quick');

	const topic = '哪一款耳機最適合我';
	const questions = ['耳機 A 適合我嗎？', '耳機 B 適合我嗎？', '耳機 C 適合我嗎？'];
	const { plan } = ui.draw;

	await page.getByRole('checkbox', { name: plan.toggle }).check();
	// 六芒星只針對一個問題，一次問好幾題時不提供
	await expect(drawPage.spreadRadio('hexagram')).toHaveCount(0);
	await drawPage.selectSpread('three-card-time');
	await page.getByRole('textbox', { name: plan.topic }).fill(topic);
	await page.getByRole('button', { name: plan.add, exact: true }).click();
	for (const [i, question] of questions.entries()) {
		await page.getByRole('textbox', { name: plan.question(i + 1), exact: true }).fill(question);
	}
	await drawPage.drawButton(plan.start).click();

	const readings = [];
	for (const [i, question] of questions.entries()) {
		// 每一題一個畫面：上面標第幾題，問題已經帶好
		await expect(page.getByText(plan.progress(i + 1, questions.length))).toBeVisible();
		await expect(drawPage.questionInput).toHaveValue(question);
		const reading = await drawPage.submit(plan.draw(i + 1));
		await drawPage.result.expectStructure(reading);
		readings.push(reading);

		if (i < questions.length - 1) {
			await expect(page.getByText(plan.drawn(i + 1, questions.length))).toBeVisible();
			await drawPage.result.nextQuestionLink.click();
		} else {
			await expect(page.getByText(plan.allDrawn(questions.length))).toBeVisible();
		}
	}

	// 三筆都在同一個串
	const threadId = readings[0]!.threadId;
	expect(threadId).not.toBeNull();
	expect(readings.map((reading) => reading.threadId)).toEqual([threadId, threadId, threadId]);

	// 問題串頁：串名是這組題目的名字，時間軸照順序列出三題
	await drawPage.result.threadLink.click();
	await expect(page).toHaveURL(`/threads/${threadId}`);
	await expect(page.getByRole('heading', { level: 1, name: topic })).toBeVisible();
	await expect(page.getByRole('heading', { name: ui.thread.timeline(questions.length) })).toBeVisible();
	const steps = page.getByRole('main').getByRole('listitem');
	await expect(steps).toHaveCount(questions.length);
	for (const [i, question] of questions.entries()) await expect(steps.nth(i)).toContainText(question);

	// 問題串列表也看得到
	await page.getByRole('navigation').getByRole('link', { name: ui.nav.threads }).click();
	await expect(page.getByRole('link', { name: new RegExp(topic) })).toBeVisible();
});
