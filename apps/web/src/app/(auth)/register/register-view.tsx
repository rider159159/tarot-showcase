'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { authClient, authErrorMessage } from '@/lib/auth-client';
import { loginHref, safeReturnTo } from '@/lib/return-to';
import styles from '../auth.module.css';
import { GoogleButton } from '../google-button';
import { useRedirectIfSignedIn } from '../use-redirect-if-signed-in';

const MIN_PASSWORD = 8;
const MAX_DISPLAY_NAME = 50;

/** 註冊（照舊站的欄位與檢查）。第一版不寄驗證信，註冊完直接是登入狀態（票 06）。 */
export function RegisterView() {
	const router = useRouter();
	const returnTo = safeReturnTo(useSearchParams().get('returnTo'));
	useRedirectIfSignedIn(returnTo);

	const [displayName, setDisplayName] = useState('');
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [confirmPassword, setConfirmPassword] = useState('');
	const [submitting, setSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const passwordTooShort = password.length > 0 && password.length < MIN_PASSWORD;
	const mismatch = confirmPassword.length > 0 && password !== confirmPassword;

	async function submit(event: FormEvent) {
		event.preventDefault();
		const name = displayName.trim();
		if (!name) return setError('請輸入顯示名稱');
		if (name.length > MAX_DISPLAY_NAME) return setError(`顯示名稱不能超過 ${MAX_DISPLAY_NAME} 個字元`);
		if (passwordTooShort || mismatch) return;

		setSubmitting(true);
		setError(null);
		try {
			const result = await authClient.signUp.email({ name, email: email.trim(), password });
			if (result.error) {
				setError(authErrorMessage(result.error, '註冊失敗，請稍後再試'));
				setSubmitting(false);
				return;
			}
			router.replace(returnTo);
		} catch {
			setError('連不上伺服器，請稍後再試');
			setSubmitting(false);
		}
	}

	return (
		<main className={styles.main}>
			<div className={styles.card}>
				<h1 className={styles.title}>註冊</h1>
				<form className={styles.form} onSubmit={submit}>
					<label>
						顯示名稱
						<input
							type="text"
							autoComplete="nickname"
							required
							maxLength={MAX_DISPLAY_NAME}
							value={displayName}
							onChange={(event) => setDisplayName(event.target.value)}
							disabled={submitting}
						/>
					</label>
					<label>
						電子郵件
						<input
							type="email"
							autoComplete="email"
							required
							value={email}
							onChange={(event) => setEmail(event.target.value)}
							disabled={submitting}
						/>
					</label>
					<label>
						密碼
						<input
							type="password"
							autoComplete="new-password"
							required
							minLength={MIN_PASSWORD}
							value={password}
							onChange={(event) => setPassword(event.target.value)}
							disabled={submitting}
						/>
						{passwordTooShort && <span className={styles.hint}>密碼至少需要 {MIN_PASSWORD} 個字元</span>}
					</label>
					<label>
						確認密碼
						<input
							type="password"
							autoComplete="new-password"
							required
							minLength={MIN_PASSWORD}
							value={confirmPassword}
							onChange={(event) => setConfirmPassword(event.target.value)}
							disabled={submitting}
						/>
						{mismatch && <span className={styles.hint}>兩次輸入的密碼不一致</span>}
					</label>
					{error && <p className={styles.error}>{error}</p>}
					<button
						type="submit"
						className={`pill ${styles.submit}`}
						disabled={submitting || passwordTooShort || mismatch}
					>
						{submitting ? '註冊中...' : '註冊'}
					</button>
				</form>
				<GoogleButton returnTo={returnTo} />
				<p className={styles.link}>
					已有帳號？<Link href={loginHref(returnTo)}>登入</Link>
				</p>
			</div>
		</main>
	);
}
