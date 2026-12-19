// 抽牌頁（/）的操作集中在這裡：選模式、選牌陣、填位置名稱、打問題、按抽牌、看結果。
// 抽完會換到那筆紀錄自己的頁面（/readings/<id>），ResultView 就是那一頁。
// 抽牌流程改版時，原則上只要改這個檔跟 ui-text.ts，測試本身不用動。
import { expect, type Locator, type Page } from '@playwright/test';
import { allCards, getSpread, pickablePositions, positionOf, type SpreadKey } from '@tarot/content';
import type { Reading } from './api';
import { ui } from './ui-text';

export type DrawMode = keyof typeof ui.draw.modes;

const cardNames = new Set(allCards.map((card) => card.nameCht));

export interface QuickDrawOptions {
	spread?: SpreadKey;
	question?: string;
	/** 六芒星的位置名稱，一個位置一格；undefined＝不動那一格（上三角預設已經填好「過去／現在／未來」） */
	labels?: (string | undefined)[];
}

export class DrawPage {
	readonly result: ResultView;

	constructor(readonly page: Page) {
		this.result = new ResultView(page);
	}

	/** 打開抽牌頁，等表單出來。path 可以帶 ?thread=／?continue=／?spread= */
	async goto(path = '/') {
		await this.page.goto(path);
		await expect(this.drawButton()).toBeVisible();
	}

	modeTab(mode: DrawMode) {
		return this.page.getByRole('tablist', { name: ui.draw.modeTabs }).getByRole('tab', { name: ui.draw.modes[mode], exact: true });
	}

	async selectMode(mode: DrawMode) {
		await this.modeTab(mode).click();
		await expect(this.modeTab(mode)).toHaveAttribute('aria-selected', 'true');
	}

	/** 牌陣的單選。名字從 @tarot/content 來（accessible name 後面還接著張數與說明，所以用部分比對） */
	spreadRadio(spread: SpreadKey) {
		return this.page.getByRole('radio', { name: getSpread(spread).name });
	}

	async selectSpread(spread: SpreadKey) {
		await this.spreadRadio(spread).check();
	}

	/** 六芒星的位置名稱輸入框，index 從 0 開始 */
	positionLabelInput(index: number) {
		return this.page.getByRole('textbox', { name: ui.draw.positionLabel(index + 1) });
	}

	get questionInput() {
		return this.page.getByRole('textbox', { name: ui.draw.question });
	}

	get threadSelect() {
		return this.page.getByRole('combobox', { name: ui.draw.thread });
	}

	/** 送出的按鈕：平常是「抽牌」，先列好題目時是「開始，抽第 1 題」「抽第 N 題」。exact：導覽列也有一個「抽牌」連結 */
	drawButton(name: string = ui.draw.submit) {
		return this.page.getByRole('button', { name, exact: true });
	}

	get questionNote() {
		return this.page.getByText(ui.draw.questionNote);
	}

	/** 跟最近的紀錄一字不差時多出來的那行提醒 */
	get repeatNote() {
		return this.page.getByText(ui.draw.repeatNote);
	}

	/** 抽牌表單上的「使用逆位」（預設勾著、記在瀏覽器） */
	get reversalsToggle() {
		return this.page.getByRole('checkbox', { name: ui.reversals.toggle, exact: true });
	}

	/** 開或關「使用逆位」 */
	async setReversals(on: boolean) {
		await this.reversalsToggle.setChecked(on);
		await expect(this.reversalsToggle).toBeChecked({ checked: on });
	}

	/** 表單：選模式 → 牌陣 →（位置名稱）→ 問題（還沒按抽牌） */
	async fillForm(mode: DrawMode, { spread = 'single', question, labels }: QuickDrawOptions = {}) {
		await this.selectMode(mode);
		await this.selectSpread(spread);
		for (const [index, label] of (labels ?? []).entries()) {
			if (label !== undefined) await this.positionLabelInput(index).fill(label);
		}
		if (question !== undefined) await this.questionInput.fill(question);
	}

