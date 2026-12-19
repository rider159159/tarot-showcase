'use client';

import { DECK_SIZE, draw, getSpread, isSpreadKey, pickablePositions, rollAutoDraw, type SpreadKey } from '@tarot/content';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CardFan } from '@/components/CardFan';
import { clearSkipCalm, DrawRitual, loadSkipCalm } from '@/components/DrawRitual';
import { displayLabels, initialLabels, PositionLabelsInput } from '@/components/PositionLabelsInput';
import { QUESTION_EXAMPLES, QuestionTips } from '@/components/QuestionTips';
import { ReversalToggle, useReversalsPreference } from '@/components/Reversals';
import { RevealBoard } from '@/components/RevealBoard';
import { SpreadLayout } from '@/components/SpreadLayout';
import { NextPosition, SpreadPositions } from '@/components/SpreadPositions';
import { SpreadSelector } from '@/components/SpreadSelector';
import { api, failureMessage, NETWORK_ERROR, type Reading } from '@/lib/api';
import { loadPlan, MAX_PLAN, savePlan, savePlanDrawn, type Plan } from '@/lib/draw-plan';
import { shortText } from '@/lib/format';
import { GUEST_READING_PATH, makeGuestReading, saveGuestReading } from '@/lib/guest-reading';
import { rememberReading } from '@/lib/just-drawn';
import { findRepeat, RECENT_FOR_REPEAT, repeatHref } from '@/lib/repeat-question';
import { loginHref } from '@/lib/return-to';
import { useThreads } from '@/lib/threads';
import styles from './draw-view.module.css';

type Mode = 'quick' | 'interactive';

// 抽牌方式記住上次選的（抽牌流程規劃（未公開））：第一次來是模擬抽牌
const MODE_KEY = 'tarot:draw-mode';

function loadMode(): Mode | null {
	try {
		const saved = localStorage.getItem(MODE_KEY);
		return saved === 'quick' || saved === 'interactive' ? saved : null;
	} catch {
		return null;
	}
}

function saveMode(mode: Mode) {
	try {
		localStorage.setItem(MODE_KEY, mode);
	} catch {
		// 存不了就只是下次回到預設
	}
}

// 模擬抽牌：form → ritual（靜心、自己按洗牌）→ picking（牌背朝上自己點）→ revealing（選完才送後端，回來後逐張翻開）→ 換到結果頁
// 快速模式：form → 換到結果頁（不跑儀式）
// 結果不在這一頁：抽好的那筆紀錄有自己的網址 /readings/<id>（重新整理、上一頁都還在）
type Stage =
	| { name: 'form' }
	| { name: 'ritual' }
	| {
			name: 'picking';
			picks: number[];
			/** 依 0.5%–2% 動態機率排定的自動抽牌槽位（0-based 主牌順序）；未觸發或已落位為 null */
			scheduledEyeSlot: number | null;
			/** 已觸發自動抽牌（牌眼）的 positionIndex；未觸發為 null */
			eyePositionIndex: number | null;
			/** 正在牌海上泛金光跳出的牌索引；非 null 時鎖定手動點選直到落位 */
			jumpingCard: number | null;
	  }
	| { name: 'revealing'; reading: Reading };

/** 從尚未被點走的牌海索引（0..77）中隨機挑一張，供觸發自動抽牌（牌眼）時使用。 */
function randomUnpickedIndex(picked: readonly number[]): number {
	const available: number[] = [];
	for (let i = 0; i < DECK_SIZE; i++) {
		if (!picked.includes(i)) available.push(i);
	}
	const buf = new Uint32Array(1);
	crypto.getRandomValues(buf);
	return available[buf[0]! % available.length]!;
}

/** 這次抽牌要不要進問題串：''＝不進；continue:<紀錄 id>＝接續那一筆；thread:<串 id>＝加進那個串 */
type ThreadLink = '' | `continue:${string}` | `thread:${string}`;

function linkBody(link: ThreadLink) {
	if (link.startsWith('continue:')) return { continueFrom: link.slice('continue:'.length) };
	if (link.startsWith('thread:')) return { threadId: link.slice('thread:'.length) };
	return {};
}

const modes: { value: Mode; label: string }[] = [
	{ value: 'interactive', label: '模擬抽牌' },
	{ value: 'quick', label: '快速模式' }
];

