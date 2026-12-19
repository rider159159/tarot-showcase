// 產生分享預覽圖（Open Graph）：網址貼到 LinkedIn、Slack、LINE、履歷系統時展開的那張卡片。1200×630，放在
// src/app/opengraph-image.png，Next 看到這個檔名會自己加 og:image（twitter:image 沒另外給時也用它）。
// 做法同 make-pwa-icons.mjs：畫成 SVG 再用 sharp 轉 PNG。改了文案或想換牌就重跑一次：
//   node apps/web/scripts/make-og-image.mjs
// 中文字用系統的宋體（跟網站缺字時退回的 Songti TC 同一套），所以要在 macOS 上跑。
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const sharp = createRequire(createRequire(import.meta.url).resolve('next/package.json'))('sharp');
const here = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));

// 跟 globals.css 的 token 同一組
const CANVAS = '#0e0a14';
const MOON = '#d8d4e0';
const TEXT_1 = '#ffffff';
const TEXT_2 = '#c8c2d0';
const TEXT_3 = '#8f88a0';

const WIDTH = 1200;
const HEIGHT = 630;
const CARD = { width: 178, height: 299 }; // 卡面圖的比例（600×1007）

// 右邊扇形排開的三張：月亮、星星、太陽
const cards = [
	{ id: 'major_18_moon', dx: -132, dy: 24, rotate: -12 },
	{ id: 'major_19_sun', dx: 132, dy: 24, rotate: 12 },
	{ id: 'major_17_star', dx: 0, dy: 0, rotate: 0 } // 中間那張最後畫，疊在最上面
];

/** librsvg 不吃 webp：先轉成 PNG 再塞進 SVG */
async function cardDataUri(id) {
	const png = await sharp(readFileSync(here(`public/cards/${id}.webp`))).resize(CARD.width * 2).png().toBuffer();
	return `data:image/png;base64,${png.toString('base64')}`;
}

const center = { x: 894, y: HEIGHT / 2 };
const cardSvg = (
	await Promise.all(
		cards.map(async ({ id, dx, dy, rotate }) => {
			const x = center.x + dx;
			const y = center.y + dy;
			return `<g transform="rotate(${rotate} ${x} ${y + CARD.height / 2})">
		<rect x="${x - CARD.width / 2 - 5}" y="${y - CARD.height / 2 - 5}" width="${CARD.width + 10}" height="${CARD.height + 10}" rx="8" fill="${CANVAS}" stroke="${MOON}" stroke-opacity="0.55" stroke-width="1.5"/>
		<image href="${await cardDataUri(id)}" x="${x - CARD.width / 2}" y="${y - CARD.height / 2}" width="${CARD.width}" height="${CARD.height}"/>
	</g>`;
		})
	)
).join('\n');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
	<defs>
		<radialGradient id="glow" cx="${center.x}" cy="${center.y}" r="460" gradientUnits="userSpaceOnUse">
			<stop offset="0" stop-color="#3a2f5c" stop-opacity="0.85"/>
			<stop offset="1" stop-color="${CANVAS}" stop-opacity="0"/>
		</radialGradient>
	</defs>
	<rect width="${WIDTH}" height="${HEIGHT}" fill="${CANVAS}"/>
	<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#glow)"/>
	<rect x="24" y="24" width="${WIDTH - 48}" height="${HEIGHT - 48}" fill="none" stroke="${MOON}" stroke-opacity="0.16"/>

	<!-- 標誌：跟 icon.svg 同一個（牌框＋新月） -->
	<g transform="translate(96 92) scale(1.15)">
		<rect x="0" y="0" width="26" height="44" rx="3" fill="none" stroke="${MOON}" stroke-width="2.5"/>
		<circle cx="12" cy="19" r="9" fill="${MOON}"/>
		<circle cx="16" cy="16" r="7.5" fill="${CANVAS}"/>
		<circle cx="7" cy="35" r="1.4" fill="${MOON}"/>
		<circle cx="13" cy="37" r="1.4" fill="${MOON}"/>
		<circle cx="19" cy="35" r="1.4" fill="${MOON}"/>
	</g>

	<text x="92" y="312" font-family="Songti TC, Songti SC, serif" font-size="108" letter-spacing="12" fill="${TEXT_1}">塔羅占卜</text>
	<text x="96" y="384" font-family="Songti TC, Songti SC, serif" font-size="30" letter-spacing="2" fill="${TEXT_2}">抽牌、看牌義，</text>
	<text x="96" y="430" font-family="Songti TC, Songti SC, serif" font-size="30" letter-spacing="2" fill="${TEXT_2}">留下每一次的占卜紀錄。</text>
	<text x="96" y="530" font-family="Menlo, monospace" font-size="24" letter-spacing="2" fill="${TEXT_3}">tarot.rydercloud.cc</text>

	${cardSvg}
</svg>`;

await sharp(Buffer.from(svg)).resize(WIDTH, HEIGHT).png({ compressionLevel: 9 }).toFile(here('src/app/opengraph-image.png'));
console.log(`src/app/opengraph-image.png  ${WIDTH}×${HEIGHT}`);