	/**
	 * 快速模式（舊名一般問答）抽一次：填表單 → 按抽牌，等結果出來。
	 * 每次都明確點模式：預設是模擬抽牌，而且會記住上次選的。回傳後端存好的那筆紀錄。
	 */
	async quickDraw(options: QuickDrawOptions = {}) {
		await this.fillForm('quick', options);
		return this.submit();
	}

	/** 模擬抽牌的牌海 */
	get cardFan() {
		return this.page.getByRole('group', { name: ui.draw.cardFan });
	}

	/** 靜心那一步的文案「深呼吸，心裡想著你的問題」 */
	get calmText() {
		return this.page.getByText(ui.draw.ritual.calm, { exact: true });
	}

	/** 抽牌表單最下面「重新開啟抽牌前的靜心」（只有跳過過靜心才有） */
	get reopenCalmButton() {
		return this.page.getByRole('button', { name: ui.draw.ritual.reopenCalm, exact: true });
	}

	/** 靜心的「跳過」（按過一次就記住，之後不再出現靜心） */
	get skipCalmButton() {
		return this.page.getByRole('button', { name: ui.draw.ritual.skipCalm, exact: true });
	}

	get shuffleButton() {
		return this.page.getByRole('button', { name: ui.draw.ritual.shuffle, exact: true });
	}

	/**
	 * 模擬抽牌按下抽牌之後、牌海出來之前的儀式：靜心（沒按過跳過才有）→ 按洗牌 → 等牌海出來。
	 * calm：'skip'＝看到靜心就按「跳過」（之後這個瀏覽器不會再出現靜心）；'wait'＝不按，等它自己進到洗牌。
	 * 減少動態效果時靜心只有 0.3 秒，按「跳過」會來不及，要用 'wait'。
	 */
	async passRitual({ calm = 'skip' }: { calm?: 'skip' | 'wait' } = {}) {
		await expect(this.skipCalmButton.or(this.shuffleButton).first()).toBeVisible();
		if (calm === 'skip' && (await this.skipCalmButton.isVisible())) await this.skipCalmButton.click();
		// 靜心時間到才會出現（最多 3 秒）；洗牌動畫約 1.5 秒，播完牌海才出來
		await this.shuffleButton.click();
		await expect(this.cardFan).toBeVisible();
	}

	/** 牌海上的第 n 張牌（n 從 1 開始，跟 aria-label「第 n 張牌」一樣） */
	fanCard(n: number) {
		return this.cardFan.getByRole('button', { name: `第 ${n} 張牌`, exact: true });
	}

	/**
	 * 牌海上第 n 張牌「露出來的那一條」正中間的畫面座標（給滑鼠點、手指點用）。
	 * 牌一張疊一張，後一張壓住前一張的右邊：露出來的是這張牌左緣到下一張牌左緣那一條（最後一張整張都露出來）。
	 * 牌是斜的，所以在牌自己的座標系裡取那一條的中間、半高的點，再照它的 transform 轉回畫面座標。
	 */
	async exposedStripCenter(n: number) {
		const card = this.fanCard(n);
		await card.scrollIntoViewIfNeeded();
		return card.evaluate((el: HTMLElement) => {
			const next = el.nextElementSibling as HTMLElement | null;
			const sameRow = next !== null && Math.abs(next.offsetTop - el.offsetTop) < el.offsetHeight * 0.45 && next.offsetLeft > el.offsetLeft;
			const style = getComputedStyle(el);
			const [originX = 0, originY = 0] = style.transformOrigin.split(' ').map(parseFloat);
			const strip = sameRow ? next.offsetLeft - el.offsetLeft : el.offsetWidth;
			const turned = new DOMMatrix(style.transform).transformPoint(new DOMPoint(strip / 2 - originX, el.offsetHeight * 0.35 - originY));
			const board = (el.offsetParent as HTMLElement).getBoundingClientRect();
			return { x: board.left + el.offsetLeft + originX + turned.x, y: board.top + el.offsetTop + originY + turned.y };
		});
	}

	/** 選牌時「下一張：過去（1／3）」那一行 */
	nextPosition(label: string, n: number, total: number) {
		return this.page.getByText(ui.draw.nextPosition(label, n, total), { exact: true });
	}

