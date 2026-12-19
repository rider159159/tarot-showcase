// 後端啟動前跑一次（playwright.config.ts 的 webServer）：確認 e2e 資料庫存在、套上所有 migration、清空所有表。
// 放在啟動指令裡而不是 globalSetup：Playwright 先起 webServer 才跑 globalSetup，
// 放這裡的話資料庫沒開會馬上失敗，不用先白等一次 next build。
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import pg from 'pg';
import { apiDir, DATABASE_URL } from '../support/env';

const url = new URL(DATABASE_URL);
const database = decodeURIComponent(url.pathname.slice(1));
// 會清空整個資料庫。名字不是 _e2e 結尾就不動手，免得設定打錯把開發或線上的資料清掉。
if (!database.endsWith('_e2e')) {
	throw new Error(`e2e 資料庫的名字要以 _e2e 結尾，現在是「${database}」（E2E_DATABASE_URL）`);
}

await createDatabaseIfMissing(url, database);

// DATABASE_URL 明寫：prisma.config.ts 會讀 repo 根目錄的 .env（裡面是開發用的 tarot），不能讓它補上
execFileSync(path.join(apiDir, 'node_modules/.bin/prisma'), ['migrate', 'deploy'], {
	cwd: apiDir,
	env: { ...process.env, DATABASE_URL },
	stdio: 'pipe'
});

await truncateAll(url);
console.log(`[e2e] 資料庫 ${database} 已套好 migration、清空`);

async function createDatabaseIfMissing(target: URL, name: string) {
	const maintenance = new URL(target);
	maintenance.pathname = '/postgres';
	const client = new pg.Client({ connectionString: maintenance.toString() });
	try {
		await client.connect();
	} catch (error) {
		throw new Error(`連不到 e2e 用的 Postgres（${target.host}）。本機先跑 \`pnpm db:up\`。`, { cause: error });
	}
	try {
		const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
		if (rowCount === 0) await client.query(`CREATE DATABASE "${name}"`);
	} finally {
		await client.end();
	}
}

/** 清空所有表（migration 紀錄除外），同 apps/api/test/helpers.ts 的 resetDatabase。 */
async function truncateAll(target: URL) {
	const client = new pg.Client({ connectionString: target.toString() });
	await client.connect();
	try {
		const { rows } = await client.query<{ tablename: string }>(
			`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`
		);
		if (rows.length > 0) await client.query(`TRUNCATE TABLE ${rows.map((row) => `"${row.tablename}"`).join(', ')} CASCADE`);
	} finally {
		await client.end();
	}
}
