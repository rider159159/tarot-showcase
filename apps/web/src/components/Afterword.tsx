'use client';

import { useId, useState, type FormEvent } from 'react';
import { api, failureMessage, NETWORK_ERROR, type Reading } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import styles from './Afterword.module.css';

/** 後記的字數上限，跟後端（apps/api/src/readings/routes.ts 的 AFTERWORD_MAX）同一個數字 */
const AFTERWORD_MAX = 1000;

type AfterwordFields = Pick<Reading, 'id' | 'afterword' | 'afterwordUpdatedAt'>;

/**
 * 後記（GLOSSARY.md「後記」）：問卜者事後在一筆紀錄上補寫的「後來怎麼樣」，隨時可以改；清空再儲存＝刪掉。
 * 歷史紀錄展開的那一筆、問題串的每一筆、單筆紀錄的頁面（/readings/<id>）用。剛抽完換到那一頁的時候不放：「後來怎麼樣」要過一陣子才有。
 * compact：問題串的時間軸用，沒寫後記時只放一顆小按鈕（每一筆都放提示太擠）。
 *
 * 不用 article、清單、aria-expanded：e2e 用這些數歷史紀錄有幾筆、時間軸有幾步、找展開的按鈕。
 */
export function Afterword({
	reading,
	onSaved,
	compact = false
}: {
	reading: AfterwordFields;
	/** 存好之後，後端回的整筆紀錄 */
	onSaved: (saved: AfterwordFields) => void;
	compact?: boolean;
}) {
	// 部署時新前端可能先打到舊後端，回的紀錄沒有這個欄位：當成沒寫
	const afterword = reading.afterword ?? null;
	const [editing, setEditing] = useState(false);
	const [draft, setDraft] = useState('');
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const inputId = useId();
	const hintId = useId();

	function startEditing() {
		setDraft(afterword ?? '');
		setError(null);
		setEditing(true);
	}

	async function save(event: FormEvent) {
		event.preventDefault();
		setSaving(true);
		setError(null);
		try {
			const res = await api.readings[':id'].afterword.$put({
				param: { id: reading.id },
				json: { afterword: draft.trim() || null }
			});
			if (res.ok) {
				onSaved(await res.json());
				setEditing(false);
			} else {
				// 存不進去（例如部署到一半打到還沒有這支 API 的舊後端）：輸入框留著，寫好的字不會不見
				setError(await failureMessage(res));
			}
		} catch {
			setError(NETWORK_ERROR);
		} finally {
			setSaving(false);
		}
	}

	if (editing) {
		const length = draft.trim().length;
		return (
			<form className={styles.afterword} onSubmit={save}>
				<label htmlFor={inputId} className={styles.title}>
					後記
				</label>
				<textarea
					id={inputId}
					className={styles.input}
					rows={4}
					maxLength={AFTERWORD_MAX}
					aria-describedby={hintId}
					placeholder="事情後來怎麼樣了？例如：三個月後真的換了工作，新主管人不錯"
					value={draft}
					onChange={(event) => setDraft(event.target.value)}
					disabled={saving}
				/>
				<p id={hintId} className={`mono-note ${styles.hint}`}>
					{length}／{AFTERWORD_MAX} 字。之後隨時可以改；清空再儲存，就會刪掉這則後記。
				</p>
				<div className={styles.actions}>
					<button type="submit" className={`pill ${styles.small}`} disabled={saving}>
						{saving ? '儲存中…' : '儲存後記'}
					</button>
					<button type="button" className={`pill ${styles.small}`} onClick={() => setEditing(false)} disabled={saving}>
						取消
					</button>
				</div>
				{error && <p className={`error-text ${styles.error}`}>{error}</p>}
			</form>
		);
	}

	if (afterword) {
		return (
			<div className={styles.afterword}>
				<p className={styles.heading}>
					<strong className={styles.title}>後記</strong>
					{reading.afterwordUpdatedAt && (
						<span className="mono-note">{formatDateTime(reading.afterwordUpdatedAt)} 更新</span>
					)}
				</p>
				<p className={styles.text}>{afterword}</p>
				<div className={styles.actions}>
					<button type="button" className={`pill ${styles.small}`} onClick={startEditing}>
						修改後記
					</button>
				</div>
			</div>
		);
	}

	return (
		<div className={compact ? `${styles.afterword} ${styles.compact}` : styles.afterword}>
			{!compact && <p className="mono-note">事情後來怎麼樣了？可以補寫在後記，之後隨時能改。</p>}
			<div className={styles.actions}>
				<button type="button" className={`pill ${styles.small}`} onClick={startEditing}>
					寫後記
				</button>
			</div>
		</div>
	);
}
