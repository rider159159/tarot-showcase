import { Suspense } from 'react';
import { DrawGate } from './draw-gate';

/** 首頁不用登入（抽牌流程規劃（未公開）「訪客」）。 */
export default function HomePage() {
	// DrawView 用 useSearchParams 讀 ?thread=／?continue=／?spread=，Next 規定要包在 Suspense 裡
	return (
		<Suspense>
			<DrawGate />
		</Suspense>
	);
}
