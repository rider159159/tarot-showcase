import { expect, test, ui } from '../support/fixtures';

// 整套接起來了沒：前端 → Next 的 rewrites → 後端 → 資料庫，cookie 也回得到瀏覽器。
test('API 註冊的登入狀態，打開頁面就是登入的；卡面圖讀得到', async ({ page, registerUser }) => {
	const user = await registerUser({ name: '煙霧測試' });
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1, name: ui.draw.title })).toBeVisible();
	await expect(page.getByRole('navigation').getByText(user.name, { exact: true })).toBeVisible();

	// standalone 的 server 要自己搬 public/，漏了的話卡面圖會全部 404，流程測試看不出來
	const image = await page.request.get('/cards/major_00_fool.webp');
	expect(image.status()).toBe(200);
	expect(image.headers()['content-type']).toContain('image/webp');
});
