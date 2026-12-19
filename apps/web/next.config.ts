import path from 'node:path';
import type { NextConfig } from 'next';

// /api 代到 Hono。線上由 Nginx 依路徑分流，/api 的請求根本不會進到 Next；
// 本機靠這條讓前後端一樣是同一個網域 —— cookie 是 first-party、沒有 CORS，跟線上同一個形狀（票 15）。
// ⚠️ 這個值在 next build 時就寫死進產物（Docker 用 build arg 給，見 apps/web/Dockerfile）。
const apiOrigin = process.env.API_ORIGIN ?? 'http://localhost:8787';

const nextConfig: NextConfig = {
	// 部署用：只輸出 server.js ＋ 真的用到的檔案，容器裡不用整包 node_modules
	output: 'standalone',
	// monorepo：從 repo 根目錄追蹤，packages/tarot-content 才會被帶進去
	outputFileTracingRoot: path.join(import.meta.dirname, '../..'),
	async rewrites() {
		return [{ source: '/api/:path*', destination: `${apiOrigin}/api/:path*` }];
	}
};

export default nextConfig;
