<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## 這個 app 的慣例

- 資料一律在瀏覽器端抓：`src/lib/api.ts` 的 `hc` client 打同網域的 `/api`（本機由 `next.config.ts` 的 rewrites 代到 8787）。
  不要改成在 server component 裡打後端 —— 後端滾動續期時回的 Set-Cookie 必須直接回到瀏覽器。
- 要登入的頁面放 `src/app/(main)/`，由 `SessionGate` 先問 `/api/me`；`src/proxy.ts` 只做「沒有 cookie 就去登入頁」的樂觀檢查。
- 不用登入的頁面（抽牌 `/`、訪客的結果 `/readings/guest`、牌義 `/cards`）放 `src/app/(open)/`：layout 包 `OptionalSession`，整頁只問一次「我是誰」，用 `useVisitor()` 拿（`undefined`＝還在問、`null`＝訪客）；頁首是 `OptionalSessionNavbar`（登入了是平常的導覽列、訪客只有「抽牌」「牌義」「登入」）。新增這種頁面時 `src/proxy.ts` 的 `isOpenPath` 也要放行。
- 訪客的問題跟牌不能送到後端（`docs/adr/0001-guest-draws-stay-in-browser.md`，頁面上也這樣寫）：訪客的牌用 `@tarot/content` 的 `draw` 在瀏覽器裡抽，結果只放 sessionStorage（`src/lib/guest-reading.ts`）。唯一會上傳的是 `POST /api/readings/guest`，要本人按了「登入看 AI 解讀」或「存成紀錄」。`e2e/tests/guest.spec.ts` 有測「訪客抽牌沒有打到後端」。
- API 只回 `cardId`／`positionIndex`／`isReversed`，牌名、牌義、牌陣位置一律從 `@tarot/content` 查。
- 樣式：`src/app/globals.css` 的 token 與 `.page`／`.pill` 等共用 class（照舊站的設計），元件自己的樣式用 CSS Modules。
