import type { Page } from '@playwright/test';
import { allCards, getSpread, type Card, type SpreadKey } from '@tarot/content';
import type { CreateReadingOptions, Reading } from '../support/api';
import { setAfterword } from '../support/api';
import { expect, historyItems, test, ui } from '../support/fixtures';
import { expectInside, expectNoHorizontalScroll, expectTextWraps, LONG_LABELS, LONG_NAMES, LONG_QUESTIONS } from '../support/layout';
import { LONG_AFTERWORD } from '../support/layout';

// 版型檢查（GitHub issue #20、抽牌流程規劃（未公開）「版型檢查」）：極端資料在窄螢幕上不能跑版。

const zhQuestion = LONG_QUESTIONS.中文;
const enQuestion = LONG_QUESTIONS.沒有空格的英文;
/** 六芒星 7 格全部塞滿 20 字，中文與寬字母交錯 */
const fullLabels = getSpread('hexagram').positions.map((_, i) => LONG_LABELS[i % 2]!);

/** 哪一張的某項最長 */
const longest = (length: (card: Card) => number) => allCards.reduce((a, b) => (length(b) > length(a) ? b : a));
/** 牌義列表，跟單張裡最容易撐破版面的：英文名最長、中文名最長、牌義最長，加上沒有上一張的第一張、沒有下一張的最後一張 */
const cardPagePaths = [
	'/cards',
	...new Set(
		[
			longest((card) => card.name.length),
			longest((card) => card.nameCht.length),
			longest((card) => card.meaningUpright.length + card.meaningReversed.length),
			allCards[0]!,
			allCards.at(-1)!
		].map((card) => `/cards/${card.id}`)
	)
];

