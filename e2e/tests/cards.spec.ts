import type { Page } from '@playwright/test';
import { allCards, cardGroups, getCard, type CardId } from '@tarot/content';
import { DEFAULT_PASSWORD } from '../support/api';
import { expect, historyItems, test, ui } from '../support/fixtures';

// 牌義頁（抽牌流程規劃（未公開） 第二段）：78 張列表＋單張的正位、逆位牌義，訪客也能看；結果裡的牌名連過去（開新分頁）。

/** 單張牌義頁上該有的東西：牌名（h1）、英文名、關鍵字、正位與逆位兩段牌義 */
async function expectCardPage(page: Page, cardId: CardId) {
	const card = getCard(cardId);
	await expect(page).toHaveURL(`/cards/${cardId}`);
	await expect(page.getByRole('heading', { level: 1, name: card.nameCht, exact: true })).toBeVisible();
	await expect(page.getByText(card.name, { exact: true })).toBeVisible();
	const keywords = page.getByRole('list', { name: ui.cards.keywords }).getByRole('listitem');
	await expect(keywords).toHaveText([...card.keywords]);
	await expect(page.getByRole('region', { name: ui.cards.upright, exact: true })).toContainText(card.meaningUpright);
	await expect(page.getByRole('region', { name: ui.cards.reversed, exact: true })).toContainText(card.meaningReversed);
}

test.describe('訪客（沒登入）', () => {
	test('打開 /cards 不會被導去登入頁：五組共 78 張，順序跟 @tarot/content 一樣；點一張進單張頁看得到正位、逆位牌義', async ({ page }) => {
		await page.goto('/cards');
		await expect(page).toHaveURL('/cards');
		await expect(page.getByRole('heading', { level: 1, name: ui.cards.title, exact: true })).toBeVisible();
		await expect(page).toHaveTitle(`${ui.cards.title} — 塔羅占卜`);

		const main = page.getByRole('main');
		for (const group of cardGroups) {
			await expect(main.getByRole('region', { name: group.name, exact: true }).getByRole('link')).toHaveCount(group.cards.length);
		}
		const hrefs = await main.getByRole('region').getByRole('link').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
		expect(hrefs).toEqual(allCards.map((card) => `/cards/${card.id}`));

		// 訪客的頁首：只有「抽牌」「牌義」跟「登入」，沒有要登入才能看的連結
		const nav = page.getByRole('navigation');
		await expect(nav.getByRole('link', { name: ui.nav.draw, exact: true })).toBeVisible();
		await expect(nav.getByRole('link', { name: ui.nav.cards, exact: true })).toHaveAttribute('aria-current', 'page');
		await expect(nav.getByRole('link', { name: ui.nav.login, exact: true })).toHaveAttribute('href', '/login?returnTo=%2Fcards');
		await expect(nav.getByRole('link', { name: ui.nav.history, exact: true })).toHaveCount(0);

		// 點聖杯那組的王后
		const queen = getCard('minor_cups_13_queen');
		await main.getByRole('region', { name: '聖杯', exact: true }).getByRole('link', { name: new RegExp(`^${queen.nameCht}`) }).click();
		await expectCardPage(page, queen.id);

		// 回列表：回到聖杯那一組
		await page.getByRole('link', { name: ui.cards.back, exact: true }).click();
		await expect(page).toHaveURL('/cards#cups');
		await expect(main.getByRole('region', { name: '聖杯', exact: true })).toBeInViewport();
	});

	test('直接開單張的網址也行（標題、描述對）；上一張／下一張；不存在的 id 是 404', async ({ page }) => {
		const fool = getCard('major_00_fool');
		const response = await page.goto(`/cards/${fool.id}`);
		expect(response?.status()).toBe(200);
		await expectCardPage(page, fool.id);
		await expect(page).toHaveTitle(`${fool.nameCht}（${fool.name}）牌義 — 塔羅占卜`);
		await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', new RegExp(fool.keywords.join('、')));

		// 第一張沒有上一張；下一張是魔術師
		await expect(page.getByRole('link', { name: /^← 上一張/ })).toHaveCount(0);
		await page.getByRole('link', { name: ui.cards.next(allCards[1]!.nameCht), exact: true }).click();
		await expectCardPage(page, allCards[1]!.id);
		await page.getByRole('link', { name: ui.cards.previous(fool.nameCht), exact: true }).click();
		await expectCardPage(page, fool.id);

		// 最後一張沒有下一張
		await page.goto(`/cards/${allCards.at(-1)!.id}`);
		await expect(page.getByRole('link', { name: ui.cards.previous(allCards.at(-2)!.nameCht), exact: true })).toBeVisible();
		await expect(page.getByRole('link', { name: /^下一張/ })).toHaveCount(0);

		for (const path of ['/cards/not_a_card', '/cards/major_22_nobody', '/cards/major_00_fool/extra']) {
			const missing = await page.goto(path);
			expect(missing?.status(), path).toBe(404);
		}
		// 卡面圖跟牌義頁同在 /cards 底下：圖照樣是靜態檔
		const image = await page.request.get(`/cards/${fool.id}.webp`);
		expect(image.status()).toBe(200);
		expect(image.headers()['content-type']).toContain('image/webp');
	});

	test('牌義頁按「登入」，登入完回到同一張牌，頁首變成平常的導覽列', async ({ page, registerUser }) => {
		const user = await registerUser({ name: '牌義訪客' });
		await page.context().clearCookies();

		const card = getCard('minor_swords_08');
		await page.goto(`/cards/${card.id}`);
		await page.getByRole('navigation').getByRole('link', { name: ui.nav.login, exact: true }).click();
		await expect(page).toHaveURL(`/login?returnTo=${encodeURIComponent(`/cards/${card.id}`)}`);
		await page.getByRole('textbox', { name: ui.auth.email }).fill(user.email);
		await page.getByLabel(ui.auth.password, { exact: true }).fill(DEFAULT_PASSWORD);
		await page.getByRole('button', { name: ui.auth.loginButton, exact: true }).click();

		await expectCardPage(page, card.id);
		const nav = page.getByRole('navigation');
		await expect(nav.getByText(user.name, { exact: true })).toBeVisible();
		await expect(nav.getByRole('link', { name: ui.nav.history, exact: true })).toBeVisible();
		await expect(nav.getByRole('link', { name: ui.nav.login, exact: true })).toHaveCount(0);
	});
});

