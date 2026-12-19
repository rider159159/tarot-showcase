'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { authClient, authErrorMessage } from '@/lib/auth-client';
import { safeReturnTo } from '@/lib/return-to';
import styles from '../auth.module.css';
import { GoogleButton } from '../google-button';
import { useRedirectIfSignedIn } from '../use-redirect-if-signed-in';

// Google 登入失敗時，Better Auth 把人導回這一頁並帶 ?error=代碼
const GOOGLE_ERROR_MESSAGE = 'Google 登入失敗，請再試一次，或改用電子郵件登入。';

export function LoginView() {
	const router = useRouter();
	const searchParams = useSearchParams();
	const returnTo = safeReturnTo(searchParams.get('returnTo'));
	const googleError = searchParams.get('error');
	useRedirectIfSignedIn(returnTo);

	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [submitting, setSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function submit(event: FormEvent) {
		event.preventDefault();
		setSubmitting(true);
		setError(null);
		try {
			const result = await authClient.signIn.email({ email: email.trim(), password });
			if (result.error) {
				setError(authErrorMessage(result.error, '登入失敗，請稍後再試'));
				setSubmitting(false);
				return;
			}
			router.replace(returnTo); // 成功就保持「登入中...」直到換頁，避免連按
		} catch {
			setError('連不上伺服器，請稍後再試');
			setSubmitting(false);
		}
	}

	const registerHref = returnTo === '/' ? '/register' : `/register?returnTo=${encodeURIComponent(returnTo)}`;

	return (
		<main className={styles.main}>
			<div className={styles.card}>
				<h1 className={styles.title}>登入</h1>
				{googleError && <p className={styles.banner}>{GOOGLE_ERROR_MESSAGE}</p>}
				<form className={styles.form} onSubmit={submit}>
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
							autoComplete="current-password"
							required
							value={password}
							onChange={(event) => setPassword(event.target.value)}
							disabled={submitting}
						/>
					</label>
					{error && <p className={styles.error}>{error}</p>}
					<button type="submit" className={`pill ${styles.submit}`} disabled={submitting}>
						{submitting ? '登入中...' : '登入'}
					</button>
					<p className={styles.forgot}>
						<Link href="/forgot-password">忘記密碼？</Link>
					</p>
				</form>
				<GoogleButton returnTo={returnTo} />
				<p className={styles.link}>
					還沒有帳號？<Link href={registerHref}>註冊</Link>
				</p>
				{/* 抽牌、看牌義不用登入（訪客模式）：從別的地方被帶來登入頁的人，也回得去 */}
				<p className={styles.link}>
					<Link href="/">先不登入，直接抽牌</Link>
				</p>
			</div>
		</main>
	);
}