	/**
	 * 模擬抽牌抽一次：填表單 → 按抽牌 → 靜心與洗牌（passRitual）→ 從牌海依序點牌（每點一張前先確認「下一張」寫對）→ 等翻牌。
	 * revealAll＝按「全部翻開」，不等一張一張翻（快）；false＝讓它自己翻完。calm 見 passRitual。
	 */
	async interactiveDraw({
		revealAll = true,
		calm,
		...options
	}: QuickDrawOptions & { revealAll?: boolean; calm?: 'skip' | 'wait' } = {}): Promise<Reading> {
		await this.fillForm('interactive', options);
		await this.drawButton().click();
		await this.passRitual({ calm });
		return this.pickAndReveal({ spread: options.spread, labels: options.labels, revealAll });
	}

	/**
	 * 牌海出來之後：依序點牌（每點一張前先確認「下一張」寫對）→ 等後端抽好 → 翻牌 → 等結果出來，回傳那筆紀錄。
	 * 先列好題目這種不走 interactiveDraw 的流程，自己按完抽牌、passRitual 之後接這個。
	 */
	async pickAndReveal({
		spread = 'single',
		labels,
		revealAll = true
	}: Pick<QuickDrawOptions, 'spread' | 'labels'> & { revealAll?: boolean } = {}): Promise<Reading> {
		const positions = pickablePositions(spread);
		const totalPositions = getSpread(spread).positions.length;
		await expect(this.cardFan).toBeVisible();
		const response = this.page.waitForResponse(
			(res) => res.request().method() === 'POST' && new URL(res.url()).pathname === '/api/readings'
		);
		for (const [i, position] of positions.entries()) {
			const label = labels?.[position.index]?.trim() || position.label;
			await expect(this.nextPosition(label, i + 1, positions.length)).toBeVisible();
			// 牌海上的位置隔開一點點，點到哪張就是哪張（後端照這些位置取牌）
			// 牌疊在一起，點中間會點到壓在上面的那張：用鍵盤選（跟用鍵盤操作的人一樣）
			await this.cardFan.getByRole('button', { name: `第 ${10 + i * 7} 張牌`, exact: true }).press('Enter');
		}
		const res = await response;
		expect(res.status(), `抽牌失敗：${await res.text()}`).toBe(201);
		const reading = (await res.json()) as Reading;

		if (revealAll) await this.page.getByRole('button', { name: ui.draw.revealAll, exact: true }).click();
		// 自己翻：第一張 0.6 秒、之後一張 1 秒、最後再等 0.9 秒
		await expect(this.result.heading(reading.spreadType)).toBeVisible({ timeout: 2_000 + totalPositions * 1_500 });
		await expect(this.page).toHaveURL(`/readings/${reading.id}`);
		return reading;
	}

	/** 按送出（預設「抽牌」），等後端回 201、結果畫面出來，回傳那筆紀錄 */
	async submit(buttonName: string = ui.draw.submit): Promise<Reading> {
		const response = this.page.waitForResponse(
			(res) => res.request().method() === 'POST' && new URL(res.url()).pathname === '/api/readings'
		);
		await this.drawButton(buttonName).click();
		const res = await response;
		expect(res.status(), `抽牌失敗：${await res.text()}`).toBe(201);
		const reading = (await res.json()) as Reading;
		await expect(this.result.heading(reading.spreadType)).toBeVisible();
		await expect(this.page).toHaveURL(`/readings/${reading.id}`);
		return reading;
	}
}

/** 單筆紀錄的頁面（/readings/<id>，抽完就換到這裡）：ReadingDisplay ＋ 底下的按鈕。 */
export class ResultView {
	constructor(readonly page: Page) {}

	/** 直接打開某一筆的頁面，等結果出來 */
	async goto(reading: Pick<Reading, 'id' | 'spreadType'>) {
		await this.page.goto(`/readings/${reading.id}`);
		await expect(this.heading(reading.spreadType)).toBeVisible();
	}

	heading(spread: SpreadKey) {
		return this.page.getByRole('heading', { level: 2, name: ui.result.heading(getSpread(spread).name) });
	}