test.describe('登入後', () => {
	test('導覽列有「牌義」，點了到列表；牌義頁上也是平常的導覽列', async ({ page, registerUser }) => {
		const user = await registerUser();
		await page.goto('/');
		const nav = page.getByRole('navigation');
		await nav.getByRole('link', { name: ui.nav.cards, exact: true }).click();
		await expect(page).toHaveURL('/cards');
		await expect(page.getByRole('heading', { level: 1, name: ui.cards.title, exact: true })).toBeVisible();
		await expect(nav.getByText(user.name, { exact: true })).toBeVisible();
		await expect(nav.getByRole('button', { name: ui.nav.logout })).toBeVisible();
		// 從牌義頁回抽牌頁
		await nav.getByRole('link', { name: ui.nav.draw, exact: true }).click();
		await expect(page.getByRole('heading', { level: 1, name: ui.draw.title })).toBeVisible();
	});

	test('抽完的結果：主牌、補助牌的牌名都連到那張的牌義頁，開新分頁，原本的結果還在', async ({ page, registerUser, drawPage }) => {
		await registerUser();
		await drawPage.goto();
		const reading = await drawPage.quickDraw({ spread: 'three-card-time' });
		await expect(drawPage.result.section.getByText(ui.cards.guide)).toBeAttached();

		// 主牌的 h3、補助牌的 h4 各一個連結；畫面順序是主牌依位置排、感受牌最後（三張牌陣的感受牌就是最後一個位置）
		for (const [index, card] of reading.cards.entries()) {
			const name = getCard(card.cardId).nameCht;
			const main = drawPage.result.cardName(index).getByRole('link', { name, exact: true });
			await expect(main).toHaveAttribute('href', `/cards/${card.cardId}`);
			await expect(main).toHaveAttribute('target', '_blank');
			await expect(main).toHaveAttribute('rel', /noopener/);
			await expect(main).toHaveAttribute('title', ui.cards.linkTitle(name));
			const support = drawPage.result.cards.nth(index).getByRole('heading', { level: 4 }).getByRole('link');
			await expect(support).toHaveAttribute('href', `/cards/${card.support!.cardId}`);
			await expect(support).toHaveAttribute('target', '_blank');
		}
		// 牌名改成連結，「牌名（正位／逆位）」的格式沒變
		await drawPage.result.expectStructure(reading);

		const first = reading.cards[0]!;
		const popupPromise = page.context().waitForEvent('page');
		await drawPage.result.cardName(0).getByRole('link').click();
		const popup = await popupPromise;
		await expectCardPage(popup, first.cardId);
		await popup.close();
		await expect(drawPage.result.heading(reading.spreadType)).toBeVisible();
	});

	test('歷史紀錄展開、問題串展開：牌名跟補助牌名也連到牌義頁', async ({ page, registerUser, api }) => {
		await registerUser();
		const reading = await api.createReading({ spreadType: 'single', question: '牌名連結' });
		const card = reading.cards[0]!;

		await page.goto('/history');
		const item = historyItems(page).first();
		await item.getByRole('button', { expanded: false }).click();
		const name = item.getByRole('link', { name: getCard(card.cardId).nameCht, exact: true });
		await expect(name).toHaveAttribute('href', `/cards/${card.cardId}`);
		await expect(name).toHaveAttribute('target', '_blank');
		const support = item.getByRole('link', { name: getCard(card.support!.cardId).nameCht, exact: true });
		await expect(support).toHaveAttribute('href', `/cards/${card.support!.cardId}`);

		const thread = await api.createThread({ readingIds: [reading.id] });
		await page.goto(`/threads/${thread.id}`);
		const step = page.getByRole('main').getByRole('listitem').first();
		await step.getByRole('button', { expanded: false }).click();
		await expect(step.getByRole('link', { name: getCard(card.cardId).nameCht, exact: true })).toHaveAttribute('href', `/cards/${card.cardId}`);
		await expect(step.getByRole('link', { name: getCard(card.support!.cardId).nameCht, exact: true })).toHaveAttribute(
			'href',
			`/cards/${card.support!.cardId}`
		);
	});
});
