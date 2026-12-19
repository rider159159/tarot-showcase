import { DEFAULT_PASSWORD } from '../support/api';
import { expect, test, ui, uniqueEmail } from '../support/fixtures';

test.describe('註冊與登入', () => {
	test('註冊 → 進到抽牌頁 → 登出 → 用同一組帳密登入', async ({ page }) => {
		const user = { name: '註冊測試', email: uniqueEmail(), password: DEFAULT_PASSWORD };

		await page.goto('/register');
		await page.getByRole('textbox', { name: ui.auth.displayName }).fill(user.name);
		await page.getByRole('textbox', { name: ui.auth.email }).fill(user.email);
		// exact：「密碼」也是「確認密碼」的一部分
		await page.getByLabel(ui.auth.password, { exact: true }).fill(user.password);
		await page.getByLabel(ui.auth.confirmPassword, { exact: true }).fill(user.password);
		// exact：底下還有「使用 Google 登入」
		await page.getByRole('button', { name: ui.auth.registerButton, exact: true }).click();

		await expect(page).toHaveURL('/');
		await expect(page.getByRole('heading', { level: 1, name: ui.draw.title })).toBeVisible();
		const nav = page.getByRole('navigation');
		await expect(nav.getByText(user.name, { exact: true })).toBeVisible();

		await nav.getByRole('button', { name: ui.nav.logout }).click();
		await expect(page).toHaveURL('/login');
		// 真的登出了：抽牌頁訪客也能看，但頁首變成訪客的（沒有名字，只有「登入」）；從那裡回登入頁
		await page.goto('/');
		await expect(nav.getByText(user.name, { exact: true })).toHaveCount(0);
		await nav.getByRole('link', { name: ui.nav.login, exact: true }).click();
		await expect(page).toHaveURL('/login');

		await page.getByRole('textbox', { name: ui.auth.email }).fill(user.email);
		await page.getByLabel(ui.auth.password, { exact: true }).fill(user.password);
		await page.getByRole('button', { name: ui.auth.loginButton, exact: true }).click();
		await expect(page).toHaveURL('/');
		await expect(nav.getByText(user.name, { exact: true })).toBeVisible();
	});

	test('密碼錯誤：顯示錯誤訊息、留在登入頁', async ({ page, registerUser }) => {
		const user = await registerUser();
		// registerUser 會直接登入；清掉 cookie 回到沒登入的狀態（不然登入頁會把人送回首頁）
		await page.context().clearCookies();

		await page.goto('/login');
		await page.getByRole('textbox', { name: ui.auth.email }).fill(user.email);
		await page.getByLabel(ui.auth.password, { exact: true }).fill(`${user.password}-wrong`);
		await page.getByRole('button', { name: ui.auth.loginButton, exact: true }).click();

		await expect(page.getByText(ui.auth.wrongPassword)).toBeVisible();
		await expect(page).toHaveURL('/login');
	});

	// 抽牌頁（/）不用登入（訪客模式，測試在 guest.spec.ts）；要登入的頁面才會被導去登入頁
	test('登入頁有「先不登入，直接抽牌」，點了到抽牌頁', async ({ page, drawPage }) => {
		await page.goto('/login');
		await page.getByRole('link', { name: ui.guest.skipLogin, exact: true }).click();
		await expect(page).toHaveURL('/');
		await expect(drawPage.drawButton()).toBeVisible();
	});

	test('沒登入進歷史紀錄會被導去登入頁，登入後回到歷史紀錄', async ({ page, registerUser }) => {
		const user = await registerUser();
		await page.context().clearCookies();

		await page.goto('/history');
		await expect(page).toHaveURL('/login?returnTo=%2Fhistory');

		await page.getByRole('textbox', { name: ui.auth.email }).fill(user.email);
		await page.getByLabel(ui.auth.password, { exact: true }).fill(user.password);
		await page.getByRole('button', { name: ui.auth.loginButton, exact: true }).click();
		await expect(page).toHaveURL('/history');
		await expect(page.getByRole('heading', { level: 1, name: ui.history.title })).toBeVisible();
	});
});
