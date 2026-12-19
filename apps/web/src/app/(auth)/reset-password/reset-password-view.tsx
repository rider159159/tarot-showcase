'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { authClient, authErrorMessage } from '@/lib/auth-client';
import styles from '../auth.module.css';

// 跟註冊頁同一套規則（Better Auth 預設 8～128）
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 128;

/**
 * 重設密碼（#25）：信裡的連結先到後端驗 token，再導來這裡帶 ?token=…；token 無效或過期就帶 ?error=INVALID_TOKEN。
 * 成功後其他裝置的登入全部失效（auth.ts 的 revokeSessionsOnPasswordReset），請使用者用新密碼重新登入。
 * 這頁不用「已登入就導走」：登入中的人也可能是從信裡點進來的。
 */
export function ResetPasswordView() {
	const searchParams = useSearchParams();
	const token = searchParams.get('token');
	const linkBroken = !token || searchParams.get('error') !== null;

	const [password, setPassword] = useState('');
	const [confirmPassword, setConfirmPassword] = useState('');
	const [submitting, setSubmitting] = useState(false);
	const [done, setDone] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const passwordTooShort = password.length > 0 && password.length < MIN_PASSWORD;
	const mismatch = confirmPassword.length > 0 && password !== confirmPassword;

	async function submit(event: FormEvent) {
		event.preventDefault();
		if (!token || passwordTooShort || mismatch) return;
		setSubmitting(true);
		setError(null);
		try {
			const result = await authClient.resetPassword({ newPassword: password, token });
			if (result.error) {
				setError(authErrorMessage(result.error, '重設失敗，請稍後再試'));
				return;
			}
			setDone(true);
		} catch {
			setError('連不上伺服器，請稍後再試');
		} finally {
			setSubmitting(false);
		}
	}

	let body;
	if (done) {
		body = (
			<>
				<p className={styles.notice}>密碼改好了。其他裝置上的登入都已經登出，請用新密碼重新登入。</p>
				<Link href="/login" className={`pill ${styles.submit}`}>
					去登入
				</Link>
			</>
		);
	} else if (linkBroken) {
		body = (
			<>
				<p className={styles.banner}>這個重設連結已經失效（超過一小時，或已經用過了）。</p>
				<Link href="/forgot-password" className={`pill ${styles.submit}`}>
					重新寄一封
				</Link>
			</>
		);
	} else {
		body = (
			<form className={styles.form} onSubmit={submit}>
				<label>
					新密碼
					<input
						type="password"
						autoComplete="new-password"
						required
						minLength={MIN_PASSWORD}
						maxLength={MAX_PASSWORD}
						value={password}
						onChange={(event) => setPassword(event.target.value)}
						disabled={submitting}
					/>
					{passwordTooShort && <span className={styles.hint}>密碼至少需要 {MIN_PASSWORD} 個字元</span>}
				</label>
				<label>
					確認新密碼
					<input
						type="password"
						autoComplete="new-password"
						required
						minLength={MIN_PASSWORD}
						maxLength={MAX_PASSWORD}
						value={confirmPassword}
						onChange={(event) => setConfirmPassword(event.target.value)}
						disabled={submitting}
					/>
					{mismatch && <span className={styles.hint}>兩次輸入的密碼不一致</span>}
				</label>
				{error && <p className={styles.error}>{error}</p>}
				<button type="submit" className={`pill ${styles.submit}`} disabled={submitting || passwordTooShort || mismatch}>
					{submitting ? '更新中...' : '設定新密碼'}
				</button>
			</form>
		);
	}

	return (
		<main className={styles.main}>
			<div className={styles.card}>
				<h1 className={styles.title}>重設密碼</h1>
				{body}
				<p className={styles.link}>
					<Link href="/login">回到登入</Link>
				</p>
			</div>
		</main>
	);
}
