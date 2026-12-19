import path from 'node:path';
import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

// 本機開發讀 repo 根目錄的 .env；線上容器的環境變數由 compose 給，這個檔不存在也沒關係。
config({ path: path.join(import.meta.dirname, '../../.env'), quiet: true });

export default defineConfig({
	schema: path.join(import.meta.dirname, 'prisma', 'schema.prisma'),
	migrations: {
		path: path.join(import.meta.dirname, 'prisma', 'migrations')
	},
	datasource: {
		// 可以是 undefined：prisma generate 不需要連線（Docker build 階段沒有資料庫），migrate 才需要。
		url: process.env.DATABASE_URL
	}
});
