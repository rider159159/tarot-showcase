import type { Metadata } from 'next';
import { ForgotPasswordView } from './forgot-password-view';

export const metadata: Metadata = { title: '忘記密碼' };

export default function ForgotPasswordPage() {
	return <ForgotPasswordView />;
}
