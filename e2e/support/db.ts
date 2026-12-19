// 直接寫 e2e 的資料庫，做出 API 做不出來的狀態。例如「已經有一份整串分析」：API 要呼叫 AI 才做得出來，
// 可是 e2e 不呼叫 AI（後端沒有 ANTHROPIC_API_KEY），就直接塞一列假的分析進去。
// 資料庫跟後端是同一個（support/env.ts 的 DATABASE_URL），名字在 scripts/prepare-db.ts 檢查過是 _e2e 結尾。
import pg from 'pg';
import { DATABASE_URL } from './env';

async function withClient<T>(run: (client: pg.Client) => Promise<T>): Promise<T> {
	const client = new pg.Client({ connectionString: DATABASE_URL });
	await client.connect();
	try {
		return await run(client);
	} finally {
		await client.end();
	}
}

/**
 * 塞一份假的整串分析（thread_analysis 一列），內容是 content、分析當下的成員是 readingIds。
 * 時間往前推 minutesAgo 分鐘：之後在畫面上改的東西一定比它新，不會因為兩邊的時鐘差一點點而判斷錯。
 * appUserId 是 app_user 的 id（/api/me 回的 id）。
 */
export async function insertThreadAnalysis(input: {
	threadId: string;
	appUserId: string;
	readingIds: string[];
	content: string;
	minutesAgo?: number;
}) {
	const { threadId, appUserId, readingIds, content, minutesAgo = 1 } = input;
	await withClient((client) =>
		client.query(
			`INSERT INTO thread_analysis (id, thread_id, app_user_id, content, reading_ids, reader_id, created_at)
			 VALUES (gen_random_uuid(), $1, $2, $3, $4::uuid[], 'e2e-fake', now() - make_interval(mins => $5))`,
			[threadId, appUserId, content, readingIds, minutesAgo]
		)
	);
}