/**
 * 首頁：選抽牌方式、選牌陣、輸入問題、抽牌。用詞照 GLOSSARY.md。
 * 「快速模式」按下去後端就抽好、存好了（一筆紀錄），直接換到結果頁。
 * 「模擬抽牌」先靜心、自己按洗牌（DrawRitual），再在牌海上蓋著點牌，點滿才送後端 —— 點的位置會決定抽到哪幾張（@tarot/content 的 draw），
 * 回來後照位置一個一個翻開，也可以按「全部翻開」，翻完換到結果頁（/readings/<id>）。
 *
 * guest＝訪客（沒登入，抽牌流程規劃（未公開）「訪客」）：流程一樣，但牌在瀏覽器裡用同一支 draw 抽，問題跟牌都不送到後端
 * （docs/adr/0001-guest-draws-stay-in-browser.md），結果在 /readings/guest；沒有「先列好題目」跟「問題串」。
 */
export function DrawView({ guest }: { guest: boolean }) {
	const router = useRouter();
	const searchParams = useSearchParams();
	const [mode, setModeState] = useState<Mode>('interactive');
	// 從問題串頁「在這個串裡再抽一張」或其他頁帶過來：?thread=<id> 或 ?continue=<紀錄 id>
	const [link, setLink] = useState<ThreadLink>(() => {
		const thread = searchParams.get('thread');
		const previous = searchParams.get('continue');
		return thread ? `thread:${thread}` : previous ? `continue:${previous}` : '';
	});
	const { threads } = useThreads(!guest);
	// 最近的紀錄（新的在前）：第一筆給「接續上一題」，整批拿來比對有沒有問過一樣的問題
	const [recent, setRecent] = useState<Reading[]>([]);
	const latest = recent[0] ?? null;
	// 從結果頁的「問新的問題」「換個角度問」回來會帶 ?spread=：牌陣不用重選（lib/draw-links.ts）
	const [spreadType, setSpreadTypeState] = useState<SpreadKey>(() => {
		const key = searchParams.get('spread');
		return key && isSpreadKey(key) ? key : 'single';
	});
	// 自訂位置名稱（只有六芒星）：一個位置一格，空的＝用預設
	const [labels, setLabels] = useState<string[]>(() => initialLabels(spreadType));
	const [question, setQuestion] = useState('');
	const [stage, setStage] = useState<Stage>({ name: 'form' });
	const [drawing, setDrawing] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [plan, setPlanState] = useState<Plan | null>(null);
	// 按過靜心的「跳過」才給「重新開啟」的小連結；按了連結之後那一格改成確認的話
	const [calm, setCalm] = useState<'shown' | 'skipped' | 'restored'>('shown');
	// 這次用不用逆位（記在瀏覽器）：快速模式、模擬抽牌、先列好題目送出時都帶著
	const [useReversals, setUseReversals] = useReversalsPreference();

	const setMode = (next: Mode) => {
		setModeState(next);
		saveMode(next);
	};

	// localStorage 只在瀏覽器讀得到：先用預設畫出來，掛上之後再換成上次選的
	useEffect(() => {
		const saved = loadMode();
		if (saved) setModeState(saved);
	}, []);

	const setSpreadType = (key: SpreadKey) => {
		setSpreadTypeState(key);
		setLabels(initialLabels(key));
	};
	const spread = getSpread(spreadType);
	const mainPositions = pickablePositions(spreadType);
	const hasFeeling = spread.positions.some((position) => position.role === 'feeling');
	const submitRef = useRef<(picks?: number[], eyePositionIndex?: number | null) => Promise<void>>(async () => {});

	const setPlan = (next: Plan | null) => {
		setPlanState(next);
		savePlan(next);
		// 放棄題目組：剛抽完那一題的結果頁就不再顯示「下一題」
		if (!next) savePlanDrawn(null);
	};

	// 重新整理後接回先列好的題目（sessionStorage 只在瀏覽器讀得到，所以放在 effect 裡）
	useEffect(() => {
		// 訪客沒有「先列好題目」：同一個分頁登出前留下的題目組不接回來
		const saved = guest ? null : loadPlan();
		if (!saved) return;
		setPlanState(saved);
		if (saved.started) {
			setSpreadType(saved.spreadType);
			setQuestion(saved.questions[saved.index] ?? '');
		}
	}, [guest]);

	function startPlan() {
		const questions = plan!.questions.map((item) => item.trim()).filter(Boolean);
		if (questions.length < 2) return setError('先列好題目至少要兩題');
		setError(null);
		setPlan({ ...plan!, questions, spreadType, index: 0, started: true });
		setQuestion(questions[0]!);
	}

	// 回到表單時重看一次有沒有跳過靜心：剛剛那一輪可能才按了跳過
	useEffect(() => {
		if (stage.name === 'form') setCalm(loadSkipCalm() ? 'skipped' : 'shown');
	}, [stage.name]);

	function restoreCalm() {
		clearSkipCalm();
		setCalm('restored');
	}

	// 回到表單時抓最近的紀錄：「接續上一題」要知道上一題是哪一筆，提醒要知道最近問過什麼
	useEffect(() => {
		// 訪客沒有紀錄可以抓
		if (guest || stage.name !== 'form') return;
		let cancelled = false;
		(async () => {
			try {
				const res = await api.readings.$get({ query: { pageSize: String(RECENT_FOR_REPEAT) } });
				if (!cancelled && res.ok) setRecent((await res.json()).items);
			} catch {
				// 抓不到就只是少一個選項
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [guest, stage.name]);

	const linkedReadingId = link.startsWith('continue:') ? link.slice('continue:'.length) : null;
	// 先列好題目是多擇一，不算重問，不提醒
	const repeat = plan ? null : findRepeat(question, recent);

	function onSubmit(event: FormEvent) {
		event.preventDefault();
		if (plan && !plan.started) return startPlan();
		setError(null);
		if (mode === 'interactive') {
			// 先列好題目的每一題也都走這一段（跳過過靜心的人只會看到洗牌）
			setStage({ name: 'ritual' });
		} else {
			void submitReading();
		}
	}

	/** 抽好的那一筆有自己的一頁；按上一頁會回到空白的抽牌表單。訪客的那一次不是後端的紀錄，結果頁是固定的那一個。 */
	function openResult(reading: Reading) {
		router.push(guest ? GUEST_READING_PATH : `/readings/${reading.id}`);
	}

	/** 訪客：在瀏覽器裡抽（跟後端同一支 draw、同樣的加密亂數），結果只放在這個分頁，不送到後端。 */
	function drawAsGuest(picks?: number[], eyePositionIndex?: number | null) {
		const resolvedEye = picks
			? (eyePositionIndex ?? null)
			: rollAutoDraw(spreadType, { hasQuestion: Boolean(question.trim()) }).positionIndex;
		const cards = draw(spreadType, {
			picks,
			useReversals,
			eyePositionIndex: resolvedEye,
			...(spread.customLabels && { labels })
		});
		const reading = makeGuestReading({ spreadType, question, useReversals, cards });
		saveGuestReading(reading);
		if (picks) setStage({ name: 'revealing', reading });
		else openResult(reading);
	}

	/** 真的送出抽牌。picks＝模擬抽牌在牌海上點的主牌位置；不給就是快速模式（系統直接抽） */
	async function submitReading(picks?: number[], eyePositionIndex?: number | null) {
		if (guest) return drawAsGuest(picks, eyePositionIndex);
		setDrawing(true);
		setError(null);
		// 快速模式抽好就換頁：「抽牌中...」留到換過去為止，按鈕不會中途又亮起來
		let leaving = false;
		try {
			let target = linkBody(link);
			let current = plan;
			if (plan) {
				// 先列好的題目：第一題抽的時候才開串，之後每題都放進同一串
				let threadId = plan.threadId;
				if (!threadId) {
					const created = await api.threads.$post({ json: { title: plan.topic.trim() || plan.questions[0]!.slice(0, 100) } });
					if (!created.ok) return setError(await failureMessage(created));
					threadId = (await created.json()).id;
				}
				const questions = plan.questions.with(plan.index, question.trim() || plan.questions[plan.index]!);
				current = { ...plan, threadId, questions };
				setPlan(current);
				target = { threadId };
			}
			const custom = spread.customLabels ? { labels } : {};
			const eye = picks && eyePositionIndex != null ? { eyePositionIndex } : {};
			const res = await api.readings.$post({
				json: { spreadType, question, useReversals, ...target, ...custom, ...(picks && { picks }), ...eye }
			});
			if (res.status === 201) {
				const reading = await res.json();
				rememberReading(reading);
				// 抽完就把存著的進度推到下一題：從結果頁回來（或重新整理）才不會回到同一題、重抽一次。
				// 最後一題抽完就清掉；結果頁靠 savePlanDrawn 知道這一筆是第幾題、下一題是什麼
				if (current) {
					const next = current.questions[current.index + 1] ?? null;
					savePlan(next === null ? null : { ...current, index: current.index + 1 });
					savePlanDrawn({ readingId: reading.id, number: current.index + 1, total: current.questions.length, next });
				}
				if (picks) {
					setStage({ name: 'revealing', reading });
				} else {
					leaving = true;
					openResult(reading);
				}
			} else {
				setError(await failureMessage(res));
			}
		} catch {
			setError(NETWORK_ERROR);
		} finally {
			if (!leaving) setDrawing(false);
		}
	}
	submitRef.current = submitReading;

	// 模擬抽牌若觸發自動抽牌（牌眼）：到達排定槽位時，牌海上隨機一張牌泛起金光自行跳出落位
	useEffect(() => {
		if (stage.name !== 'picking' || drawing) return;
		if (stage.scheduledEyeSlot === null || stage.picks.length !== stage.scheduledEyeSlot) return;

		if (stage.jumpingCard === null) {
			const waitTimer = setTimeout(() => {
				const chosen = randomUnpickedIndex(stage.picks);
				setStage((current) =>
					current.name === 'picking' && current.picks.length === current.scheduledEyeSlot
						? { ...current, jumpingCard: chosen }
						: current
				);
			}, 750);
			return () => clearTimeout(waitTimer);
		}

		const positions = pickablePositions(spreadType);
		const chosen = stage.jumpingCard;
		const eyePos = positions[stage.picks.length]!.index;
		const nextPicks = [...stage.picks, chosen];
		const landTimer = setTimeout(() => {
			setStage({
				name: 'picking',
				picks: nextPicks,
				scheduledEyeSlot: null,
				eyePositionIndex: eyePos,
				jumpingCard: null
			});
			if (nextPicks.length === positions.length) {
				setTimeout(() => void submitRef.current(nextPicks, eyePos), 550);
			}
		}, 800);
		return () => clearTimeout(landTimer);
	}, [stage, drawing, spreadType]);

	// 進到選牌時把畫面往下捲：手機上標題加牌陣就佔掉第一屏，牌海在下面看不到（issue #20）。
	// 捲到整個牌海露出來為止，但最多捲到「下一張」那行頂到畫面上緣，那行跟亮起來的空位不能被捲走。放得下（桌機）就不動。
	// 等一個畫格再量：CardFan 掛上時才量寬度、決定牌的大小
	const pickAreaRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (stage.name !== 'picking') return;
		const frame = requestAnimationFrame(() => {
			const area = pickAreaRef.current?.getBoundingClientRect();
			if (!area) return;
			const offset = Math.min(area.bottom - window.innerHeight, area.top - 8);
			if (offset > 0) window.scrollBy({ top: offset, behavior: 'instant' });
		});
		return () => cancelAnimationFrame(frame);
	}, [stage.name]);

	function pick(index: number) {
		if (stage.name !== 'picking' || drawing || stage.jumpingCard !== null) return;
		if (stage.picks.length >= mainPositions.length) return;
		const picks = [...stage.picks, index];
		// 若使用者在自動抽牌倒數前就先手點了一張，且後面還有槽位，把排定的牌眼順延到下一格
		const scheduledEyeSlot =
			stage.scheduledEyeSlot !== null && picks.length > stage.scheduledEyeSlot
				? picks.length < mainPositions.length
					? picks.length
					: null
				: stage.scheduledEyeSlot;
		setStage({ ...stage, picks, scheduledEyeSlot });
		// 點滿就送出；留一點時間讓最後一張落到牌位上
		if (picks.length === mainPositions.length) {
			const eye = stage.eyePositionIndex;
			setTimeout(() => void submitRef.current(picks, eye), 450);
		}
	}

	return (
		<main className="page">
			<h1 className="page-title">塔羅占卜</h1>

			{stage.name === 'form' && (
				<>
					<div className={styles.tabs} role="tablist" aria-label="抽牌模式">
						{modes.map((item) => (
							<button
								key={item.value}
								type="button"
								role="tab"
								aria-selected={mode === item.value}
								className={mode === item.value ? `${styles.tab} ${styles.active}` : styles.tab}
								disabled={drawing}
								onClick={() => setMode(item.value)}
							>
								{item.label}
							</button>
						))}
					</div>
					{guest && (
						<p className={styles.guestNote}>
							不用登入就能抽牌。訪客的牌在你的瀏覽器裡抽，<strong>問題跟牌都不會上傳</strong>，也不會留下紀錄。
							<Link href={loginHref('/')}>登入</Link>之後可以留下每一次的紀錄、看 AI 解讀、把同一件事的幾次占卜串起來看。
						</p>
					)}
					<form onSubmit={onSubmit}>
						{guest ? null : plan?.started ? (
							<div className={styles.planBanner}>
								<span>
									第 {plan.index + 1}／{plan.questions.length} 題{plan.topic && `・${plan.topic}`}
								</span>
								<button type="button" className={`pill ${styles.small}`} onClick={() => setPlan(null)} disabled={drawing}>
									放棄這組題目
								</button>
							</div>
						) : (
							<label className={styles.planToggle}>
								<input
									type="checkbox"
									checked={plan !== null}
									disabled={drawing}
									onChange={(event) => {
										// 六芒星只針對一個問題挖深：一次問好幾題時不提供，換回單張牌
										const key = event.target.checked && spread.singleQuestion ? 'single' : spreadType;
										if (key !== spreadType) setSpreadType(key);
										setPlan(
											event.target.checked
												? { topic: '', questions: [question, ''], spreadType: key, index: 0, threadId: null, started: false }
												: null
										);
									}}
								/>
								先列好題目（一開始就知道要問幾題，例如比較三款耳機）
							</label>
						)}
						<SpreadSelector value={spreadType} onChange={setSpreadType} disabled={drawing || !!plan?.started} multi={plan !== null} />
						{spread.customLabels && !plan ? (
							<PositionLabelsInput spreadType={spreadType} value={labels} onChange={setLabels} disabled={drawing} />
						) : (
							<SpreadPositions spreadType={spreadType} />
						)}
						{plan && !plan.started ? (
							<div className={styles.question}>
								<label htmlFor="topic">這組題目在問什麼（選填，會當成問題串的名字）</label>
								<input
									id="topic"
									className={styles.select}
									maxLength={100}
									placeholder="例如：哪一款耳機最適合我"
									value={plan.topic}
									onChange={(event) => setPlan({ ...plan, topic: event.target.value })}
								/>
								<label className={styles.planLabel}>題目（同一個牌陣，一題一題抽）</label>
								{plan.questions.map((item, index) => (
									<div key={index} className={styles.planRow}>
										<input
											aria-label={`第 ${index + 1} 題`}
											className={styles.select}
											maxLength={500}
											placeholder={`第 ${index + 1} 題，例如：耳機 ${'ABCDEFGHIJ'[index]} 適合我嗎？`}
											value={item}
											onChange={(event) => setPlan({ ...plan, questions: plan.questions.with(index, event.target.value) })}
										/>
										{plan.questions.length > 2 && (
											<button
												type="button"
												className={`pill ${styles.small}`}
												aria-label={`刪掉第 ${index + 1} 題`}
												onClick={() => setPlan({ ...plan, questions: plan.questions.filter((_, i) => i !== index) })}
											>
												✕
											</button>
										)}
									</div>
								))}
								{plan.questions.length < MAX_PLAN && (
									<button
										type="button"
										className={`pill ${styles.small}`}
										onClick={() => setPlan({ ...plan, questions: [...plan.questions, ''] })}
									>
										＋ 再加一題
									</button>
								)}
							</div>
						) : (
						<div className={styles.question}>
							<label htmlFor="question">你的問題（選填）</label>
							<textarea
								id="question"
								rows={3}
								maxLength={500}
								placeholder={`例如：${QUESTION_EXAMPLES[0]}`}
								value={question}
								onChange={(event) => setQuestion(event.target.value)}
								disabled={drawing}
							/>
							<QuestionTips />
						</div>
						)}
						{!plan && !guest && (
						<div className={styles.question}>
							<label htmlFor="thread">問題串（選填）</label>
							<select
								id="thread"
								className={styles.select}
								value={link}
								onChange={(event) => setLink(event.target.value as ThreadLink)}
								disabled={drawing}
							>
								<option value="">不加入問題串</option>
								{latest && (
									<option value={`continue:${latest.id}`}>接續上一題：{shortText(latest.question)}</option>
								)}
								{linkedReadingId && linkedReadingId !== latest?.id && (
									<option value={link}>接續剛剛那一題</option>
								)}
								{threads?.map((thread) => (
									<option key={thread.id} value={`thread:${thread.id}`}>
										加入：{shortText(thread.title)}（{thread.readingCount} 筆）
									</option>
								))}
							</select>
						</div>
						)}
						{/* 先列好題目抽到一半就鎖住（跟牌陣一樣）：同一組題目的每一題規則一樣，才好放在一起比 */}
						<ReversalToggle checked={useReversals} onChange={setUseReversals} disabled={drawing || !!plan?.started} />
						<button type="submit" className={`pill ${styles.draw}`} disabled={drawing}>
							{drawing
								? '抽牌中...'
								: plan && !plan.started
									? '開始，抽第 1 題'
									: plan
										? `抽第 ${plan.index + 1} 題`
										: '抽牌'}
						</button>
						{/* 重問提醒放在按下去的那一刻（docs/reading-rules.md「提醒」）；先列好題目是多擇一，不算重問 */}
						{!plan && (
							<div className={styles.drawNotes}>
								<p className={styles.questionNote}>一事一問：同一件事沒有新發展的話，回去看上次的解讀就好，不用重問。</p>
								{repeat && (
									<p className={styles.questionNote}>
										你最近問過一模一樣的問題，可以先<Link href={repeatHref(repeat)}>看上次的解讀</Link>。
									</p>
								)}
							</div>
						)}
						{/* 跳過靜心是記在這台裝置的瀏覽器裡：只有跳過過的人看得到這行，快速模式本來就沒有靜心 */}
						{mode === 'interactive' && calm === 'skipped' && (
							<p className={styles.calmReset}>
								<button type="button" className={styles.calmResetButton} onClick={restoreCalm}>
									重新開啟抽牌前的靜心
								</button>
							</p>
						)}
						{mode === 'interactive' && calm === 'restored' && (
							<p className={styles.calmReset} role="status">
								好，下次抽牌前會先靜心。
							</p>
						)}
					</form>
					{error && <p className="error-text">{error}</p>}
				</>
			)}

			{stage.name === 'ritual' && (
				<DrawRitual
					question={question.trim()}
					onDone={() => {
						// 洗完牌展開牌海時，依 0.5%–2% 動態機率判定這次是否觸發自動抽牌（牌眼）
						const roll = rollAutoDraw(spreadType, { hasQuestion: Boolean(question.trim()) });
						const slot =
							roll.triggered && roll.positionIndex !== null
								? mainPositions.findIndex((position) => position.index === roll.positionIndex)
								: -1;
						setStage({
							name: 'picking',
							picks: [],
							scheduledEyeSlot: slot >= 0 ? slot : null,
							eyePositionIndex: null,
							jumpingCard: null
						});
					}}
				/>
			)}

			{stage.name === 'picking' && (() => {
				const resolvedLabels = displayLabels(spreadType, labels);
				const activeEyePositionIndex =
					stage.jumpingCard !== null
						? (mainPositions[stage.picks.length]?.index ?? null)
						: stage.eyePositionIndex;
				const eyeLabel = activeEyePositionIndex !== null ? resolvedLabels[activeEyePositionIndex] : null;
				const eyeNotice = eyeLabel
					? `✦ 觸發自動抽牌・牌眼 —「${eyeLabel}」自行跳出，可能是這次問題的核心`
					: null;
				return (
					<>
						<p className={styles.hint}>
							憑直覺從牌海中點選 {mainPositions.length} 張，依序放到亮起來的位置（
							{hasFeeling ? '感受牌與補助牌由系統代抽' : '補助牌由系統配'}）
						</p>
						<div ref={pickAreaRef}>
							<NextPosition spreadType={spreadType} labels={labels} picked={stage.picks.length} />
							<SpreadLayout
								spreadType={spreadType}
								labels={resolvedLabels}
								filled={stage.picks.length}
								compact
								pickOnly
								eyePositionIndex={stage.eyePositionIndex}
							/>
							<CardFan
								count={mainPositions.length}
								picks={stage.picks}
								onPick={pick}
								disabled={drawing}
								autoDrawingIndex={stage.jumpingCard}
								eyeNotice={eyeNotice}
							/>
						</div>
						{drawing && <p className={styles.hint}>抽牌中...</p>}
						{error && (
							<div className={styles.actions}>
								<p className="error-text">{error}</p>
								<button type="button" className="pill" onClick={() => void submitReading(stage.picks, stage.eyePositionIndex)}>
									重試
								</button>
								<button type="button" className="pill" onClick={() => setStage({ name: 'form' })}>
									回到表單
								</button>
							</div>
						)}
					</>
				);
			})()}

			{stage.name === 'revealing' && <RevealBoard reading={stage.reading} onDone={() => openResult(stage.reading)} />}
		</main>
	);
}
