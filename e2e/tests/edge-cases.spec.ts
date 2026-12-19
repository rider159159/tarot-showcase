import { DEFAULT_PASSWORD } from '../support/api';
import { WEB_URL } from '../support/env';
import { expect, test, ui, uniqueEmail } from '../support/fixtures';

// 版型檢查（issue #20）順手找到的邊界狀況：名字長度、沒開 AI／沒設定 Google 時畫面不提用不到的東西。

test('顯示名稱最多 50 字：註冊頁打不下第 51 個字，直接打 API 送 51 字也被擋', async ({ page }) => {
	await page.goto('/register');
	const input = page.getByRole('textbox', { name: ui.auth.displayName });
	await input.fill('字'.repeat(60));
	await expect(input).toHaveValue('字'.repeat(50));

	// 繞過畫面：後端一樣擋（support/api 的 signUp 遇到非 2xx 會直接丟錯，這裡自己打）
	const res = await page.request.post('/api/auth/sign-up/email', {
		headers: { origin: WEB_URL },
		data: { name: 'a'.repeat(51), email: uniqueEmail(), password: DEFAULT_PASSWORD }
	});
	expect(res.status()).toBe(400);
	expect((await res.json()).code).toBe('NAME_TOO_LONG');
});

test.describe('沒設定 Google', () => {
	test('登入、註冊頁都沒有「使用 Google 登入」跟上面的「或」', async ({ page }) => {
		for (const path of ['/login', '/register']) {
			// 先等到後端回答「沒有 Google」，再確認按鈕不在：不然還沒問到之前本來就沒有按鈕，測不出東西
			const providers = page.waitForResponse((res) => new URL(res.url()).pathname === '/api/auth-providers');
			await page.goto(path);
			expect(await (await providers).json()).toEqual({ google: false });
			await expect(page.getByRole('button', { name: ui.auth.google })).toHaveCount(0);
			await expect(page.getByText(ui.auth.or, { exact: true })).toHaveCount(0);
		}
	});

	test('後端說有 Google，按鈕才出現（確認上一條不是剛好沒畫出來）', async ({ page }) => {
		await page.route('**/api/auth-providers', (route) => route.fulfill({ json: { google: true } }));
		await page.goto('/login');
		await expect(page.getByRole('button', { name: ui.auth.google })).toBeVisible();
		await page.goto('/register');
		await expect(page.getByRole('button', { name: ui.auth.google })).toBeVisible();
	});

	test('後端有 Google：還在問的時候位置先留著，按鈕出現時登入表單不會上下跳', async ({ page }) => {
		let answer!: () => void;
		const asked = new Promise<void>((resolve) => (answer = resolve));
		await page.route('**/api/auth-providers', async (route) => {
			await asked;
			await route.fulfill({ json: { google: true } });
		});
		await page.goto('/login');
		const title = page.getByRole('heading', { name: ui.auth.loginTitle });
		await expect(title).toBeVisible();
		// 字型載完再量：換字型也會讓置中的卡片動一下，那不是這條要測的
		await page.evaluate(() => document.fonts.ready);
		// 還在問：按鈕看不到（也點不到），可是位置已經佔好了
		await expect(page.getByRole('button', { name: ui.auth.google })).toHaveCount(0);
		const before = await title.boundingBox();

		answer();
		await expect(page.getByRole('button', { name: ui.auth.google })).toBeVisible();
		expect((await title.boundingBox())!.y).toBe(before!.y);
	});
});

test('先列好題目、沒開 AI：抽完最後一題，提示指去問題串，不提看不到的「多題解讀」', async ({ page, registerUser, api, drawPage }) => {
	await registerUser();
	expect((await api.me()).ai).toBe(false);
	await drawPage.goto();
	await drawPage.selectMode('quick');
	const { plan } = ui.draw;
	await page.getByRole('checkbox', { name: plan.toggle }).check();
	await page.getByRole('textbox', { name: plan.question(1), exact: true }).fill('耳機 A 適合我嗎？');
	await page.getByRole('textbox', { name: plan.question(2), exact: true }).fill('耳機 B 適合我嗎？');
	await drawPage.drawButton(plan.start).click();

	await drawPage.submit(plan.draw(1));
	await drawPage.result.nextQuestionLink.click();
	await drawPage.submit(plan.draw(2));

	await expect(page.getByText(plan.allDrawnNoAi(2), { exact: true })).toBeVisible();
	await expect(page.getByText(ui.ai.multi)).toHaveCount(0);
	// 提示說的問題串就在結果下面
	await expect(drawPage.result.threadLink).toBeVisible();
});
