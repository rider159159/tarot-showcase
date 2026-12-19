import { getSpread, pickablePositions, type SpreadKey } from '@tarot/content';
import type { Page } from '@playwright/test';
import { expect, test, ui } from '../support/fixtures';
import type { DrawPage } from '../support/draw-page';

// 牌海（模擬抽牌選牌那一步）：78 張牌一次全展開在桌面上（無左右捲軸），三張牌陣只需點選 3 張主牌（感受牌系統代抽）。
// 其他測試用鍵盤選牌（pickAndReveal），這裡補上真的用點的；另外是減少動態效果、手機第一屏看得到牌海（issue #20）。

/** 最左、正中間、最右：三張牌陣只抽 3 張，每張露出來的區域都要點得到 */
const TARGETS = [1, 39, 78];

async function openFan(drawPage: DrawPage, spread: SpreadKey = 'three-card-time') {
	await drawPage.goto();
	await drawPage.fillForm('interactive', { spread });
	await drawPage.drawButton().click();
	await drawPage.passRitual();
}

/** 依序點 TARGETS 的牌，確認送去後端的就是這幾張（點到哪張就是哪張） */
async function pickByPointer(page: Page, drawPage: DrawPage, press: (point: { x: number; y: number }) => Promise<void>) {
	const sent = page.waitForRequest((req) => req.method() === 'POST' && new URL(req.url()).pathname === '/api/readings');
	for (const [i, n] of TARGETS.entries()) {
		await press(await drawPage.exposedStripCenter(n));
		await expect(drawPage.fanCard(n), `點第 ${n} 張露出來的那一條，結果沒選到它`).toBeDisabled();
		if (i < TARGETS.length - 1) {
			await expect(page.getByText(`已選 ${i + 1} / ${TARGETS.length}`)).toBeVisible();
			// 旁邊兩張沒被選走（點到的不是隔壁那張）
			if (n > 1) await expect(drawPage.fanCard(n - 1)).toBeEnabled();
			await expect(drawPage.fanCard(n + 1)).toBeEnabled();
		}
	}
	expect((await sent).postDataJSON().picks).toEqual(TARGETS.map((n) => n - 1));
	await page.getByRole('button', { name: ui.draw.revealAll, exact: true }).click();
	await expect(drawPage.result.heading('three-card-time')).toBeVisible();
}

test.describe('手機：用手指點牌海', () => {
	test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

	test('點最左、正中間、最右的牌露出來的那一條，選到的就是那一張', async ({ page, registerUser, drawPage }) => {
		await registerUser();
		await openFan(drawPage);
		await pickByPointer(page, drawPage, ({ x, y }) => page.touchscreen.tap(x, y));
	});
});

test.describe('桌機：用滑鼠點牌海', () => {
	test.use({ viewport: { width: 1280, height: 800 } });

	test('點最左、正中間、最右的牌露出來的那一條，選到的就是那一張', async ({ page, registerUser, drawPage }) => {
		await registerUser();
		await openFan(drawPage);
		await pickByPointer(page, drawPage, async ({ x, y }) => {
			// 滑鼠停著的那張會抬起來、蓋到隔壁：先移開再去點
			await page.mouse.move(0, 0);
			await page.mouse.click(x, y);
		});
	});

	test('78 張牌一次全展開在桌面上，不需要左右滑動，首尾都看得到且點得到', async ({ registerUser, drawPage }) => {
		await registerUser();
		await openFan(drawPage);

		const hasHorizontalOverflow = await drawPage.cardFan.evaluate((board) => {
			const table = board.parentElement!;
			return table.scrollWidth > table.clientWidth + 1;
		});
		expect(hasHorizontalOverflow).toBe(false);
		await expect(drawPage.fanCard(1)).toBeInViewport();
		await expect(drawPage.fanCard(39)).toBeInViewport();
		await expect(drawPage.fanCard(78)).toBeInViewport();

		await drawPage.fanCard(78).press('Enter');
		await expect(drawPage.fanCard(78)).toBeDisabled();
	});
});

test('減少動態效果：選走的牌直接消失，不播往上飛走、淡出的動畫', async ({ page, registerUser, drawPage }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await registerUser();
	await drawPage.goto();
	await drawPage.fillForm('interactive', { spread: 'three-card-time' });
	await drawPage.drawButton().click();
	// 減少動態效果時靜心只有 0.3 秒，來不及按跳過
	await drawPage.passRitual({ calm: 'wait' });

	const card = drawPage.fanCard(40);
	await card.press('Enter');
	await expect(card).toBeDisabled();
	const style = await card.evaluate((el) => {
		const computed = getComputedStyle(el);
		return { durations: computed.transitionDuration.split(',').map((value) => value.trim()), opacity: computed.opacity };
	});
	expect(style.durations.every((value) => value === '0s'), `還有轉場：${style.durations.join(', ')}`).toBe(true);
	expect(style.opacity).toBe('0');
});

test.describe('375×667 手機第一屏', () => {
	test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

	for (const spread of ['single', 'three-card-time', 'three-card-linear'] as const) {
		test(`${getSpread(spread).name}：進到選牌不用自己捲，「下一張」、牌陣、牌海都在畫面裡`, async ({ page, registerUser, drawPage }) => {
			await registerUser();
			await openFan(drawPage, spread);
			const positions = pickablePositions(spread);
			await expect(drawPage.nextPosition(positions[0]!.label, 1, positions.length)).toBeInViewport({ ratio: 1 });
			await expect(page.getByRole('group', { name: ui.result.slotGroup(getSpread(spread).name) })).toBeInViewport({ ratio: 1 });
			// 78 張全部展開在牌海裡
			await expect(drawPage.fanCard(39)).toBeInViewport({ ratio: 1 });
		});
	}
});
