'use client';

import { getCard, getSpread } from '@tarot/content';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { api, failureMessage, NETWORK_ERROR, type Reading } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useMe } from '@/lib/session';
import { AiConversation } from './AiConversation';
import styles from './MultiReadingPanel.module.css';

/** 最近幾筆可以一起勾（不在這個串裡的）。 */
const RECENT = 20;

type Candidate = Pick<Reading, 'id' | 'question' | 'createdAt' | 'spreadType' | 'cards' | 'threadId' | 'note'>;

/** 補充說明的上限（同後端） */
const NOTE_MAX = 500;

function summary(reading: Candidate) {
	const spread = getSpread(reading.spreadType);
	const cards = reading.cards.map((card) => `${getCard(card.cardId).nameCht}${card.isReversed ? '（逆）' : ''}`).join('、');
	return `${spread.name}・${cards}`;
}

/**
 * 多題解讀：勾選要一起看的題目、每題可以補充說明（選填，存在那筆紀錄上）、寫下這次一起看的用意（選填），
 * 送出後整串一起解讀（算 1 次 AI）。
 * 勾選的題目就是這個問題串的成員：本來在串裡、這次沒勾的會移出（紀錄本身留著）；還沒有串就開一個新的。
 */
export function MultiReadingPanel({ anchor, onClose }: { anchor: Pick<Reading, 'id' | 'threadId' | 'question'>; onClose?: () => void }) {
	const { ai } = useMe();
	const [thread, setThread] = useState<{ id: string; title: string; readings: Candidate[]; purpose: string | null } | null>(null);
	const [recent, setRecent] = useState<Candidate[] | null>(null);
	const [checked, setChecked] = useState<Set<string>>(new Set([anchor.id]));
	const [purpose, setPurpose] = useState<string | null>(null);
	/** 每題的補充說明（編輯中）；original 是讀進來時的值，送出時只存改過的 */
	const [notes, setNotes] = useState<Record<string, string>>({});
	const [originalNotes, setOriginalNotes] = useState<Record<string, string>>({});
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [started, setStarted] = useState<{ threadId: string; purpose: string } | null>(null);

	useEffect(() => {
		let cancelled = false;
		(async () => {
			try {
				const [threadRes, recentRes] = await Promise.all([
					anchor.threadId ? api.threads[':id'].$get({ param: { id: anchor.threadId } }) : null,
					api.readings.$get({ query: { pageSize: String(RECENT) } })
				]);
				if (cancelled) return;
				let members: Candidate[] = [];
				let title = anchor.question ?? '';
				let lastPurpose: string | null = null;
				if (threadRes?.ok) {
					const detail = await threadRes.json();
					members = detail.readings;
					title = detail.title;
					lastPurpose = detail.analysis?.purpose ?? null;
					setThread({ id: detail.id, title: detail.title, readings: detail.readings, purpose: lastPurpose });
				}
				if (!recentRes.ok) return setError(await failureMessage(recentRes));
				const memberIds = new Set(members.map((reading) => reading.id));
				const others = (await recentRes.json()).items.filter((reading) => !memberIds.has(reading.id));
				setRecent(others);
				const loaded = Object.fromEntries([...members, ...others].map((reading) => [reading.id, reading.note ?? '']));
				setNotes(loaded);
				setOriginalNotes(loaded);
				// 預設勾好同一串的全部題目；用意預先帶入上一次的，沒有就用串名或這題的問題
				setChecked(new Set([anchor.id, ...memberIds]));
				setPurpose(lastPurpose ?? (title ? `把這幾題放在一起看：${title}` : ''));
			} catch {
				if (!cancelled) setError(NETWORK_ERROR);
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [anchor.id, anchor.threadId, anchor.question]);

	function setNote(id: string, note: string) {
		setNotes((current) => ({ ...current, [id]: note }));
	}

	function toggle(id: string) {
		setChecked((current) => {
			const next = new Set(current);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});
	}

	async function submit(event: FormEvent) {
		event.preventDefault();
		setBusy(true);
		setError(null);
		const readingIds = [...checked];
		try {
			// 先存改過的補充說明（只存勾選的；沒勾的改了也不送）
			const changed = readingIds.filter((id) => (notes[id] ?? '').trim() !== (originalNotes[id] ?? '').trim());
			const saved = await Promise.all(
				changed.map((id) => api.readings[':id'].$patch({ param: { id }, json: { note: notes[id]?.trim() || null } }))
			);
			const failed = saved.find((res) => !res.ok);
			if (failed) {
				setError(await failureMessage(failed));
				return;
			}
			let threadId = thread?.id;
			const res = threadId
				? await api.threads[':id'].members.$put({ param: { id: threadId }, json: { readingIds } })
				: await api.threads.$post({ json: { readingIds } });
			if (!res.ok) {
				setError(await failureMessage(res));
				return;
			}
			threadId ??= (await res.json()).id;
			setStarted({ threadId, purpose: purpose?.trim() ?? '' });
		} catch {
			setError(NETWORK_ERROR);
		} finally {
			setBusy(false);
		}
	}

	if (!ai) return null;

	if (started) {
		return (
			<div className={styles.panel}>
				<AiConversation
					initialText={null}
					autoStart
					startUrl={`/api/threads/${started.threadId}/analyze`}
					startBody={{ purpose: started.purpose }}
					messagesUrl={`/api/threads/${started.threadId}/messages`}
					title="多題解讀"
					subtitle={started.purpose || null}
					startLabel="多題解讀"
					startHint=""
					askPlaceholder="對這幾題合起來的解讀還有疑問？繼續問"
				/>
				<p className={styles.link}>
					<Link href={`/threads/${started.threadId}`}>到問題串看時間軸 →</Link>
				</p>
			</div>
		);
	}

	const members = thread?.readings ?? [];
	const removed = members.filter((reading) => !checked.has(reading.id));
	const movedIn = (recent ?? []).filter((reading) => checked.has(reading.id) && reading.threadId && reading.threadId !== thread?.id);

	return (
		<form className={styles.panel} onSubmit={submit} aria-label="多題解讀">
			<h3 className={styles.title}>多題解讀</h3>
			<p className="mono-note">勾選要一起看的題目（至少兩題），AI 會依時間順序把它們合起來解讀。算 1 次 AI。</p>

			{!recent ? (
				!error && <p className="mono-note">讀取中…</p>
			) : (
				<>
					{members.length > 0 && (
						<Group
							title={`這個問題串：${thread!.title}`}
							items={members}
							checked={checked}
							onToggle={toggle}
							notes={notes}
							onNote={setNote}
						/>
					)}
					<Group title="最近的紀錄" items={recent} checked={checked} onToggle={toggle} notes={notes} onNote={setNote} />
					<p className="mono-note">勾選的題目底下可以補充說明（例如價格、用途、目前的狀況），寫得越具體，AI 越能扣著你的情況解讀。</p>

					<label className={styles.label} htmlFor="purpose">
						這次一起看的用意（選填）
					</label>
					<textarea
						id="purpose"
						rows={2}
						maxLength={300}
						placeholder="例如：三款耳機哪個最適合我？／把這幾題整合成一個方向"
						value={purpose ?? ''}
						onChange={(event) => setPurpose(event.target.value)}
					/>
					<p className="mono-note">寫了，AI 會照這個用意決定是逐一比較、還是整合成一個答案；空著就照一般的整串分析。</p>

					{removed.length > 0 && (
						<p className={styles.warn}>沒勾的會移出這個問題串（紀錄本身留著）：{removed.map((reading) => reading.question || '（沒寫問題）').join('、')}</p>
					)}
					{movedIn.length > 0 && <p className={styles.warn}>有 {movedIn.length} 題原本在別的問題串，會搬到這個串來。</p>}

					<div className={styles.actions}>
						<button type="submit" className="pill" disabled={busy || checked.size < 2}>
							{busy ? '準備中…' : `解讀這 ${checked.size} 題`}
						</button>
						{onClose && (
							<button type="button" className="pill" onClick={onClose} disabled={busy}>
								取消
							</button>
						)}
					</div>
				</>
			)}
			{error && <p className="error-text">{error}</p>}
		</form>
	);
}

function Group({
	title,
	items,
	checked,
	onToggle,
	notes,
	onNote
}: {
	title: string;
	items: Candidate[];
	checked: Set<string>;
	onToggle: (id: string) => void;
	notes: Record<string, string>;
	onNote: (id: string, note: string) => void;
}) {
	if (items.length === 0) return null;
	return (
		<fieldset className={styles.group}>
			<legend className="mono-note">{title}</legend>
			{items.map((reading) => (
				<div key={reading.id} className={styles.entry}>
					<label className={styles.item}>
						<input type="checkbox" checked={checked.has(reading.id)} onChange={() => onToggle(reading.id)} />
						<span>
							<span className={styles.question}>{reading.question || '（沒寫問題）'}</span>
							<span className="mono-note">
								{formatDateTime(reading.createdAt)}・{summary(reading)}
							</span>
						</span>
					</label>
					{checked.has(reading.id) && (
						<textarea
							className={styles.note}
							rows={2}
							maxLength={NOTE_MAX}
							aria-label={`補充說明：${reading.question || '（沒寫問題）'}`}
							placeholder="補充說明（選填）：目前的狀況、考量的條件、最在意什麼"
							value={notes[reading.id] ?? ''}
							onChange={(event) => onNote(reading.id, event.target.value)}
						/>
					)}
				</div>
			))}
		</fieldset>
	);
}
