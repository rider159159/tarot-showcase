import { expect, test, ui } from '../support/fixtures';

// 模擬抽牌的儀式（抽牌流程規劃（未公開）「抽牌方式」）：
// 按抽牌 → 靜心（約 3 秒，可以跳過，跳過會記住）→ 自己按洗牌（約 1.5 秒）→ 牌海 → 逐張翻開。
// 快速模式全部不跑；系統設定「減少動態效果」時靜心 0.3 秒帶過、洗牌不播動畫，跟「跳過」的記憶各自生效。

test.describe('靜心', () => {
	test('第一次會看到靜心與問題；按跳過之後，重新整理再抽也不會再出現', async ({ page, registerUser, drawPage }) => {
		await registerUser();
		await drawPage.goto();
		const question = '這個月我該把力氣放在哪裡';
		await drawPage.fillForm('interactive', { question });
		await drawPage.drawButton().click();

		await expect(drawPage.calmText).toBeVisible();
		await expect(page.getByText(`「${question}」`, { exact: true })).toBeVisible();
		await expect(page.getByText(ui.draw.ritual.skipCalmNote)).toBeVisible();
		await drawPage.skipCalmButton.click();
		await expect(drawPage.shuffleButton).toBeVisible();
		await expect(drawPage.calmText).toHaveCount(0);

		await page.reload();
		await drawPage.fillForm('interactive');
		await drawPage.drawButton().click();
		// 靜心要 3 秒才會自己過：1 秒內就看到洗牌，就是直接略過了靜心
		await expect(drawPage.shuffleButton).toBeVisible({ timeout: 1_000 });
		await expect(drawPage.calmText).toHaveCount(0);
		await expect(drawPage.skipCalmButton).toHaveCount(0);
	});

	test('不按跳過：時間到自己進到洗牌，按洗牌後出現牌海；沒按過跳過，下次還是有靜心', async ({ page, registerUser, drawPage }) => {
		await registerUser();
		await drawPage.goto();
		await drawPage.fillForm('interactive');
		await drawPage.drawButton().click();

		await expect(drawPage.calmText).toBeVisible();
		await expect(drawPage.shuffleButton).toBeVisible({ timeout: 5_000 });
		await expect(drawPage.calmText).toHaveCount(0);

		await drawPage.shuffleButton.click();
		// 洗牌動畫播的時候還沒有牌海，播完才出來
		await expect(drawPage.cardFan).toHaveCount(0);
		await expect(drawPage.cardFan).toBeVisible();
		const reading = await drawPage.pickAndReveal({ spread: 'single' });
		await drawPage.result.expectStructure(reading);

		// 靜心自己結束不算跳過：回抽牌頁再抽，靜心還在（抽完已經換到那筆紀錄的頁面）
		await drawPage.goto();
		await drawPage.fillForm('interactive');
		await drawPage.drawButton().click();
		await expect(drawPage.calmText).toBeVisible();
		await expect(drawPage.skipCalmButton).toBeVisible();
	});

	test('跳過之後，表單最下面有「重新開啟抽牌前的靜心」；按了下次抽牌又有靜心，快速模式不顯示', async ({ page, registerUser, drawPage }) => {
		await registerUser();
		await drawPage.goto();
		await drawPage.fillForm('interactive');
		// 沒跳過過就沒有這行
		await expect(drawPage.reopenCalmButton).toHaveCount(0);

		await drawPage.drawButton().click();
		await drawPage.skipCalmButton.click();
		await drawPage.shuffleButton.click();
		const reading = await drawPage.pickAndReveal({ spread: 'single' });
		await drawPage.result.expectStructure(reading);

		// 剛剛那一輪才跳過：回到表單就要看得到
		await drawPage.result.newQuestionLink.click();
		await expect(drawPage.reopenCalmButton).toBeVisible();
		// 快速模式本來就沒有靜心，不顯示
		await drawPage.selectMode('quick');
		await expect(drawPage.reopenCalmButton).toHaveCount(0);
		await drawPage.selectMode('interactive');

		await drawPage.reopenCalmButton.click();
		await expect(page.getByRole('status').filter({ hasText: ui.draw.ritual.calmReopened })).toBeVisible();
		await expect(drawPage.reopenCalmButton).toHaveCount(0);

		// 記憶真的清掉了：重新整理再抽，靜心回來
		await page.reload();
		await drawPage.fillForm('interactive');
		await expect(drawPage.reopenCalmButton).toHaveCount(0);
		await drawPage.drawButton().click();
		await expect(drawPage.calmText).toBeVisible();
		await expect(drawPage.skipCalmButton).toBeVisible();
	});

	test('只用鍵盤：Tab 到「跳過」、Enter，焦點自己移到「洗牌」，再 Enter 就到牌海', async ({ page, registerUser, drawPage }) => {
		await registerUser();
		await drawPage.goto();
		await drawPage.fillForm('interactive');
		await drawPage.drawButton().press('Enter');

		await expect(drawPage.calmText).toBeVisible();
		await page.keyboard.press('Tab');
		await expect(drawPage.skipCalmButton).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(drawPage.shuffleButton).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(drawPage.cardFan).toBeVisible();
	});
});

