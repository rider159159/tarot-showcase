'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { authClient, authErrorMessage } from '@/lib/auth-client';
import styles from '../auth.module.css';

/**
 * 忘記密碼（#25）：填 email，後端寄重設連結。
 * 不管這個 email 有沒有註冊、是不是 Google 帳號，畫面都一樣：不然別人拿這頁就能試出誰有註冊。
 */
export function ForgotPasswordView() {
	const [email, setEmail] = useState('');
	const [submitting, setSubmitting] = useState(false);
	const [sent, setSent] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function submit(event: FormEvent) {
		event.preventDefault();
		setSubmitting(true);
		setError(null);
		try {
			const result = await authClient.requestPasswordReset({ email: email.trim(), redirectTo: '/reset-password' });
			if (result.error) {
				setError(authErrorMessage(result.error, '寄送失敗，請稍後再試'));
				return;
			}
			setSent(true);
		} catch {
			setError('連不上伺服器，請稍後再試');
		} finally {
			setSubmitting(false);
		}
	}

	return (
		<main className={styles.main}>
			<div className={styles.card}>
				<h1 className={styles.title}>忘記密碼</h1>
				{sent ? (
					<p className={styles.notice}>
						如果 {email.trim()} 有註冊，幾分鐘內會收到一封重設密碼的信，連結一小時內有效。沒看到的話記得看一下垃圾信匣。
					</p>
				) : (
					<form className={styles.form} onSubmit={submit}>
						<p className={styles.notice}>填你註冊時用的電子郵件，我們會寄一個重設密碼的連結給你。用 Google 登入的帳號沒有密碼，直接按「使用 Google 登入」就好。</p>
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
						{error && <p className={styles.error}>{error}</p>}
						<button type="submit" className={`pill ${styles.submit}`} disabled={submitting}>
							{submitting ? '寄送中...' : '寄重設連結'}
						</button>
					</form>
				)}
				<p className={styles.link}>
					<Link href="/login">回到登入</Link>
				</p>
			</div>
		</main>
	);
}
