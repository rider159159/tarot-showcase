import { expect, test, ui } from '../support/fixtures';

// 結果頁的兩個按鈕（docs/reading-rules.md「結果頁的按鈕」）：不放一鍵重問的入口。

test('問新的問題：清空問題，下一次不接在剛剛那一串', async ({ registerUser, drawPage }) => {
	await registerUser();
	await drawPage.goto();
	await drawPage.quickDraw({ question: '今年適合換工作嗎' });

	await drawPage.result.newQuestionLink.click();
	await expect(drawPage.questionInput).toBeVisible();
	await expect(drawPage.questionInput).toHaveValue('');
	// 「不加入問題串」
	await expect(drawPage.threadSelect).toHaveValue('');

	const next = await drawPage.quickDraw({ question: '下個月的財運如何' });
	expect(next.threadId).toBeNull();
});

test('換個角度問：問題清空，接在同一個問題串，問題串頁看得到兩筆', async ({ page, registerUser, drawPage, api }) => {
	await registerUser();
	await drawPage.goto();
	const first = await drawPage.quickDraw({ question: '我該不該跟他復合' });

	await drawPage.result.anotherAngleLink.click();
	await expect(drawPage.questionInput).toHaveValue('');
	const second = await drawPage.quickDraw({ question: '我該怎麼放下這段感情' });

	expect(second.threadId).not.toBeNull();
	const thread = await api.getThread(second.threadId!);
	expect(thread.readings.map((reading) => reading.id)).toEqual([first.id, second.id]);

	// 結果頁的「已加入問題串」連到那個串；串名預設是第一筆的問題
	await drawPage.result.threadLink.click();
	await expect(page).toHaveURL(`/threads/${second.threadId}`);
	// 在單一個串的頁面，導覽列的「問題串」也亮著
	await expect(page.getByRole('navigation').getByRole('link', { name: ui.nav.threads, exact: true })).toHaveAttribute('aria-current', 'page');
	await expect(page.getByRole('navigation').getByRole('link', { name: ui.nav.draw, exact: true })).not.toHaveAttribute('aria-current');
	await expect(page.getByRole('heading', { level: 1, name: '我該不該跟他復合' })).toBeVisible();
	await expect(page.getByRole('heading', { name: ui.thread.timeline(2) })).toBeVisible();
	const steps = page.getByRole('main').getByRole('listitem');
	await expect(steps).toHaveCount(2);
	await expect(steps.nth(0)).toContainText('我該不該跟他復合');
	await expect(steps.nth(1)).toContainText('我該怎麼放下這段感情');
});
