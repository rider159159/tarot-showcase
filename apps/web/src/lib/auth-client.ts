import { createAuthClient } from 'better-auth/client';

/** Better Auth 的前端 client。後端在同網域的 /api/auth（它的預設路徑），不用設 baseURL。 */
export const authClient = createAuthClient();

const messages: Record<string, string> = {
	INVALID_EMAIL_OR_PASSWORD: '電子郵件或密碼錯誤',
	// 重設密碼（#25）：連結過期或用過了
	INVALID_TOKEN: '這個重設連結已經失效，請重新申請一次',
	USER_ALREADY_EXISTS: '此信箱已被註冊，請直接登入',
	USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: '此信箱已被註冊，請直接登入',
	INVALID_EMAIL: '請輸入有效的電子郵件',
	PASSWORD_TOO_SHORT: '密碼至少需要 8 個字元',
	PASSWORD_TOO_LONG: '密碼最多 128 個字元',
	// 後端的上限（apps/api/src/app-user.ts 的 MAX_DISPLAY_NAME），註冊頁自己也先擋了
	NAME_TOO_LONG: '顯示名稱不能超過 50 個字元'
};

/** Better Auth 回的錯誤轉成給人看的訊息。 */
export function authErrorMessage(error: { code?: string; status: number }, fallback: string) {
	if (error.status === 429) return '嘗試太多次了，請稍後再試';
	return (error.code && messages[error.code]) || fallback;
}
