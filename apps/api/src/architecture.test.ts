import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// 票 09：軟刪除不靠 Prisma 的 extension（它攔不到巢狀讀取），靠結構 —— 紀錄只能經過 readings/repository.ts 查。
// 這條把那個結構釘死：別的程式直接碰 prisma.reading／readingCard／readingMessage，或從 appUser include 紀錄，就會紅。

const srcDir = import.meta.dirname;
const repository = path.join(srcDir, 'readings', 'repository.ts');
const threadRepository = path.join(srcDir, 'threads', 'repository.ts');

function sourceFiles(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const fullPath = path.join(dir, entry.name);
		if (entry.isDirectory()) return entry.name === 'generated' ? [] : sourceFiles(fullPath);
		// 測試可以直接查資料庫驗結果，不算
		return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') ? [fullPath] : [];
	});
}

describe('架構', () => {
	it('占卜紀錄只能經過 readings/repository.ts 查（軟刪除的過濾寫在那裡）', () => {
		const offenders = sourceFiles(srcDir)
			.filter((file) => file !== repository)
			.filter((file) => /\.(reading|readingCard|readingMessage)\b|\breadings\s*:/.test(readFileSync(file, 'utf8')))
			.map((file) => path.relative(srcDir, file));
		expect(offenders).toEqual([]);
	});

	it('問題串只能經過 threads/repository.ts 查（串的軟刪除寫在那裡）', () => {
		const offenders = sourceFiles(srcDir)
			.filter((file) => file !== threadRepository)
			.filter((file) => /\.(readingThread|threadAnalysis|threadMessage)\b|\b(threads|analyses)\s*:/.test(readFileSync(file, 'utf8')))
			.map((file) => path.relative(srcDir, file));
		expect(offenders).toEqual([]);
	});
});
