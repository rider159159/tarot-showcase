import { zValidator } from '@hono/zod-validator';
import type { ValidationTargets } from 'hono';
import { z } from 'zod';

/** 入口的 zod 驗證。失敗時回 400，形狀跟其他錯誤一樣是 { code, message }，前端只要認一種。 */
export function validate<Target extends keyof ValidationTargets, Schema extends z.ZodType>(target: Target, schema: Schema) {
	return zValidator(target, schema, (result, c) => {
		if (!result.success) {
			return c.json({ code: 'INVALID_REQUEST' as const, message: z.prettifyError(result.error) }, 400);
		}
	});
}
