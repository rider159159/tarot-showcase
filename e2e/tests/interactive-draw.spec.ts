import { getSpread } from '@tarot/content';
import { expect, test, ui } from '../support/fixtures';

// 模擬抽牌：自己從牌海點牌、逐張翻開（抽牌流程規劃（未公開））。
// 抽到哪張是加密亂數：只斷言結構，不斷言抽到哪張。
// 牌海之前的靜心、洗牌在 draw-ritual.spec.ts（這裡的 interactiveDraw 會按跳過、按洗牌帶過去）。

test.describe('抽牌方式', () => {
	test('第一次來預設是模擬抽牌；選了快速模式，重新整理還記得', async ({ page, registerUser, drawPage }) => {
		await registerUser();
		await drawPage.goto();
		await expect(drawPage.modeTab('interactive')).toHaveAttribute('aria-selected', 'true');

		await drawPage.selectMode('quick');
		await page.reload();
		await expect(drawPage.drawButton()).toBeVisible();
		await expect(drawPage.modeTab('quick')).toHaveAttribute('aria-selected', 'true');
	});
});

test.describe('抽牌前', () => {
	test('看得到每個位置在問什麼、問題的寫法提示、抽牌鈕下面的重問提醒', async ({ page, registerUser, drawPage }) => {
		await registerUser();
		await drawPage.goto();
		await drawPage.selectSpread('three-card-time');

		for (const position of getSpread('three-card-time').positions) {
			await expect(page.getByText(position.description, { exact: true })).toBeVisible();
		}
		await expect(page.getByText(ui.draw.questionRule)).toBeVisible();
		await expect(drawPage.questionNote).toBeVisible();
	});
});

test.describe('模擬抽牌', () => {
	test('三張時間流：每點一張前寫出下一個位置，全部翻開後是完整結果', async ({ registerUser, drawPage }) => {
		await registerUser();
		await drawPage.goto();
		const question = '接下來三個月，我在工作上最需要注意什麼';
		const reading = await drawPage.interactiveDraw({ spread: 'three-card-time', question });

		expect(reading.question).toBe(question);
		expect(reading.cards).toHaveLength(getSpread('three-card-time').positions.length);
		await drawPage.result.expectStructure(reading);
		await expect(drawPage.result.section.getByText(`問題：${question}`)).toBeVisible();
		await expect(drawPage.page.getByText(ui.result.guide)).toBeVisible();
	});

	test('單張牌：不按「全部翻開」也會自己翻完', async ({ registerUser, drawPage }) => {
		await registerUser();
		await drawPage.goto();
		const reading = await drawPage.interactiveDraw({ spread: 'single', revealAll: false });
		await drawPage.result.expectStructure(reading);
	});

	test('六芒星：下一張寫的是自訂的位置名稱', async ({ registerUser, drawPage }) => {
		await registerUser();
		await drawPage.goto();
		const custom = { 0: '三個月前', 3: '對方的想法' } as Record<number, string>;
		const labels = getSpread('hexagram').positions.map((position) => custom[position.index]);
		// interactiveDraw 每點一張前都會確認「下一張：<名稱>（n／7）」，自訂的名稱也在裡面
		const reading = await drawPage.interactiveDraw({ spread: 'hexagram', question: '這段關係接下來會怎麼走', labels });
		await drawPage.result.expectStructure(reading);
	});
});
