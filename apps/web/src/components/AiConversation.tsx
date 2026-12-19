'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { failureMessage, NETWORK_ERROR } from '@/lib/api';
import { useMe, useRefreshMe } from '@/lib/session';
import { postStream } from '@/lib/sse';
import styles from './AiPanel.module.css';
import { AiText } from './AiText';

/** 畫面上的一則對話。pending＝AI 還在寫 */
type ChatItem = { key: string; role: 'user' | 'assistant'; content: string; pending?: boolean };

export interface AiConversationProps {
	/** 已經有的 AI 文字（單筆解讀或整串分析）；null＝還沒有 */
	initialText: string | null;
	/** 產生（或重新產生）主文的 SSE 端點 */
	startUrl: string;
	/** 追問紀錄（GET 列表、POST 追問）的端點 */
	messagesUrl: string;
	title: string;
	startLabel: string;
	startHint: string;
	askPlaceholder: string;
	/** 主文過期了（例如問題串的成員變了）：顯示提示與「重新產生」按鈕 */
	stale?: boolean;
	staleHint?: string;
	restartLabel?: string;
	/** 開始時一起送的 JSON（多題解讀的用意） */
	startBody?: unknown;
	/** 一出現就開始（多題解讀：使用者已經在前一步按過確認） */
	autoStart?: boolean;
	/** 主文上面的一行說明（例如這次一起看的用意） */
	subtitle?: string | null;
	onDone?: (text: string) => void;
}

/**
 * AI 主文＋追問的共用區塊（單筆紀錄的 AI 解讀、問題串的整串分析）。
 * 還沒有主文就給開始按鈕；有了就顯示全文，底下可以追問。過期時可以重新產生，追問從空白開始。
 */
