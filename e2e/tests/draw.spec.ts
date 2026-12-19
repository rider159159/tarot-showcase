import { getSpread, spreadKeys } from '@tarot/content';
import { expect, test, ui } from '../support/fixtures';

// 抽到哪張是加密亂數、沒辦法設種子：只斷言結構（張數、牌位名稱、有牌名），不斷言抽到哪張。
// 模擬抽牌（自己從牌海點牌、逐張翻開）在 interactive-draw.spec.ts。

test.describe('快速模式：每個牌陣抽一次', () => {
	// 牌陣清單直接來自 @tarot/content：加了牌陣，這裡自動多一條
	for (const spread of spreadKeys) {
		const { name, positions } = getSpread(spread);

		test(`${name}：張數與牌位名稱對`, async ({ page, registerUser, drawPage }) => {
			await registerUser();
			await drawPage.goto();
			const question = `${name}想問的事`;
			const reading = await drawPage.quickDraw({ spread, question });

			expect(reading.cards).toHaveLength(positions.length);
			await drawPage.result.expectStructure(reading);
			await expect(drawPage.result.section.getByText(`問題：${question}`)).toBeVisible();
		});
	}

	test('六芒星：自訂的位置名稱顯示在結果上', async ({ registerUser, drawPage }) => {
		await registerUser();
		await drawPage.goto();
		// 一格改上三角（已經預填「過去」）、兩格填下三角與中心；其餘留空＝用預設
		const custom = { 0: '三個月前', 3: '對方的想法', 6: '我真正想要的' } as Record<number, string>;
		const labels = getSpread('hexagram').positions.map((position) => custom[position.index]);
		const reading = await drawPage.quickDraw({ spread: 'hexagram', question: '這段關係接下來會怎麼走', labels });

		// 存下來的就是自訂的名稱，沒改的存 null（用預設）
		expect(reading.cards.map((card) => card.label ?? null)).toEqual(labels.map((label) => label ?? null));
		await drawPage.result.expectStructure(reading);

		const { result } = drawPage;
		const stars = result.slotGroup('hexagram');
		for (const position of getSpread('hexagram').positions) {
			const label = custom[position.index];
			// 星形全貌上的牌位名稱
			await expect(stars.getByRole('button', { name: ui.result.revealedSlot(label ?? position.label), exact: true })).toBeVisible();
			// 下面每張牌的說明：自訂的位置標「你自訂的位置」，沒改的照預設的說明
			if (label) await expect(result.positionLabel(position.index)).toContainText(ui.result.customPosition);
			else await expect(result.positionLabel(position.index)).toContainText(position.description);
		}
	});
});
