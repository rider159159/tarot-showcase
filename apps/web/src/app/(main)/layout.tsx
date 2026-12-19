import type { ReactNode } from 'react';
import { LightboxProvider } from '@/components/Lightbox';
import { Navbar } from '@/components/Navbar';
import { SessionGate } from '@/lib/session';

/** 要登入的頁面（紀錄、歷史、問題串、後台）：先確認登入，再畫導覽列與內容。不用登入的在 (open)。 */
export default function MainLayout({ children }: { children: ReactNode }) {
	return (
		<SessionGate>
			<LightboxProvider>
				<Navbar />
				{children}
			</LightboxProvider>
		</SessionGate>
	);
}
