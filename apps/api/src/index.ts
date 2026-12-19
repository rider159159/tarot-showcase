import { serve } from '@hono/node-server';
import { drainAiReplies } from './ai/stream';
import { app } from './app';
import { prisma } from './db';
import { env } from './env';

const server = serve({ fetch: app.fetch, port: env.PORT, hostname: '0.0.0.0' }, (info) => {
	console.log(`[api] listening on http://${info.address}:${info.port}`);
});

// 每次 push main 都會重建容器：docker 先送 SIGTERM，等 stop_grace_period（正式環境的 compose 設定（未公開），30 秒）才強制砍掉。
// 這段時間留給正在串流的 AI 回覆寫完、存檔；真的來不及的，把額度的預扣退掉再走（ai/stream.ts 的 drainAiReplies）。
// 要比 stop_grace_period 短，留幾秒給後面的收尾
const AI_DRAIN_MS = 25_000;

let shuttingDown = false;

async function shutdown(signal: NodeJS.Signals) {
	// 第二次（本機等不及再按一次 Ctrl+C）就直接走
	if (shuttingDown) process.exit(1);
	shuttingDown = true;
	console.log(`[api] 收到 ${signal}，準備關機`);

	// 等的時候照常收一般請求：只擋新的 AI 回覆。這時就把門關上的話，Nginx 連不進來，整站會多壞這幾十秒
	const unfinished = await drainAiReplies(AI_DRAIN_MS);
	if (unfinished > 0) console.log(`[api] ${unfinished} 個 AI 回覆來不及寫完，額度的預扣已退回`);

	// 不再收新連線，處理到一半的請求給一秒收尾
	await new Promise<void>((resolve) => {
		server.close(() => resolve());
		setTimeout(resolve, 1_000).unref();
	});
	await prisma.$disconnect().catch(() => {});
	process.exit(0);
}

process.on('SIGTERM', (signal) => void shutdown(signal));
process.on('SIGINT', (signal) => void shutdown(signal));
