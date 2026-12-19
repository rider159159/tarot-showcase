/** 紀錄列表上的時間，例如「2026年9月25日 下午06:30」（照舊站的格式）。 */
export function formatDateTime(iso: string) {
	return new Date(iso).toLocaleString('zh-TW', {
		year: 'numeric',
		month: 'long',
		day: 'numeric',
		hour: '2-digit',
		minute: '2-digit'
	});
}

/** 按鈕、選單上放不下整句問題時截短。沒寫問題的顯示「（沒寫問題）」。 */
export function shortText(text: string | null, max = 24) {
	if (!text) return '（沒寫問題）';
	return text.length > max ? `${text.slice(0, max)}…` : text;
}