test.describe('360 寬：每一頁都沒有橫向捲軸', () => {
	test.use({ viewport: { width: 360, height: 740 } });

	test('登入、註冊', async ({ page }) => {
		for (const path of ['/login', '/register']) {
			await page.goto(path);
			await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
			await expectNoHorizontalScroll(page, path);
		}
	});

	test('牌義列表、單張（訪客；登入＋長名字）', async ({ page, registerUser }) => {
		for (const path of cardPagePaths) {
			await page.goto(path);
			await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
			await expect(page.getByRole('navigation').getByRole('link', { name: ui.nav.login, exact: true })).toBeVisible();
			await expectNoHorizontalScroll(page, `${path}（訪客）`);
		}
		await registerUser({ name: LONG_NAMES.沒有空格的英文 });
		for (const path of cardPagePaths) {
			await page.goto(path);
			await expect(page.getByRole('navigation').getByRole('button', { name: ui.nav.logout })).toBeVisible();
			await expectNoHorizontalScroll(page, `${path}（登入、長名字）`);
		}
	});

	test('抽牌表單：四種牌陣、六芒星位置名稱塞滿、500 字問題、先列好 10 題', async ({ page, registerUser, drawPage }) => {
		await registerUser({ name: LONG_NAMES.沒有空格的英文 });
		await drawPage.goto();
		for (const spread of ['single', 'three-card-time', 'three-card-linear'] as const) {
			await drawPage.fillForm('interactive', { spread, question: enQuestion });
			await expectNoHorizontalScroll(page, `表單（${spread}）`);
		}
		await drawPage.fillForm('quick', { spread: 'hexagram', question: enQuestion, labels: fullLabels });
		await expectNoHorizontalScroll(page, '表單（六芒星、位置名稱塞滿）');

		const { plan } = ui.draw;
		await page.getByRole('checkbox', { name: plan.toggle }).check();
		await page.getByRole('textbox', { name: plan.topic }).fill('T'.repeat(100));
		for (let i = 2; i < 10; i++) await page.getByRole('button', { name: plan.add, exact: true }).click();
		for (let i = 0; i < 10; i++) {
			await page.getByRole('textbox', { name: plan.question(i + 1), exact: true }).fill(i % 2 ? enQuestion : zhQuestion);
		}
		await expectNoHorizontalScroll(page, '表單（先列好 10 題）');
		await drawPage.drawButton(plan.start).click();
		await expect(page.getByText(plan.progress(1, 10))).toBeVisible();
		await expectNoHorizontalScroll(page, '先列好題目的第 1 題');
	});

	test('模擬抽牌：靜心、選牌、結果（六芒星位置名稱塞滿、沒有空格的長問題）', async ({ page, registerUser, drawPage }) => {
		await registerUser({ name: LONG_NAMES.沒有空格的英文 });
		await drawPage.goto();
		await drawPage.fillForm('interactive', { spread: 'hexagram', question: enQuestion, labels: fullLabels });
		await drawPage.drawButton().click();
		await expect(drawPage.calmText).toBeVisible();
		await expectNoHorizontalScroll(page, '靜心');
		await drawPage.passRitual();
		await expectNoHorizontalScroll(page, '選牌');
		await drawPage.pickAndReveal({ spread: 'hexagram', labels: fullLabels });
		await expectNoHorizontalScroll(page, '結果（六芒星）');
	});

	for (const spread of ['single', 'three-card-time', 'three-card-linear'] as SpreadKey[]) {
		test(`快速模式結果：${getSpread(spread).name}、沒有空格的長問題`, async ({ page, registerUser, drawPage }) => {
			await registerUser();
			await drawPage.goto();
			await drawPage.quickDraw({ spread, question: enQuestion });
			await expect(drawPage.result.section.getByText(`問題：${enQuestion}`)).toBeVisible();
			await expectNoHorizontalScroll(page, `結果（${spread}）`);
		});
	}

	test('先列好題目抽完：串名是沒有空格的長問題', async ({ page, registerUser, drawPage }) => {
		await registerUser();
		await drawPage.goto();
		await drawPage.selectMode('quick');
		const { plan } = ui.draw;
		await page.getByRole('checkbox', { name: plan.toggle }).check();
		await page.getByRole('textbox', { name: plan.question(1), exact: true }).fill(enQuestion);
		await page.getByRole('textbox', { name: plan.question(2), exact: true }).fill(zhQuestion);
		await drawPage.drawButton(plan.start).click();
		await drawPage.submit(plan.draw(1));
		await expectNoHorizontalScroll(page, '先列好題目第 1 題的結果');
		await drawPage.result.nextQuestionLink.click();
		await drawPage.submit(plan.draw(2));
		await expect(drawPage.result.threadLink).toBeVisible();
		await expectNoHorizontalScroll(page, '先列好題目最後一題的結果');
	});

	test('歷史紀錄：空的、長問題、六芒星位置名稱塞滿、長串名', async ({ page, registerUser, api }) => {
		await registerUser({ name: LONG_NAMES.沒有空格的英文 });
		await page.goto('/history');
		await expect(page.getByText(ui.history.empty)).toBeVisible();
		await expectNoHorizontalScroll(page, '歷史紀錄（空的）');

		const { thread } = await seedLongData(api);
		await page.goto('/history');
		const items = historyItems(page);
		await expect(items).toHaveCount(3);
		await expectNoHorizontalScroll(page, '歷史紀錄（收合）');
		for (let i = 0; i < 3; i++) {
			const item = items.nth(i);
			await item.getByRole('button', { expanded: false }).click();
			await expect(item.getByRole('button', { name: ui.history.delete, exact: true })).toBeVisible();
			await expectNoHorizontalScroll(page, `歷史紀錄（展開第 ${i + 1} 筆）`);
			// 每一筆外框都是 overflow: hidden，超出的會被切掉、整頁量不出來：逐一確認
			await expectInside(item.getByRole('link', { name: `問題串：${thread.title}` }), item, '「問題串：串名」連結');
			await expectInside(item.getByRole('combobox', { name: '搬到別的問題串' }), item, '搬到別的問題串的選單');
			await item.getByRole('button', { expanded: true }).click();
		}
		await expectTextWraps(items.getByText(enQuestion, { exact: true }), '歷史紀錄裡沒有空格的長問題');

		// 六芒星展開（跟結果頁同一個 ReadingDisplay）：自訂位置名稱塞滿 20 字也留在外框裡（外框 overflow: hidden，超出的會被切掉）
		const hexagram = items.first();
		await hexagram.getByRole('button', { expanded: false }).click();
		const positions = hexagram.getByRole('article').locator('header');
		await expect(positions).toHaveCount(7);
		for (const position of await positions.all()) await expectInside(position, hexagram, '六芒星的位置名稱');
		await expectNoHorizontalScroll(page, '歷史紀錄（展開六芒星）');
	});

	test('問題串：空的、長串名列表、單串展開長問題', async ({ page, registerUser, api }) => {
		await registerUser({ name: LONG_NAMES.沒有空格的英文 });
		await page.goto('/threads');
		await expect(page.getByText('還沒有問題串')).toBeVisible();
		await expectNoHorizontalScroll(page, '問題串（空的）');

		const { thread } = await seedLongData(api);
		await page.goto('/threads');
		await expect(page.getByRole('link', { name: new RegExp(thread.title) })).toBeVisible();
		await expectNoHorizontalScroll(page, '問題串列表');

		await page.goto(`/threads/${thread.id}`);
		await expect(page.getByRole('heading', { name: ui.thread.timeline(3) })).toBeVisible();
		await expectNoHorizontalScroll(page, '單一個串');
		const steps = page.getByRole('main').getByRole('listitem');
		for (let i = 0; i < 3; i++) {
			await steps.nth(i).getByRole('button', { expanded: false }).click();
			await expect(steps.nth(i).getByRole('heading', { level: 2, name: /解讀結果/ })).toBeVisible();
			await expectNoHorizontalScroll(page, `單一個串（展開第 ${i + 1} 筆）`);
			await steps.nth(i).getByRole('button', { expanded: true }).click();
		}
		await page.getByRole('button', { name: '改名' }).click();
		await expectNoHorizontalScroll(page, '單一個串（改名）');
	});

	test('後記：1000 字沒有空格的後記（歷史紀錄展開、修改中，問題串的時間軸）', async ({ page, registerUser, api }) => {
		await registerUser();
		const first = await api.createReading({ spreadType: 'three-card-time', question: zhQuestion });
		const second = await api.createReading({ continueFrom: first.id });
		await setAfterword(page.request, first.id, LONG_AFTERWORD);

		// 歷史紀錄的每一筆外框是 overflow: hidden：超出的會被切掉、整頁量不出來，另外確認文字有斷行、在框裡
		await page.goto(`/history?open=${first.id}`);
		const item = historyItems(page).filter({ has: page.getByText(LONG_AFTERWORD, { exact: true }) });
		const text = item.getByText(LONG_AFTERWORD, { exact: true });
		await expect(text).toBeVisible();
		await expectNoHorizontalScroll(page, '歷史紀錄（展開、有很長的後記）');
		await expectTextWraps(text, '歷史紀錄裡沒有空格的長後記');
		await expectInside(text, item, '歷史紀錄的後記');
		await item.getByRole('button', { name: ui.afterword.edit, exact: true }).click();
		const input = item.getByRole('textbox', { name: ui.afterword.label, exact: true });
		await expect(input).toHaveValue(LONG_AFTERWORD);
		await expectNoHorizontalScroll(page, '歷史紀錄（修改很長的後記）');
		await expectInside(input, item, '後記的輸入框');

		await page.goto(`/threads/${second.threadId}`);
		const step = page.getByRole('main').getByRole('listitem').first();
		const stepText = step.getByText(LONG_AFTERWORD, { exact: true });
		await expect(stepText).toBeVisible();
		await expectNoHorizontalScroll(page, '單一個串（時間軸上有很長的後記）');
		await expectTextWraps(stepText, '時間軸上沒有空格的長後記');
		await expectInside(stepText, step, '時間軸的後記');
	});
});

