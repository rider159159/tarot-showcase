import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Noto_Serif_TC } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

// 跟舊站同一組字型。next/font 在 build 時下載、由自己的網域供應，瀏覽器不再連 Google Fonts。
// 中文字形會照 unicode 範圍切成很多小檔，頁面用到哪些字才載哪些。
const serif = Noto_Serif_TC({ weight: '400', subsets: ['latin'], variable: '--font-noto-serif-tc' });
// 600 只給 AI 回覆的粗體與小標（AiPanel.module.css）：沒載的話瀏覽器會拿 400 硬描粗，中文筆畫會糊。其他地方一律 400。
// 分開載、不寫成 weight: ['400', '600']：兩個字重一起跟 Google Fonts 要的時候，它偶爾會回另一種字型網址
// （fonts.gstatic.com/l/font?kit=…&…），Turbopack 處理不了帶 & 的網址，next build 整個失敗、部署就不會跑
// （2026-12-13 合併 #35 時在 CI 遇到一次，重跑才過）。一次只要一個字重的請求沒遇過這種回應。
// 粗體不是每頁都用得到，不預載
const serifBold = Noto_Serif_TC({ weight: '600', subsets: ['latin'], variable: '--font-noto-serif-tc-bold', preload: false });
const mono = JetBrains_Mono({ weight: '400', subsets: ['latin'], variable: '--font-jetbrains-mono' });

const DESCRIPTION = '抽牌、看牌義、留下每一次的占卜紀錄。';

export const metadata: Metadata = {
	// 分享預覽圖（og:image）要寫成完整網址，Next 拿這個當開頭。本機、e2e 也指到線上的圖，不影響畫面
	metadataBase: new URL('https://tarot.rydercloud.cc'),
	title: { default: '塔羅占卜', template: '%s — 塔羅占卜' },
	description: DESCRIPTION,
	// 網址貼到 LinkedIn、Slack、LINE、履歷系統時展開的預覽卡。圖是同一層的 opengraph-image.png
	// （scripts/make-og-image.mjs 產生），Next 會自己加上 og:image。沒登入的人會被導去登入頁，那一頁也帶這一組
	openGraph: { type: 'website', siteName: '塔羅占卜', locale: 'zh_TW', title: '塔羅占卜', description: DESCRIPTION },
	twitter: { card: 'summary_large_image' },
	// 第一版只有自己用、全部要登入，不給搜尋引擎收錄；SEO 是第二版的事（票 15）
	robots: { index: false, follow: false },
	// iPhone「加入主畫面」：用網頁 App 全螢幕開啟。圖示是 app/apple-icon.png，Next 會自己掛 <link>
	appleWebApp: { capable: true, title: '塔羅占卜', statusBarStyle: 'black' }
};

export const viewport: Viewport = {
	themeColor: '#1a1626'
};

export default function RootLayout({ children }: { children: ReactNode }) {
	return (
		<html lang="zh-TW" className={`${serif.variable} ${serifBold.variable} ${mono.variable}`}>
			<body>{children}</body>
		</html>
	);
}
