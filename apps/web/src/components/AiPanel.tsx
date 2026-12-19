'use client';

import type { Reading } from '@/lib/api';
import { useMe } from '@/lib/session';
import { AiConversation } from './AiConversation';

/**
 * 一筆紀錄的 AI 區塊：還沒解讀就給「AI 解讀」按鈕；解讀過就顯示全文，底下可以追問。
 * 沒開通 AI 的帳號（/api/me 的 ai 是 false）整塊不顯示。
 */
export function AiPanel({ reading, onInterpreted }: { reading: Reading; onInterpreted?: (text: string) => void }) {
	const { ai } = useMe();
	if (!ai) return null;
	return (
		<AiConversation
			initialText={reading.interpretation}
			startUrl={`/api/readings/${reading.id}/interpret`}
			messagesUrl={`/api/readings/${reading.id}/messages`}
			title="AI 解讀"
			startLabel="AI 解讀"
			startHint="讓 AI 依你的問題與這幾張牌，寫一份完整解讀"
			askPlaceholder="對這次的牌還有疑問？繼續問"
			onDone={onInterpreted}
		/>
	);
}
