'use client';

import { useVisitor } from '@/lib/session';
import { DrawView } from './draw-view';

/** 先知道是訪客還是登入的人，再畫抽牌表單：兩種人的表單不一樣，免得登入的人先閃一下訪客的版本。 */
export function DrawGate() {
	const me = useVisitor();
	if (me === undefined) {
		return (
			<main className="page">
				<h1 className="page-title">塔羅占卜</h1>
			</main>
		);
	}
	return <DrawView guest={me === null} />;
}