	/** 結果那一整塊 */
	get section() {
		return this.page.locator('section').filter({ has: this.page.getByRole('heading', { level: 2, name: /解讀結果/ }) });
	}

	/** 每個位置一個 article（三張牌陣是 3 張主牌＋1 張感受牌＝4 個） */
	get cards() {
		return this.section.getByRole('article');
	}

	/** 第 index 張牌的位置名稱（article 的 header） */
	positionLabel(index: number) {
		return this.cards.nth(index).locator('header');
	}

	/** 第 index 張牌的牌名（h3，例如「愚者（正位）」；補助牌是 h4，不會算進來） */
	cardName(index: number) {
		return this.cards.nth(index).getByRole('heading', { level: 3 });
	}

	/** 六芒星的星形全貌上的牌位 */
	slotGroup(spread: SpreadKey) {
		return this.section.getByRole('group', { name: ui.result.slotGroup(getSpread(spread).name) });
	}

	button(name: string): Locator {
		return this.page.getByRole('button', { name, exact: true });
	}

	/** 沒用逆位那筆的一行小字 */
	get noReversalsNote() {
		return this.section.getByText(ui.reversals.resultNote, { exact: true });
	}

	/**
	 * 斷言畫面上每張牌都是正位：主牌（h3）、補助牌（h4）都寫著（正位），整個結果裡找不到（逆位）。
	 * 張數＝位置數＋每個位置一張補助牌（新紀錄每個位置都有補助牌）。
	 */
	async expectAllUpright(reading: Reading) {
		const positions = getSpread(reading.spreadType).positions.length;
		const names = this.section.getByRole('heading', { level: 3 }).filter({ hasText: ui.reversals.upright });
		const supports = this.section.getByRole('heading', { level: 4 }).filter({ hasText: ui.reversals.upright });
		await expect(names).toHaveCount(positions);
		await expect(supports).toHaveCount(positions);
		await expect(this.section.getByText(ui.reversals.reversed)).toHaveCount(0);
	}

	/** 回抽牌頁的幾個都是連結（換頁），不是按鈕 */
	link(name: string | RegExp): Locator {
		return this.page.getByRole('main').getByRole('link', { name, exact: true });
	}

	get newQuestionLink() {
		return this.link(ui.result.newQuestion);
	}

	get anotherAngleLink() {
		return this.link(ui.result.anotherAngle);
	}

	/** 先列好題目：還有下一題時取代上面兩個 */
	get nextQuestionLink() {
		return this.link(new RegExp(`^${ui.draw.plan.next}`));
	}

	get threadLink() {
		return this.page.getByText(ui.result.inThread).getByRole('link');
	}

	/**
	 * 斷言結果的結構：張數＝牌陣的位置數、每個位置的名稱對（有自訂就是自訂的）、每張都有牌名與正逆位。
	 * 抽到哪張是加密亂數、沒辦法固定，所以不斷言是哪張牌。
	 */
	async expectStructure(reading: Reading) {
		const positions = getSpread(reading.spreadType).positions;
		await expect(this.cards).toHaveCount(positions.length);
		// 畫面的順序：主要的牌依位置排下來，感受牌放最後（ReadingDisplay）
		const isFeeling = (card: Reading['cards'][number]) => positionOf(reading.spreadType, card).role === 'feeling';
		const ordered = [...reading.cards.filter((card) => !isFeeling(card)), ...reading.cards.filter(isFeeling)];
		for (const [index, card] of ordered.entries()) {
			await expect(this.positionLabel(index)).toContainText(positionOf(reading.spreadType, card).label);
			const name = (await this.cardName(index).innerText()).trim();
			const match = name.match(/^(.+)（(正位|逆位)）$/);
			expect(match, `牌名格式不對：${name}`).not.toBeNull();
			expect(cardNames.has(match![1]!), `不認得的牌名：${name}`).toBe(true);
		}
	}
}

/**
 * 歷史紀錄頁的每一筆（收合、展開都算一筆）。展開的那一筆裡面每張牌也是 article（跟結果頁同一個 ReadingDisplay），
 * 所以只數最外層的。
 */
export function historyItems(page: Page): Locator {
	return page.getByRole('main').locator('article:not(article article)');
}