/** 三筆都塞滿的紀錄（中文長問題、沒有空格的長問題、六芒星位置名稱塞滿）放進一個 100 字串名的串，另外再開一個長串名的空串 */
async function seedLongData(api: {
	createReading: (options: CreateReadingOptions) => Promise<Reading>;
	createThread: (options: { title?: string; readingIds?: string[] }) => Promise<{ id: string; title: string }>;
}) {
	const readings = [
		await api.createReading({ spreadType: 'three-card-time', question: zhQuestion }),
		await api.createReading({ spreadType: 'three-card-linear', question: enQuestion }),
		await api.createReading({ spreadType: 'hexagram', question: zhQuestion, labels: fullLabels })
	];
	const thread = await api.createThread({ title: 'T'.repeat(100), readingIds: readings.map((reading) => reading.id) });
	await api.createThread({ title: '很長的問題串名稱'.repeat(13).slice(0, 100) });
	return { readings, thread };
}

test.describe('導覽列的長名字', () => {
	for (const [kind, name] of Object.entries(LONG_NAMES)) {
		for (const width of [360, 375]) {
			test(`${kind} 50 字、${width} 寬：連結各排一行，名字截短不超出導覽列，登出看得到`, async ({ page, registerUser }) => {
				await page.setViewportSize({ width, height: 667 });
				await registerUser({ name });
				await page.goto('/');
				await expectNavFits(page, name);
			});
		}
	}

});