export function AiConversation(props: AiConversationProps) {
	const { startUrl, messagesUrl, onDone, startBody, autoStart } = props;
	const [text, setText] = useState(props.initialText);
	const [stale, setStale] = useState(props.stale ?? false);
	const [chat, setChat] = useState<ChatItem[]>([]);
	const [draft, setDraft] = useState('');
	const [working, setWorking] = useState<'start' | 'ask' | null>(null);
	const [error, setError] = useState<string | null>(null);
	const nextKey = useRef(0);
	const { aiUsage } = useMe();
	const refreshMe = useRefreshMe();

	// 有主文就載入之前的追問（正在寫主文的時候不用；重新產生完會再載一次）
	const hasText = text !== null && working !== 'start';
	useEffect(() => {
		if (!hasText) return;
		let cancelled = false;
		(async () => {
			try {
				const res = await fetch(messagesUrl);
				if (cancelled) return;
				if (res.ok) {
					const { items } = (await res.json()) as { items: { id: string; role: ChatItem['role']; content: string }[] };
					setChat(items.map((item) => ({ key: item.id, role: item.role, content: item.content })));
				} else {
					setError(await failureMessage(res));
				}
			} catch {
				if (!cancelled) setError(NETWORK_ERROR);
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [messagesUrl, hasText]);

	async function start() {
		const previous = text;
		setWorking('start');
		setError(null);
		setText('');
		setChat([]);
		const result = await postStream(startUrl, startBody, { onText: setText });
		refreshMe();
		if (result.ok) {
			setText(result.text);
			setStale(false);
			onDone?.(result.text);
		} else {
			setText(previous);
			setError(result.message);
		}
		setWorking(null);
	}

	// 自動開始只做一次（開發模式的 StrictMode 會跑兩次 effect，用 ref 擋）
	const autoStarted = useRef(false);
	useEffect(() => {
		if (!autoStart || autoStarted.current) return;
		autoStarted.current = true;
		void start();
	}, [autoStart]);

	/**
	 * 送出追問。retry＝重試最後那一則沒得到回答的問題：畫面上已經有它了，只補一格等回答的位置；
	 * 後端看到 retry 就不會把同一個問題再存一次（apps/api/src/ai/follow-up.ts）。
	 */
	async function send(content: string, retry = false) {
		const questionKey = `local-${nextKey.current++}`;
		const answerKey = `local-${nextKey.current++}`;
		setWorking('ask');
		setError(null);
		setChat((items) => [
			...items,
			...(retry ? [] : [{ key: questionKey, role: 'user' as const, content }]),
			{ key: answerKey, role: 'assistant', content: '', pending: true }
		]);

		const updateAnswer = (answer: string, pending: boolean) =>
			setChat((items) => items.map((item) => (item.key === answerKey ? { ...item, content: answer, pending } : item)));

		const result = await postStream(messagesUrl, retry ? { content, retry: true } : { content }, {
			onText: (answer) => updateAnswer(answer, true)
		});
		refreshMe();
		if (result.ok) {
			updateAnswer(result.text, false);
		} else {
			// 問題留在畫面上（後端多半也存了），底下會出現「重試」；沒寫出來的回答拿掉
			setChat((items) => items.filter((item) => item.key !== answerKey));
			setError(result.message);
		}
		setWorking(null);
	}

	function ask(event: FormEvent) {
		event.preventDefault();
		const content = draft.trim();
		if (!content) return;
		setDraft('');
		void send(content);
	}

	// 最後一則是自己的問題、底下沒有回答：AI 剛剛失敗，或上次失敗後重新整理回來。可以直接重試，不用把同一句話再打一遍
	const last = chat.at(-1);
	const unanswered = working === null && last?.role === 'user' ? last : null;

	return (
		<section className={styles.panel} aria-label={props.title}>
			{text === null ? (
				<div className={styles.start}>
					<button type="button" className="pill" onClick={start} disabled={working !== null}>
						{props.startLabel}
					</button>
					<p className="mono-note">{props.startHint}</p>
				</div>
			) : (
				<>
					<h3 className={styles.title}>{props.title}</h3>
					{props.subtitle && <p className={`mono-note ${styles.subtitle}`}>用意：{props.subtitle}</p>}
					{stale && working !== 'start' && (
						<div className={styles.stale}>
							<p className="mono-note">{props.staleHint}</p>
							<button type="button" className="pill" onClick={start} disabled={working !== null}>
								{props.restartLabel}
							</button>
						</div>
					)}
					<AiText text={text} cursor={working === 'start' && text ? <span className={styles.cursor} aria-hidden /> : null} />
					{text === '' && <p className="mono-note">AI 正在看牌…</p>}

					{chat.length > 0 && (
						<ol className={styles.chat}>
							{chat.map((item) => (
								<li key={item.key} className={item.role === 'user' ? styles.question : styles.answer}>
									<span className={`mono-note ${styles.who}`}>{item.role === 'user' ? '你' : 'AI'}</span>
									{item.role === 'user' ? (
										<p className={`${styles.text} ${styles.plain}`}>{item.content}</p>
									) : item.content ? (
										<AiText
											text={item.content}
											cursor={item.pending ? <span className={styles.cursor} aria-hidden /> : null}
										/>
									) : (
										<p className={styles.text}>{item.pending && '思考中…'}</p>
									)}
								</li>
							))}
						</ol>
					)}

					{unanswered && (
						<div className={styles.retry}>
							<p className="mono-note">這一則還沒有得到回答。</p>
							<button type="button" className="pill" onClick={() => void send(unanswered.content, true)}>
								重試
							</button>
						</div>
					)}

					{working !== 'start' && (
						<form className={styles.ask} onSubmit={ask}>
							<textarea
								rows={2}
								maxLength={1000}
								aria-label="追問"
								placeholder={props.askPlaceholder}
								value={draft}
								onChange={(event) => setDraft(event.target.value)}
								disabled={working !== null}
							/>
							<button type="submit" className="pill" disabled={working !== null || !draft.trim()}>
								{working === 'ask' ? '回覆中…' : '追問'}
							</button>
						</form>
					)}
				</>
			)}
			{error && <p className={`error-text ${styles.error}`}>{error}</p>}
			{aiUsage.limit !== null && (
				<p className={`mono-note ${styles.usage}`}>
					今天已用 {aiUsage.used}／{aiUsage.limit} 次 AI（每次解讀、每則追問的回答都算一次，台北時間午夜歸零）
				</p>
			)}
		</section>
	);
}
