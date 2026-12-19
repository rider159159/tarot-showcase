'use client';

import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import styles from './DrawRitual.module.css';

// 按過一次「跳過」就記住，之後不再出現靜心；抽牌表單最下面的小連結可以再打開（抽牌流程規劃（未公開）「抽牌方式」）
const SKIP_CALM_KEY = 'tarot:skip-calm';

const CALM_MS = 3000;
// 系統設定「減少動態效果」：靜心快速帶過，不播呼吸圈
const CALM_REDUCED_MS = 300;
// 洗牌動畫約 1.5 秒；進下一步只靠這個計時器，不等 animationend（動畫出問題也不會卡住）
const SHUFFLE_MS = 1500;
const SHUFFLE_CARDS = 6;

/** 這台裝置的瀏覽器有沒有按過「跳過」靜心。只能在瀏覽器裡呼叫（effect、事件裡）。 */
export function loadSkipCalm() {
	try {
		return localStorage.getItem(SKIP_CALM_KEY) === '1';
	} catch {
		return false;
	}
}

function saveSkipCalm() {
	try {
		localStorage.setItem(SKIP_CALM_KEY, '1');
	} catch {
		// 存不了就只是下次還會看到靜心
	}
}

/** 抽牌表單上「重新開啟抽牌前的靜心」：忘掉按過的跳過 */
export function clearSkipCalm() {
	try {
		localStorage.removeItem(SKIP_CALM_KEY);
	} catch {
		// 拿不掉就只是靜心還是不會出現
	}
}

function prefersReducedMotion() {
	try {
		return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	} catch {
		return false;
	}
}

type Phase = 'calm' | 'shuffle' | 'shuffling';

/** 洗牌時每張牌背往哪邊錯開、轉多少：左右交錯，越上面的錯得越開 */
function shuffleStyle(i: number) {
	const side = i % 2 === 0 ? -1 : 1;
	return {
		'--dx': `${side * (28 + i * 6)}px`,
		'--dy': `${(i - (SHUFFLE_CARDS - 1) / 2) * 3}px`,
		'--rot': `${side * (6 + i * 2)}deg`,
		'--i': i
	} as CSSProperties;
}

/**
 * 模擬抽牌選牌之前的儀式：靜心 → 自己按「洗牌」→ 交給 onDone（進牌海）。快速模式不會用到這個。
 * - 靜心：約 3 秒的呼吸圈，時間到自動進洗牌；按「跳過」會記住，之後直接從洗牌開始
 * - 洗牌：按了播約 1.5 秒的動畫，時間到就往下走
 * - 減少動態效果：靜心 0.3 秒帶過、洗牌不播動畫（按了直接進牌海）。跟「跳過靜心」的記憶各自生效
 * 只包畫面，不碰抽牌的資料：選牌、送出都還是在呼叫端。
 */
export function DrawRitual({ question, onDone }: { question: string; onDone: () => void }) {
	// 這個元件只在按下抽牌之後才掛上（伺服器端不會畫到），可以直接讀 localStorage 與系統設定
	const [phase, setPhase] = useState<Phase>(() => (loadSkipCalm() ? 'shuffle' : 'calm'));
	const [reduced] = useState(prefersReducedMotion);
	// 提示文字掛上之後才填：aria-live 區塊跟內容同時出現的話，有些報讀軟體不會念
	const [ready, setReady] = useState(false);
	const sectionRef = useRef<HTMLElement>(null);
	const noteId = useId();
	// 呼叫端每次 render 都給新的函式也沒關係：計時器不會因此重來
	const done = useRef(onDone);
	done.current = onDone;

	useEffect(() => {
		setReady(true);
		// 抽牌鈕不見了，焦點移到這一區：用鍵盤的人按 Tab 就到「跳過」或「洗牌」
		// （一開始就是洗牌的話，洗牌鈕自己會對焦）。只在掛上時做一次，所以不看之後的 phase
		if (phase === 'calm') sectionRef.current?.focus();
	}, []);

	useEffect(() => {
		if (phase === 'calm') {
			const timer = setTimeout(() => setPhase('shuffle'), reduced ? CALM_REDUCED_MS : CALM_MS);
			return () => clearTimeout(timer);
		}
		if (phase === 'shuffling') {
			const timer = setTimeout(() => done.current(), SHUFFLE_MS);
			return () => clearTimeout(timer);
		}
	}, [phase, reduced]);

	function skipCalm() {
		saveSkipCalm();
		setPhase('shuffle');
	}

	function shuffle() {
		if (reduced) done.current();
		else setPhase('shuffling');
	}

	const message = phase === 'calm' ? '深呼吸，心裡想著你的問題' : phase === 'shuffle' ? '準備好了，就按「洗牌」' : '洗牌中…';

	return (
		<section ref={sectionRef} className={styles.ritual} tabIndex={-1} aria-label="抽牌前的準備">
			<div className={styles.stage} aria-hidden>
				{phase === 'calm' ? (
					<div className={reduced ? styles.circle : `${styles.circle} ${styles.breathing}`} />
				) : (
					<div className={phase === 'shuffling' ? `${styles.deck} ${styles.shuffling}` : styles.deck}>
						{Array.from({ length: SHUFFLE_CARDS }, (_, i) => (
							<img key={i} src="/cards/card-back.svg" alt="" style={shuffleStyle(i)} />
						))}
					</div>
				)}
			</div>
			<p className={styles.message} aria-live="polite">
				{ready ? message : ''}
			</p>
			{phase === 'calm' && question && <p className={styles.question}>「{question}」</p>}
			{/* 跳過、洗牌是兩顆不同的按鈕（不同的 key）：連按兩下「跳過」不會按到「洗牌」，洗牌鈕出現時才會自動對焦 */}
			{phase === 'calm' ? (
				<div key="calm" className={styles.skipRow}>
					<span id={noteId} className={styles.skipNote}>
						按過一次，之後就不再出現
					</span>
					<button type="button" className={`pill ${styles.skip}`} aria-describedby={noteId} onClick={skipCalm}>
						跳過
					</button>
				</div>
			) : (
				<div key="shuffle" className={styles.shuffleRow}>
					<button
						type="button"
						className={`pill ${styles.shuffleButton}`}
						autoFocus
						disabled={phase === 'shuffling'}
						onClick={shuffle}
					>
						洗牌
					</button>
				</div>
			)}
		</section>
	);
}
