import type { Page } from '@playwright/test';
import { getSpread, pickablePositions, type SpreadKey } from '@tarot/content';
import { expect, historyItems, test, ui, type TestUser } from '../support/fixtures';

// 訪客模式（抽牌流程規劃（未公開）「訪客」、docs/adr/0001-guest-draws-stay-in-browser.md）：
// 沒登入也能抽牌，牌在瀏覽器裡抽，問題跟牌都不送到後端；結果在 /readings/guest，只留在那個分頁。
// 唯一的例外：在結果頁按「登入看 AI 解讀」，登入回來那一次由瀏覽器傳上去存成紀錄。

const GUEST_URL = '/readings/guest';

/**
 * 記下這個頁面打過哪些後端 API。「現在是誰在看」、功能開關、登入方式、登入頁問 session 這幾支不算：那是問狀態，不帶問題跟牌。
 * 訪客抽牌的整個過程這個清單都要是空的。
 */
function watchApiCalls(page: Page) {
	const calls: string[] = [];
	const harmless = new Set(['/api/visitor', '/api/features', '/api/auth-providers', '/api/auth/get-session']);
	page.on('request', (request) => {
		const { pathname } = new URL(request.url());
		if (pathname.startsWith('/api/') && !harmless.has(pathname)) calls.push(`${request.method()} ${pathname}`);
	});
	return calls;
}

/** 假裝後端有開 AI（e2e 的後端沒設 key）：訪客的結果頁才會出現「登入看 AI 解讀」。不會真的打到 AI */
async function pretendAiEnabled(page: Page) {
	await page.route('**/api/features', (route) => route.fulfill({ json: { ai: true, aiDailyLimit: 10 } }));
}

async function signInOnLoginPage(page: Page, user: TestUser) {
	await page.getByRole('textbox', { name: ui.auth.email }).fill(user.email);
	await page.getByLabel(ui.auth.password, { exact: true }).fill(user.password);
	await page.getByRole('button', { name: ui.auth.loginButton, exact: true }).click();
}

/** 結果上每張牌的牌名與正逆位（h3，例如「愚者（正位）」），照畫面順序 */
async function shownCards(page: Page) {
	const names = page.getByRole('main').getByRole('article').getByRole('heading', { level: 3 });
	return (await names.allInnerTexts()).map((text) => text.replace(/\s+/g, ''));
}

test('沒登入打開首頁：不會被送去登入頁，頁首只有抽牌、牌義、登入；表單寫明不上傳，沒有「先列好題目」跟「問題串」', async ({ page, drawPage }) => {
	await drawPage.goto();
	await expect(page).toHaveURL('/');

	const nav = page.getByRole('navigation');
	await expect(nav.getByRole('link')).toHaveText([ui.nav.draw, ui.nav.cards, ui.nav.login]);
	await expect(nav.getByRole('link', { name: ui.nav.draw, exact: true })).toHaveAttribute('aria-current', 'page');
	await expect(nav.getByRole('link', { name: ui.nav.login, exact: true })).toHaveAttribute('href', '/login');

	await expect(page.getByText(ui.guest.formNote)).toBeVisible();
	await expect(page.getByRole('checkbox', { name: ui.draw.plan.toggle })).toHaveCount(0);
	await expect(drawPage.threadSelect).toHaveCount(0);
	// 逆位開關、牌陣、抽牌方式訪客都能用
	await expect(drawPage.reversalsToggle).toBeChecked();
	await expect(drawPage.spreadRadio('hexagram')).toBeVisible();
	await expect(drawPage.modeTab('interactive')).toHaveAttribute('aria-selected', 'true');
});

test('訪客逛不用登入的頁面：console 沒有錯誤，也沒有失敗的請求（問登入狀態不是用 401 回答）', async ({ page, drawPage }) => {
	const problems: string[] = [];
	page.on('console', (message) => {
		if (message.type() === 'error') problems.push(message.text());
	});
	page.on('pageerror', (error) => problems.push(String(error)));
	page.on('response', (response) => {
		if (response.status() >= 400) problems.push(`${response.status()} ${new URL(response.url()).pathname}`);
	});

	await drawPage.goto();
	await drawPage.fillForm('quick', { spread: 'single' });
	await drawPage.drawButton().click();
	await expect(drawPage.result.heading('single')).toBeVisible();
	await page.getByRole('navigation').getByRole('link', { name: ui.nav.cards, exact: true }).click();
	await expect(page.getByRole('heading', { level: 1, name: ui.cards.title, exact: true })).toBeVisible();

	expect(problems).toEqual([]);
});

