import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ensureAppUser } from '../src/app-user';
import { prisma } from '../src/db';
import { importReading } from '../src/readings/repository';
import { mapLegacyReading, parseCsv, type ImportableReading, type LegacyReadingRow } from './legacy-readings';

// 一次性：把舊站（Supabase）某個帳號的占卜紀錄，搬進新站同一個 email 的帳號底下（票 08 的補記）。
// 只搬相容的：第一版有的牌陣才搬，其他的留在備份裡。帳號本身不搬 —— 先用那個 email 在新站登入一次再跑。
// 預設只試算、不寫入；數字對了再加 --apply。id 沿用舊站的，重跑不會重複。
//
//   pnpm --filter @tarot/api import:legacy --backup ~/tarot-backup --email you@example.com [--into 新站帳號的email] [--apply]

const { values } = parseArgs({
	options: {
		backup: { type: 'string' },
		email: { type: 'string' },
		into: { type: 'string' },
		apply: { type: 'boolean', default: false }
	}
});

function fail(message: string): never {
	console.error(message);
	process.exit(1);
}

if (!values.backup || !values.email) {
	fail('用法：pnpm --filter @tarot/api import:legacy --backup <備份資料夾> --email <舊站的 email> [--into <新站的 email>] [--apply]');
}

const legacyEmail = values.email.toLowerCase();
const targetEmail = (values.into ?? values.email).toLowerCase();
const readCsv = (file: string) => parseCsv(readFileSync(path.join(values.backup!, file), 'utf8'));

const legacyUser = readCsv('auth_users.csv').find((user) => user.email?.toLowerCase() === legacyEmail);
if (!legacyUser) fail(`備份裡找不到 ${legacyEmail} 這個帳號`);
const rows = readCsv('readings.csv').filter((row) => row.user_id === legacyUser.id) as unknown as LegacyReadingRow[];

const user = await prisma.user.findUnique({ where: { email: targetEmail } });
if (!user) fail(`新站還沒有 ${targetEmail} 這個帳號：先用它登入一次（Google 或註冊都行）再來搬`);
const appUser = await ensureAppUser(user);

const importable: ImportableReading[] = [];
const skipped = new Map<string, number>();
for (const row of rows) {
	const mapped = mapLegacyReading(row);
	if (mapped.ok) importable.push(mapped.reading);
	else skipped.set(mapped.reason, (skipped.get(mapped.reason) ?? 0) + 1);
}

let added = 0;
let existed = 0;
if (values.apply) {
	for (const reading of importable) {
		if (await importReading(appUser.id, reading)) added++;
		else existed++;
	}
}
await prisma.$disconnect();

function countBySpread(items: ImportableReading[]) {
	const counts = new Map<string, number>();
	for (const { spreadType } of items) counts.set(spreadType, (counts.get(spreadType) ?? 0) + 1);
	return [...counts].map(([spread, count]) => `${spread} ${count}`).join('、');
}

console.log(`舊站 ${legacyEmail}：${rows.length} 筆`);
console.log(`  相容、要搬：${importable.length} 筆（${countBySpread(importable)}）`);
console.log(`  不相容、不搬：${rows.length - importable.length} 筆`);
for (const [reason, count] of skipped) console.log(`    - ${reason}：${count}`);
if (values.apply) console.log(`搬進新站 ${targetEmail}：新增 ${added} 筆、之前已經搬過 ${existed} 筆`);
else console.log(`（試算而已，什麼都還沒寫入。數字對了再加 --apply）`);
