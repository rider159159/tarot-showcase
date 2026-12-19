import { execFileSync } from 'node:child_process';
import path from 'node:path';
import pg from 'pg';
import type { TestProject } from 'vitest/node';

const apiDir = path.join(import.meta.dirname, '..');

/** 整批測試開跑前做一次：確認測試資料庫存在，再套上所有 migration。清資料在每條測試前做（helpers 的 resetDatabase）。 */
export default async function setup(project: TestProject) {
	// 網址定義在 vitest.config.ts 的 test.env，這裡跟測試讀的是同一個值。
	const databaseUrl = project.config.env.DATABASE_URL;
	if (!databaseUrl) throw new Error('vitest.config.ts 的 test.env 少了 DATABASE_URL');

	const url = new URL(databaseUrl);
	const database = url.pathname.slice(1);
	// 測試會清空整個資料庫。名字不是 _test 結尾就不動手，免得設定打錯把開發或線上的資料清掉。
	if (!database.endsWith('_test')) {
		throw new Error(`測試資料庫的名字要以 _test 結尾，現在是「${database}」（TEST_DATABASE_URL）`);
	}

	await createDatabaseIfMissing(url, database);

	execFileSync(path.join(apiDir, 'node_modules/.bin/prisma'), ['migrate', 'deploy'], {
		cwd: apiDir,
		env: { ...process.env, DATABASE_URL: databaseUrl },
		stdio: 'pipe'
	});
}

async function createDatabaseIfMissing(url: URL, database: string) {
	const maintenance = new URL(url);
	maintenance.pathname = '/postgres';
	const client = new pg.Client({ connectionString: maintenance.toString() });

	try {
		await client.connect();
	} catch (error) {
		throw new Error(`連不到測試用的 Postgres（${url.host}）。本機先跑 \`pnpm db:up\`。`, { cause: error });
	}

	try {
		const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
		if (rowCount === 0) await client.query(`CREATE DATABASE "${database}"`);
	} finally {
		await client.end();
	}
}
