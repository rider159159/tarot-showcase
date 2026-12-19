import type { MetadataRoute } from 'next';

// 加到手機主畫面（PWA）時用的資料。做法跟 dual-chart 一樣：只有 manifest ＋ 圖示，刻意不做 service worker ——
// push main 就自動部署，快取策略一出錯使用者會卡在舊版；而且每個畫面都要打 /api，離線也沒東西能看。
// 圖示由 scripts/make-pwa-icons.mjs 產生，改標誌要重跑。
export default function manifest(): MetadataRoute.Manifest {
	return {
		id: '/',
		name: '塔羅占卜',
		short_name: '塔羅占卜',
		description: '抽牌、看牌義、留下每一次的占卜紀錄。',
		lang: 'zh-Hant-TW',
		start_url: '/',
		scope: '/',
		display: 'standalone',
		// 跟 globals.css 的 --c-canvas 一樣：開啟時的底色才不會先閃一下別的顏色
		background_color: '#0e0a14',
		theme_color: '#1a1626',
		icons: [
			{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
			{ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
			{ src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
		]
	};
}
