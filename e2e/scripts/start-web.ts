// e2e 的前端照線上的方式跑：next build 的 standalone 產物＋server.js（同 apps/web/Dockerfile），不用 next dev。
//
// E2E_SKIP_BUILD=1：沿用上一次 e2e 的 build（只改測試、沒改前端的時候省掉一次 build）。
// 上一次的 build 指的後端不是這次的（換了 E2E_API_PORT，或有人用別的設定 build 過）就照樣重新 build。
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { API_ORIGIN, WEB_PORT, webDir } from '../support/env';

const nextDir = path.join(webDir, '.next');
// standalone 從 repo 根目錄追蹤（next.config.ts 的 outputFileTracingRoot），server.js 在 apps/web 底下
const standaloneWebDir = path.join(nextDir, 'standalone', 'apps', 'web');
const serverJs = path.join(standaloneWebDir, 'server.js');
const marker = path.join(nextDir, 'e2e-build.json');

function reusableBuild() {
	if (process.env.E2E_SKIP_BUILD !== '1') return false;
	try {
		const built = JSON.parse(readFileSync(marker, 'utf8')) as { apiOrigin?: string };
		if (built.apiOrigin === API_ORIGIN && existsSync(serverJs)) return true;
	} catch {
		// 沒有標記檔＝不是 e2e build 的
	}
	console.log('[e2e] 找不到可以沿用的 e2e build，照樣重新 build');
	return false;
}

if (!reusableBuild()) {
	rmSync(marker, { force: true });
	// API_ORIGIN 在 build 時寫死進 rewrites（next.config.ts），所以每次都要帶著它 build
	execFileSync(path.join(webDir, 'node_modules/.bin/next'), ['build'], {
		cwd: webDir,
		env: { ...process.env, NODE_ENV: 'production', API_ORIGIN, NEXT_TELEMETRY_DISABLED: '1' },
		stdio: 'inherit'
	});
	// standalone 不含靜態檔，要自己搬到 server.js 旁邊（同 Dockerfile；少了 public 卡面圖會全部 404）
	cpSync(path.join(nextDir, 'static'), path.join(standaloneWebDir, '.next', 'static'), { recursive: true });
	cpSync(path.join(webDir, 'public'), path.join(standaloneWebDir, 'public'), { recursive: true });
	writeFileSync(marker, JSON.stringify({ apiOrigin: API_ORIGIN }));
}

const server = spawn(process.execPath, [serverJs], {
	env: { ...process.env, NODE_ENV: 'production', PORT: String(WEB_PORT), HOSTNAME: '127.0.0.1', NEXT_TELEMETRY_DISABLED: '1' },
	stdio: 'inherit'
});
server.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => server.kill(signal));