async function expectNavFits(page: Page, name: string, extraLinks: string[] = [], where = '抽牌頁') {
	const nav = page.getByRole('navigation');
	const navBox = (await nav.boundingBox())!;
	for (const label of [ui.nav.draw, ui.nav.cards, ui.nav.history, ui.nav.threads, ...extraLinks]) {
		const link = nav.getByRole('link', { name: label, exact: true });
		// 行內元素一行一個框：超過一個就是被擠成好幾行
		expect(await link.evaluate((el) => el.getClientRects().length), `「${label}」被擠成好幾行`).toBe(1);
	}

	// 全名還在（報讀軟體念得到、滑鼠移上去看得到），畫面上截短
	const nameText = nav.getByText(name, { exact: true });
	await expect(nameText).toHaveAttribute('title', name);
	const nameBox = (await nameText.boundingBox())!;
	const logout = nav.getByRole('button', { name: ui.nav.logout });
	const logoutBox = (await logout.boundingBox())!;
	expect(nameBox.y, '名字超出導覽列上緣').toBeGreaterThanOrEqual(navBox.y);
	expect(nameBox.y + nameBox.height, '名字超出導覽列下緣').toBeLessThanOrEqual(navBox.y + navBox.height);
	expect(nameBox.x + nameBox.width, '名字壓到登出鈕').toBeLessThanOrEqual(logoutBox.x);
	expect(nameBox.width, '名字一個字都看不到').toBeGreaterThan(20);
	await expect(logout).toBeInViewport({ ratio: 1 });
	await expectNoHorizontalScroll(page, `${where}（長名字）`);
}

test.describe('減少動態效果', () => {
	test.use({ viewport: { width: 360, height: 740 } });

	test('結果頁點六芒星上的位置：直接跳到那張牌，不用滑的', async ({ page, registerUser, drawPage }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await registerUser();
		await drawPage.goto();
		await drawPage.quickDraw({ spread: 'hexagram' });
		const slot = drawPage.result.slotGroup('hexagram').getByRole('button').last();
		await slot.scrollIntoViewIfNeeded();
		// 點下去跟量捲動位置放在同一段程式：直接跳的話當下就捲好了，滑的要等之後的畫格才開始動
		const moved = await slot.evaluate((el: HTMLElement) => {
			const before = window.scrollY;
			el.click();
			return window.scrollY - before;
		});
		expect(moved, '點了沒有馬上捲過去（還在用滑的）').toBeGreaterThan(0);
	});
});