test('登入的人打開首頁：沒有訪客的說明，「先列好題目」跟「問題串」都在', async ({ page, registerUser, drawPage }) => {
	await registerUser();
	await drawPage.goto();
	await expect(page.getByText(ui.guest.formNote)).toHaveCount(0);
	await expect(page.getByRole('checkbox', { name: ui.draw.plan.toggle })).toBeVisible();
	await expect(drawPage.threadSelect).toBeVisible();
});

for (const spread of ['single', 'three-card-time', 'hexagram'] as SpreadKey[]) {
	test(`訪客用快速模式抽${getSpread(spread).name}：結果出來，問題跟牌都沒有送到後端`, async ({ page, drawPage }) => {
		const calls = watchApiCalls(page);
		await drawPage.goto();
		const question = '這一題不會離開我的瀏覽器';
		await drawPage.fillForm('quick', { spread, question });
		await drawPage.drawButton().click();

		await expect(page).toHaveURL(GUEST_URL);
		await expect(drawPage.result.heading(spread)).toBeVisible();
		await expect(page.getByText(ui.guest.resultNote)).toBeVisible();
		await expect(drawPage.result.section.getByText(`問題：${question}`)).toBeVisible();
		const positions = getSpread(spread).positions;
		await expect(drawPage.result.cards).toHaveCount(positions.length);
		// 每個位置一張主牌、一張補助牌，全部不重複（跟後端抽的規則一樣）
		const names = await page.getByRole('main').getByRole('article').getByRole('heading').allInnerTexts();
		expect(names).toHaveLength(positions.length * 2);
		expect(new Set(names.map((name) => name.replace(/（.*$/s, '').trim())).size).toBe(positions.length * 2);

		expect(calls, '訪客抽牌不該打到後端').toEqual([]);
	});
}

test('訪客的結果：重新整理還在；沒開 AI 就不提 AI；問新的問題回到空白表單，牌陣還是剛剛那個', async ({ page, drawPage }) => {
	await drawPage.goto();
	await drawPage.fillForm('quick', { spread: 'three-card-linear', question: '重新整理還在嗎' });
	await drawPage.drawButton().click();
	await expect(drawPage.result.heading('three-card-linear')).toBeVisible();
	const before = await shownCards(page);

	await page.reload();
	await expect(drawPage.result.heading('three-card-linear')).toBeVisible();
	expect(await shownCards(page)).toEqual(before);

	// e2e 的後端沒開 AI：沒有「登入看 AI 解讀」，也沒有 AI 的按鈕
	await expect(page.getByText(ui.guest.resultNote)).toBeVisible();
	await expect(page.getByRole('link', { name: ui.guest.claim })).toHaveCount(0);
	await expect(page.getByRole('button', { name: ui.ai.interpret })).toHaveCount(0);

	await drawPage.result.newQuestionLink.click();
	await expect(page).toHaveURL(/^[^?]+\/\?spread=three-card-linear$/);
	await expect(drawPage.questionInput).toHaveValue('');
	await expect(drawPage.spreadRadio('three-card-linear')).toBeChecked();
});

test('訪客用模擬抽牌：靜心、洗牌、選牌、翻牌都走得完，一樣沒有送到後端', async ({ page, drawPage }) => {
	const calls = watchApiCalls(page);
	await drawPage.goto();
	await drawPage.fillForm('interactive', { spread: 'three-card-time', question: '模擬抽牌也不上傳' });
	await drawPage.drawButton().click();
	await drawPage.passRitual();

	const pickable = pickablePositions('three-card-time');
	for (const [i, position] of pickable.entries()) {
		await expect(drawPage.nextPosition(position.label, i + 1, pickable.length)).toBeVisible();
		await drawPage.fanCard(10 + i * 7).press('Enter');
	}
	await page.getByRole('button', { name: ui.draw.revealAll, exact: true }).click();

	await expect(page).toHaveURL(GUEST_URL);
	await expect(drawPage.result.heading('three-card-time')).toBeVisible();
	await expect(drawPage.result.cards).toHaveCount(getSpread('three-card-time').positions.length);
	expect(calls, '訪客抽牌不該打到後端').toEqual([]);
});