test.describe('減少動態效果', () => {
	test('靜心很快帶過、洗牌按了直接出牌海，整條流程走得完；帶過的靜心不算跳過', async ({ page, registerUser, drawPage }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await registerUser();
		await drawPage.goto();
		await drawPage.fillForm('interactive', { spread: 'three-card-time' });
		await drawPage.drawButton().click();

		// 平常靜心 3 秒、洗牌動畫 1.5 秒；這裡都要比那短
		await expect(drawPage.shuffleButton).toBeVisible({ timeout: 2_000 });
		await drawPage.shuffleButton.click();
		await expect(drawPage.cardFan).toBeVisible({ timeout: 1_000 });
		const reading = await drawPage.pickAndReveal({ spread: 'three-card-time', revealAll: false });
		await drawPage.result.expectStructure(reading);

		// 跟「跳過」的記憶是兩回事：關掉減少動態效果再抽，靜心照樣出現
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await drawPage.result.newQuestionLink.click();
		await drawPage.drawButton().click();
		await expect(drawPage.calmText).toBeVisible();
		await expect(drawPage.skipCalmButton).toBeVisible();
	});
});

test.describe('不跑儀式', () => {
	test('快速模式：按下去直接出結果，不會出現靜心或洗牌', async ({ registerUser, drawPage }) => {
		await registerUser();
		await drawPage.goto();
		// quickDraw 不會去按跳過或洗牌：有儀式擋在中間的話，結果出不來
		const reading = await drawPage.quickDraw({ question: '這週的工作重點是什麼' });
		await drawPage.result.expectStructure(reading);
		await expect(drawPage.calmText).toHaveCount(0);
		await expect(drawPage.shuffleButton).toHaveCount(0);
	});
});

test.describe('先列好題目', () => {
	test('用模擬抽牌：每一題都走儀式；第一題按過跳過，之後的題目只剩洗牌', async ({ page, registerUser, drawPage }) => {
		await registerUser();
		await drawPage.goto();
		await drawPage.selectMode('interactive');

		const questions = ['耳機 A 適合我嗎？', '耳機 B 適合我嗎？'];
		const { plan } = ui.draw;
		await page.getByRole('checkbox', { name: plan.toggle }).check();
		for (const [i, question] of questions.entries()) {
			await page.getByRole('textbox', { name: plan.question(i + 1), exact: true }).fill(question);
		}
		await drawPage.drawButton(plan.start).click();

		for (const [i, question] of questions.entries()) {
			await expect(page.getByText(plan.progress(i + 1, questions.length))).toBeVisible();
			await drawPage.drawButton(plan.draw(i + 1)).click();
			if (i === 0) {
				await expect(drawPage.calmText).toBeVisible();
				await expect(page.getByText(`「${question}」`, { exact: true })).toBeVisible();
				await drawPage.skipCalmButton.click();
			} else {
				await expect(drawPage.shuffleButton).toBeVisible({ timeout: 1_000 });
				await expect(drawPage.calmText).toHaveCount(0);
			}
			await drawPage.shuffleButton.click();
			const reading = await drawPage.pickAndReveal({ spread: 'single' });
			expect(reading.question).toBe(question);
			if (i < questions.length - 1) await drawPage.result.nextQuestionLink.click();
		}
	});
});
