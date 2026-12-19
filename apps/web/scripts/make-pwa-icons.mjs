// 產生 PWA 要用的 PNG 圖示（做法跟 dual-chart 同一套）。設計跟 src/app/icon.svg 同一個：深紫底、月光色的牌框＋新月。
// 改了標誌就重跑一次：node apps/web/scripts/make-pwa-icons.mjs
// sharp 是 Next 的選用依賴，pnpm 從這裡解析不到，所以從 next 的位置去借
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const sharp = createRequire(createRequire(import.meta.url).resolve('next/package.json'))('sharp');

// 跟 globals.css 的 token、layout.tsx 的 themeColor 同一組
const NIGHT = '#1a1626';
const MOON = '#d8d4e0';

/** 64×64 的畫布。rounded 給一般圖示與 favicon 用圓角；maskable 與 iOS 要滿版，圓角由系統自己裁 */
export function iconSvg({ rounded, scale = 1 }) {
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
	<rect width="64" height="64"${rounded ? ' rx="14"' : ''} fill="${NIGHT}"/>
	<g transform="translate(32 32) scale(${scale}) translate(-32 -32)">
		<rect x="19" y="10" width="26" height="44" rx="3" fill="none" stroke="${MOON}" stroke-width="2.5"/>
		<circle cx="31" cy="29" r="9" fill="${MOON}"/>
		<circle cx="35" cy="26" r="7.5" fill="${NIGHT}"/>
		<circle cx="26" cy="45" r="1.4" fill="${MOON}"/>
		<circle cx="32" cy="47" r="1.4" fill="${MOON}"/>
		<circle cx="38" cy="45" r="1.4" fill="${MOON}"/>
	</g>
</svg>
`;
}

const OUTPUTS = [
	// 一般圖示：Android 主畫面、桌面安裝
	{ file: 'public/icons/icon-192.png', size: 192, rounded: true },
	{ file: 'public/icons/icon-512.png', size: 512, rounded: true },
	// maskable：Android 會把圖示裁成圓形或水滴形，重要的東西要擠在中間 80% 的圓裡，所以縮小一點
	{ file: 'public/icons/icon-maskable-512.png', size: 512, rounded: false, scale: 0.8 },
	// iOS 主畫面圖示：不能有透明。Next 看到 app/apple-icon.png 會自己加 <link rel="apple-touch-icon">
	{ file: 'src/app/apple-icon.png', size: 180, rounded: false }
];

const here = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));

mkdirSync(here('public/icons/'), { recursive: true });
// 瀏覽器分頁的 favicon 也換成同一個標誌（原本是 🔮 emoji，各平台長得不一樣、也轉不成 PNG）
writeFileSync(here('src/app/icon.svg'), iconSvg({ rounded: true }));
for (const { file, size, ...opts } of OUTPUTS) {
	const image = sharp(Buffer.from(iconSvg(opts)), { density: (72 * size) / 64 }).resize(size, size);
	// 滿版的圖示整張都不透明，連 alpha 通道一起拿掉，iOS 才不會把透明的地方補成黑色
	await (opts.rounded ? image : image.removeAlpha()).png({ compressionLevel: 9 }).toFile(here(file));
	console.log(`${file}  ${size}×${size}`);
}