test('沒抽過直接打開訪客的結果頁：說這裡沒有結果，可以去抽牌', async ({ page, drawPage }) => {
	await page.goto(GUEST_URL);
	await expect(page.getByText(ui.guest.missing, { exact: true })).toBeVisible();
	await page.getByRole('main').getByRole('link', { name: '前往抽牌', exact: true }).click();
	await expect(page).toHaveURL('/');
	await expect(drawPage.drawButton()).toBeVisible();
});

test('登入看 AI 解讀：登入回來那一次自動存成紀錄、停在那筆上，牌跟剛剛抽到的一樣', async ({ page, registerUser, api, drawPage }) => {
	const user = await registerUser();
	await page.context().clearCookies();
	await pretendAiEnabled(page);

	await drawPage.goto();
	const question = '登入之後這一次要帶進帳號';
	await drawPage.fillForm('quick', { spread: 'three-card-time', question });
	await drawPage.drawButton().click();
	await expect(drawPage.result.heading('three-card-time')).toBeVisible();
	const drawn = await shownCards(page);

	const calls = watchApiCalls(page);
	await page.getByRole('link', { name: ui.guest.claim, exact: true }).click();
	await expect(page).toHaveURL(`/login?returnTo=${encodeURIComponent(`${GUEST_URL}?claim=1`)}`);
	// 到這裡為止什麼都沒上傳
	expect(calls).toEqual([]);

	await signInOnLoginPage(page, user);
	await expect(page).toHaveURL(/\/readings\/[0-9a-f-]{36}$/);
	await expect(drawPage.result.heading('three-card-time')).toBeVisible();
	expect(await shownCards(page)).toEqual(drawn);
	await expect(drawPage.result.section.getByText(`問題：${question}`)).toBeVisible();

	// 只存了這一筆，就是網址上的那一筆；只送了一次
	const { items, totalCount } = await api.listReadings();
	expect(totalCount).toBe(1);
	expect(page.url()).toContain(`/readings/${items[0]!.id}`);
	expect(items[0]!.question).toBe(question);
	expect(calls.filter((call) => call === 'POST /api/readings/guest')).toHaveLength(1);

	// 歷史紀錄看得到；訪客的那一份已經清掉
	await page.goto('/history');
	await expect(historyItems(page)).toHaveCount(1);
	await expect(historyItems(page).first()).toContainText(question);
	await page.goto(GUEST_URL);
	await expect(page.getByText(ui.guest.missing, { exact: true })).toBeVisible();
});

test('沒按「登入看 AI 解讀」、從頁首登入：回到結果不會自動存，自己按「存成紀錄」才存', async ({ page, registerUser, api, drawPage }) => {
	const user = await registerUser();
	await page.context().clearCookies();

	await drawPage.goto();
	await drawPage.fillForm('quick', { spread: 'single', question: '我沒說要存' });
	await drawPage.drawButton().click();
	await expect(drawPage.result.heading('single')).toBeVisible();
	const drawn = await shownCards(page);

	await page.getByRole('navigation').getByRole('link', { name: ui.nav.login, exact: true }).click();
	await expect(page).toHaveURL(`/login?returnTo=${encodeURIComponent(GUEST_URL)}`);
	await signInOnLoginPage(page, user);

	// 回到同一個結果，頁首是登入後的樣子；還沒有任何紀錄
	await expect(page).toHaveURL(GUEST_URL);
	await expect(page.getByRole('navigation').getByText(user.name, { exact: true })).toBeVisible();
	await expect(drawPage.result.heading('single')).toBeVisible();
	expect(await shownCards(page)).toEqual(drawn);
	const save = page.getByRole('button', { name: ui.guest.save, exact: true });
	await expect(save).toBeVisible();
	expect((await api.listReadings()).totalCount).toBe(0);

	await save.click();
	await expect(page).toHaveURL(/\/readings\/[0-9a-f-]{36}$/);
	await expect(drawPage.result.heading('single')).toBeVisible();
	expect(await shownCards(page)).toEqual(drawn);
	expect((await api.listReadings()).totalCount).toBe(1);
});
