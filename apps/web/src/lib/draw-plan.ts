import type { SpreadKey } from '@tarot/content';

/**
 * 先列好題目（一開始就知道要問幾題，例如比較三款耳機）：牌陣與題目先定好，
 * 接著還是一題一個畫面、自己按抽牌，抽完帶到下一題。全部題目進同一個問題串（第一題抽的時候才開串）。
 * 存在 sessionStorage：重新整理不會丟，關掉分頁就算了。
 */
export interface Plan {
	topic: string;
	questions: string[];
	spreadType: SpreadKey;
	/** 現在要抽的是第幾題，從 0 開始（抽完一題就先推到下一題） */
	index: number;
	threadId: string | null;
	started: boolean;
}

const PLAN_KEY = 'tarot:draw-plan';
export const MAX_PLAN = 10;

export function loadPlan(): Plan | null {
	try {
		const raw = sessionStorage.getItem(PLAN_KEY);
		return raw ? (JSON.parse(raw) as Plan) : null;
	} catch {
		return null;
	}
}

export function savePlan(plan: Plan | null) {
	try {
		if (plan) sessionStorage.setItem(PLAN_KEY, JSON.stringify(plan));
		else sessionStorage.removeItem(PLAN_KEY);
	} catch {
		// 存不了就只是重新整理會丟
	}
}

/**
 * 剛抽完的那一筆是先列好題目的第幾題。抽完會換到結果頁（/readings/<id>），抽牌頁手上的題目組跟著卸載，
 * 結果頁靠這個知道要顯示「第 N／M 題抽完了」跟「下一題」。認紀錄 id：打開別筆紀錄不會誤顯示。
 */
export interface PlanDrawn {
	readingId: string;
	/** 第幾題，從 1 開始 */
	number: number;
	total: number;
	/** 下一題的問題；null＝這是最後一題 */
	next: string | null;
}

const DRAWN_KEY = 'tarot:draw-plan-drawn';

export function savePlanDrawn(drawn: PlanDrawn | null) {
	try {
		if (drawn) sessionStorage.setItem(DRAWN_KEY, JSON.stringify(drawn));
		else sessionStorage.removeItem(DRAWN_KEY);
	} catch {
		// 存不了：結果頁少了「下一題」，回抽牌頁一樣接得上
	}
}

/** sessionStorage 裡存的原樣（給 useSyncExternalStore 當 snapshot：同樣的內容要回同一個值，所以回字串、不回解析好的物件）。 */
export function readPlanDrawnRaw(): string | null {
	try {
		return sessionStorage.getItem(DRAWN_KEY);
	} catch {
		return null;
	}
}

/** 這筆紀錄是不是剛抽完的那一題。還有下一題、但題目組已經放棄了，就當成沒有（不然「下一題」會帶去空白的表單）。 */
export function parsePlanDrawn(raw: string | null, readingId: string): PlanDrawn | null {
	try {
		const drawn = raw ? (JSON.parse(raw) as PlanDrawn) : null;
		if (drawn?.readingId !== readingId) return null;
		if (drawn.next !== null && !loadPlan()?.started) return null;
		return drawn;
	} catch {
		return null;
	}
}
