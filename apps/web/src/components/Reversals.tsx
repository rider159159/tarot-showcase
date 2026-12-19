'use client';

import { useEffect, useId, useState } from 'react';
import styles from './Reversals.module.css';

// 逆位開關（抽牌流程規劃（未公開）「逆位」；GLOSSARY.md「逆位」：一次占卜用不用逆位由問卜者決定）。
// 預設開（本來就是隨機正逆位）。偏好記在這台裝置的瀏覽器，訪客也能用；快速模式、模擬抽牌、先列好題目吃的都是這一個。
const REVERSALS_KEY = 'tarot:reversals';

/** 上次選的：只有關掉過才是 false。只能在瀏覽器裡呼叫（effect、事件裡）。 */
export function loadReversals(): boolean {
	try {
		return localStorage.getItem(REVERSALS_KEY) !== 'off';
	} catch {
		return true;
	}
}

function saveReversals(on: boolean) {
	try {
		localStorage.setItem(REVERSALS_KEY, on ? 'on' : 'off');
	} catch {
		// 存不了就只是下次回到預設（用逆位）
	}
}

/** 抽牌表單用的開關狀態：先用預設（開）畫出來，掛上之後再換成上次選的；改了就記住。 */
export function useReversalsPreference() {
	const [on, setOn] = useState(true);

	// localStorage 只在瀏覽器讀得到。只在「關掉過」時才改：預設本來就是開
	useEffect(() => {
		if (!loadReversals()) setOn(false);
	}, []);

	const set = (next: boolean) => {
		setOn(next);
		saveReversals(next);
	};
	return [on, set] as const;
}

/** 抽牌表單上的「使用逆位」。說明放在 label 外面、用 aria-describedby 接上，checkbox 的名字才會只有「使用逆位」。 */
export function ReversalToggle({
	checked,
	onChange,
	disabled
}: {
	checked: boolean;
	onChange: (checked: boolean) => void;
	disabled?: boolean;
}) {
	const hintId = useId();
	return (
		<div className={styles.toggle}>
			<label className={styles.label}>
				<input
					type="checkbox"
					checked={checked}
					disabled={disabled}
					aria-describedby={hintId}
					onChange={(event) => onChange(event.target.checked)}
				/>
				使用逆位
			</label>
			<p id={hintId} className={styles.hint}>
				關掉的話，每張牌都是正位
			</p>
		</div>
	);
}

/**
 * 結果、歷史、問題串裡那一筆沒用逆位時的一行小字。
 * 只有明確是 false 才顯示：舊後端的回應沒有這個欄位（undefined），那時候一定有用逆位。
 */
export function NoReversalsNote({ useReversals }: { useReversals?: boolean }) {
	if (useReversals !== false) return null;
	return <p className={styles.note}>這次沒有用逆位，每張牌都是正位。</p>;
}
