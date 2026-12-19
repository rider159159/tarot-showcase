import type { ReactNode } from 'react';
import { LightboxProvider } from '@/components/Lightbox';
import { OptionalSessionNavbar } from '@/components/Navbar';
import { OptionalSession } from '@/lib/session';

/**
 * 不用登入也能用的頁面（抽牌流程規劃（未公開）「訪客」）：抽牌（/）、訪客的結果（/readings/guest）、牌義（/cards）。
 * 不包 SessionGate：問一次「我是誰」，訪客照樣看得到內容，頁首換成只有「抽牌」「牌義」「登入」。
 * src/proxy.ts 也要放行這些路徑。牌義頁本身是靜態產生的，只有頁首在瀏覽器裡問登入狀態。
 */
export default function OpenLayout({ children }: { children: ReactNode }) {
	return (
		<OptionalSession>
			<LightboxProvider>
				<OptionalSessionNavbar />
				{children}
			</LightboxProvider>
		</OptionalSession>
	);
}
