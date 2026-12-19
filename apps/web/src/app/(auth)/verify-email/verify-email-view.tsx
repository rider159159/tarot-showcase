'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { authClient, authErrorMessage } from '@/lib/auth-client';
import styles from '../auth.module.css';

/** 驗證信的連結先到後端（/api/auth/verify-email），驗完導回這裡。帶到這一頁的 callbackURL。 */
export const VERIFY_EMAIL_CALLBACK = '/verify-email?status=ok';

/**
 * 驗證 email 的結果頁（#25），也是「重寄驗證信」的地方。
 * 現在註冊不自動寄驗證信（auth.ts 有寫原因），要驗證的時候（買點數，#28）才從這裡或購買流程寄。
 */
export function VerifyEmailView() {
	const searchParams = useSearchParams();
	const failed = searchParams.get('error') !== null;
	const verified = !failed && searchParams.get('status') === 'ok';

	const [email, setEmail] = useState('');
	const [submitting, setSubmitting] = useState(false);
	const [sent, setSent] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function submit(event: FormEvent) {
		event.preventDefault();
		setSubmitting(true);
		setError(null);
		try {
			const result = await authClient.sendVerificationEmail({ email: email.trim(), callbackURL: VERIFY_EMAIL_CALLBACK });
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

	if (verified) {
		return (
			<main className={styles.main}>
				<div className={styles.card}>
					<h1 className={styles.title}>驗證好了</h1>
					<p className={styles.notice}>你的 email 驗證完成。</p>
					<Link href="/" className={`pill ${styles.submit}`}>
						回到首頁
					</Link>
				</div>
			</main>
		);
	}

	return (
		<main className={styles.main}>
			<div className={styles.card}>
				<h1 className={styles.title}>驗證 email</h1>
				{failed && <p className={styles.banner}>這個驗證連結已經失效（過期，或已經用過了），再寄一封吧。</p>}
				{sent ? (
					<p className={styles.notice}>如果 {email.trim()} 有註冊、還沒驗證過，幾分鐘內會收到驗證信。沒看到的話記得看一下垃圾信匣。</p>
				) : (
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
						{error && <p className={styles.error}>{error}</p>}
						<button type="submit" className={`pill ${styles.submit}`} disabled={submitting}>
							{submitting ? '寄送中...' : '寄驗證信'}
						</button>
					</form>
				)}
				<p className={styles.link}>
					<Link href="/">回到首頁</Link>
				</p>
			</div>
		</main>
	);
}
