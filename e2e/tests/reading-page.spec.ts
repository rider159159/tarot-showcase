import { getCard } from '@tarot/content';
import { DEFAULT_PASSWORD, signUp } from '../support/api';
import { expect, historyItems, test, ui, uniqueEmail } from '../support/fixtures';

// 每筆紀錄有自己的一頁（/readings/<id>）：抽完就換到那裡，重新整理、上一頁、書籤都還是那一筆。
// 歷史紀錄展開的內容跟這一頁是同一個元件，從歷史紀錄也能「換個角度問」。

test('抽完換到那筆紀錄的網址：重新整理結果還在，上一頁回到空白的抽牌表單', async ({ page, registerUser, drawPage }) => {
	await registerUser();
	await drawPage.goto();
	const question = '重新整理之後還看得到嗎';
	const reading = await drawPage.quickDraw({ spread: 'three-card-time', question });
	await expect(page).toHaveURL(`/readings/${reading.id}`);
	await drawPage.result.expectStructure(reading);
	// 剛抽完不放後記：「後來怎麼樣」要過一陣子才有
	await expect(page.getByRole('button', { name: ui.afterword.write, exact: true })).toHaveCount(0);

	await page.reload();
	await drawPage.result.expectStructure(reading);
	await expect(drawPage.result.section.getByText(`問題：${question}`)).toBeVisible();
	// 之後再打開這一頁就可以寫後記
	await expect(page.getByRole('button', { name: ui.afterword.write, exact: true })).toBeVisible();

	await page.goBack();
	await expect(page).toHaveURL('/');
	await expect(drawPage.drawButton()).toBeVisible();
	await expect(drawPage.questionInput).toHaveValue('');
});

test('模擬抽牌翻完牌也是換到那筆紀錄的網址', async ({ page, registerUser, drawPage }) => {
	await registerUser();
	await drawPage.goto();
	const reading = await drawPage.interactiveDraw({ spread: 'single' });
	await expect(page).toHaveURL(`/readings/${reading.id}`);
	await page.reload();
	await drawPage.result.expectStructure(reading);
});

test('問新的問題、換個角度問：回到表單時牌陣還是剛剛那一個', async ({ registerUser, drawPage }) => {
	await registerUser();
	await drawPage.goto();
	await drawPage.quickDraw({ spread: 'three-card-linear', question: '牌陣要記得' });

	await drawPage.result.newQuestionLink.click();
	await expect(drawPage.spreadRadio('three-card-linear')).toBeChecked();
	await expect(drawPage.threadSelect).toHaveValue('');

	await drawPage.submit();
	await drawPage.result.anotherAngleLink.click();
	await expect(drawPage.spreadRadio('three-card-linear')).toBeChecked();
	await expect(drawPage.threadSelect).not.toHaveValue('');
});

test('網址上的紀錄不存在、不是自己的、id 亂打：都是「找不到」，可以回去抽牌', async ({ page, browser, registerUser, api }) => {
	await registerUser();
	const mine = await api.createReading({ question: '只有我看得到' });

	for (const id of ['00000000-0000-7000-8000-000000000000', 'not-a-uuid']) {
		await page.goto(`/readings/${id}`);
		await expect(page.getByText(ui.result.notFound, { exact: true })).toBeVisible();
	}
	await page.getByRole('main').getByRole('link', { name: '前往抽牌', exact: true }).click();
	await expect(page).toHaveURL('/');

	// 另一個人拿到這個網址也看不到
	const other = await browser.newContext();
	try {
		const otherPage = await other.newPage();
		await signUp(otherPage.request, { name: '別人', email: uniqueEmail('other'), password: DEFAULT_PASSWORD });
		await otherPage.goto(`/readings/${mine.id}`);
		await expect(otherPage.getByText(ui.result.notFound, { exact: true })).toBeVisible();
		await expect(otherPage.getByText('只有我看得到')).toHaveCount(0);
	} finally {
		await other.close();
	}
});

test('沒登入打開紀錄的網址：先登入，登入完回到那一筆', async ({ page, registerUser, api, context }) => {
	const user = await registerUser();
	const reading = await api.createReading({ question: '登入完要回來' });
	await context.clearCookies();

	await page.goto(`/readings/${reading.id}`);
	await expect(page).toHaveURL(`/login?returnTo=${encodeURIComponent(`/readings/${reading.id}`)}`);
	await page.getByLabel(ui.auth.email).fill(user.email);
	await page.getByLabel(ui.auth.password, { exact: true }).fill(user.password);
	await page.getByRole('button', { name: ui.auth.loginButton, exact: true }).click();
	await expect(page).toHaveURL(`/readings/${reading.id}`);
	await expect(page.getByText(`問題：${reading.question}`)).toBeVisible();
});

test('歷史紀錄展開：補助牌有卡面跟牌義（跟結果頁一樣），可以開啟完整頁面、換個角度問', async ({ page, registerUser, api, drawPage }) => {
	await registerUser();
	const first = await api.createReading({ spreadType: 'three-card-time', question: '三個月前問的那件事' });

	await page.goto('/history');
	const item = historyItems(page).first();
	await item.getByRole('button', { expanded: false }).click();
	// 每個位置一張牌（三張牌陣＝3 張主牌＋感受牌），每張底下一塊補助牌：卡面圖、牌名、牌義
	const cards = item.getByRole('article');
	await expect(cards).toHaveCount(first.cards.length);
	const supports = item.getByRole('complementary', { name: ui.result.support });
	await expect(supports).toHaveCount(first.cards.length);
	const support = first.cards[0]!.support!;
	const info = getCard(support.cardId);
	await expect(supports.first().getByRole('img')).toBeVisible();
	await expect(supports.first()).toContainText(info.nameCht);
	await expect(supports.first()).toContainText(support.isReversed ? info.meaningReversed : info.meaningUpright);

	// 開啟完整頁面：那一筆自己的網址
	await item.getByRole('link', { name: ui.history.openPage, exact: true }).click();
	await expect(page).toHaveURL(`/readings/${first.id}`);
	await drawPage.result.expectStructure(first);

	// 回歷史紀錄，從那一筆換個角度問：問題空白，抽完跟上一筆在同一個問題串
	await page.goBack();
	await historyItems(page).first().getByRole('button', { expanded: false }).click();
	await historyItems(page).first().getByRole('link', { name: ui.result.anotherAngle, exact: true }).click();
	await expect(drawPage.questionInput).toHaveValue('');
	await expect(drawPage.spreadRadio('three-card-time')).toBeChecked();
	await drawPage.selectMode('quick');
	await drawPage.questionInput.fill('現在有了新發展');
	const second = await drawPage.submit();
	expect(second.threadId).not.toBeNull();
	const thread = await api.getThread(second.threadId!);
	expect(thread.readings.map((reading) => reading.id)).toEqual([first.id, second.id]);
});
