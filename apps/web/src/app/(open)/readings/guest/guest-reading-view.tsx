'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { CopyReadingButton } from '@/components/CopyReadingButton';
import { ReadingDisplay } from '@/components/ReadingDisplay';
import { api, failureMessage, NETWORK_ERROR } from '@/lib/api';
import { newQuestionHref } from '@/lib/draw-links';
import { GUEST_CLAIM_PATH, parseGuestReading, readGuestReadingRaw, saveGuestReading } from '@/lib/guest-reading';
import { rememberReading } from '@/lib/just-drawn';
import { loginHref } from '@/lib/return-to';
import { useVisitor } from '@/lib/session';
import styles from './guest-reading-view.module.css';

// sessionStorage 不會自己通知變動；這一頁也只需要掛上那一刻的值
const subscribeNever = () => () => {};

interface Features {
	ai: boolean;
	aiDailyLimit: number;
}

/**
 * 訪客（沒登入）那一次的結果（/readings/guest）。牌是在瀏覽器裡抽的，結果只放在這個分頁（lib/guest-reading.ts），
 * 這一頁不會把問題跟牌送到後端 —— 除了一種情況：按了「登入看 AI 解讀」（或登入後按「存成紀錄」），
 * 這一次才由瀏覽器傳上去存成紀錄，然後換到那筆紀錄的頁面（docs/adr/0001-guest-draws-stay-in-browser.md）。
 */
export function GuestReadingView() {
	const router = useRouter();
	const me = useVisitor();
	const wantsClaim = useSearchParams().get('claim') === '1';
	// 伺服器端跟剛接上的那一下讀不到 sessionStorage：先不畫內容，免得閃一下「這裡沒有抽牌結果」
	const ready = useSyncExternalStore(
		subscribeNever,
		() => true,
		() => false
	);
	const raw = useSyncExternalStore(subscribeNever, readGuestReadingRaw, () => null);
	const reading = useMemo(() => parseGuestReading(raw), [raw]);
	const [features, setFeatures] = useState<Features | null>(null);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	// 存成紀錄只能送一次：登入回來自動送的那一下，不能因為元件重畫又送出第二筆
	const sent = useRef(false);

	// 登入之後有沒有 AI 可以用（沒設定的環境就不提 AI）。問不到就當沒有
	useEffect(() => {
		let cancelled = false;
		(async () => {
			try {
				const res = await api.features.$get();
				if (!cancelled && res.ok) setFeatures(await res.json());
			} catch {
				// 問不到：不放「登入看 AI 解讀」，其他照常
			}
		})();
		return () => {
			cancelled = true;
		};
	}, []);

	/** 把這一次傳上去存成紀錄（要登入）。存好就換到那筆紀錄的頁面，那裡可以直接按 AI 解讀。 */
	async function saveAsRecord() {
		if (!reading || sent.current) return;
		sent.current = true;
		setSaving(true);
		setError(null);
		try {
			const res = await api.readings.guest.$post({
				json: {
					spreadType: reading.spreadType,
					question: reading.question,
					// 舊版存的沒有這個欄位：照有用逆位算（跟後端的預設一樣）
					useReversals: reading.useReversals !== false,
					cards: reading.cards.map(({ positionIndex, cardId, isReversed, support, label, isEye }) => ({
						positionIndex,
						cardId,
						isReversed,
						support,
						label,
						...(isEye ? { isEye: true } : {})
					}))
				}
			});
			if (res.status === 201) {
				const saved = await res.json();
				saveGuestReading(null);
				rememberReading(saved);
				// 保持「存成紀錄中」直到換頁
				router.replace(`/readings/${saved.id}`);
				return;
			}
			setError(await failureMessage(res));
		} catch {
			setError(NETWORK_ERROR);
		}
		sent.current = false;
		setSaving(false);
	}

	// 按了「登入看 AI 解讀」、登入回來（網址帶 ?claim=1）：不用再按一次，直接存
	const signedIn = me !== null && me !== undefined;
	const hasReading = reading !== null;
	useEffect(() => {
		if (wantsClaim && signedIn && hasReading) void saveAsRecord();
		// 只看這三個條件：saveAsRecord 每次 render 都是新的函式，不放進依賴（重複送由 sent 擋）
	}, [wantsClaim, signedIn, hasReading]);

	if (!ready) {
		return (
			<main className="page">
				<h1 className="page-title">塔羅占卜</h1>
			</main>
		);
	}

	if (saving) {
		return (
			<main className="page">
				<h1 className="page-title">塔羅占卜</h1>
				<p className={`mono-note ${styles.missing}`} role="status">
					正在把這一次存成紀錄…
				</p>
			</main>
		);
	}

	if (!reading) {
		return (
			<main className="page">
				<h1 className="page-title">塔羅占卜</h1>
				<div className={styles.missing}>
					<p>這裡沒有抽牌結果。</p>
					<p className="mono-note">沒登入時抽的牌只留在抽牌的那個分頁裡，關掉分頁、或已經存成紀錄，這裡就沒有了。</p>
					<div className={styles.actions}>
						<Link href="/" className="pill">
							前往抽牌
						</Link>
					</div>
				</div>
			</main>
		);
	}

	return (
		<main className="page">
			<h1 className="page-title">塔羅占卜</h1>
			<p className={styles.note}>
				這是沒登入抽的牌：問題跟牌都沒有上傳，也沒有存成紀錄，只留在這個分頁裡，關掉就沒有了。
			</p>
			<ReadingDisplay reading={reading} guide={{ ai: false }} />

			{/* 訪客的那一次要帶進帳號，只有這一個入口，而且要本人按（ADR 0001）。還沒問到登入狀態、功能開關之前先不畫 */}
			{me !== undefined && features && (signedIn || features.ai) && (
				<section className={styles.claim} aria-label="把這一次存成紀錄">
					{signedIn ? (
						<>
							<p>
								你已經登入了。把這一次存成紀錄，之後在歷史紀錄找得到
								{features.ai && '，也可以接著按 AI 解讀'}。
							</p>
							<button type="button" className="pill" onClick={() => void saveAsRecord()}>
								存成紀錄
							</button>
						</>
					) : (
						<>
							<p>
								想看 AI 怎麼解讀這幾張牌？登入之後，這一次的問題跟牌會存成你的一筆紀錄，接著就能按「AI 解讀」（一天 {features.aiDailyLimit}{' '}
								次）。不登入的話，什麼都不會上傳。
							</p>
							<Link href={loginHref(GUEST_CLAIM_PATH)} className="pill">
								登入看 AI 解讀
							</Link>
						</>
					)}
					{error && <p className="error-text">{error}</p>}
				</section>
			)}

			<div className={styles.actions}>
				<CopyReadingButton reading={reading} />
				<Link href={newQuestionHref(reading.spreadType)} className="pill">
					問新的問題
				</Link>
			</div>
		</main>
	);
}
