'use client';

import { useState } from 'react';

/** 按一下把文字複製到剪貼簿，按鈕上短暫顯示結果。text 用函式給：按下去才組，不必每次 render 都算。 */
export function CopyTextButton({ label, text, className = 'pill' }: { label: string; text: () => string; className?: string }) {
	const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');

	async function copy() {
		try {
			await navigator.clipboard.writeText(text());
			setState('copied');
		} catch {
			setState('failed');
		}
		setTimeout(() => setState('idle'), 2000);
	}

	return (
		<button type="button" className={className} onClick={copy}>
			{state === 'copied' ? '已複製 ✓' : state === 'failed' ? '複製失敗' : label}
		</button>
	);
}
