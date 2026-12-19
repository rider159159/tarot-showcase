# 塔羅占卜

> [!IMPORTANT]
> 這是 <https://tarot.rydercloud.cc> 的**部分公開唯讀鏡像**，僅供展示與技術交流。
>
> - 已移除管理後台；AI 提示詞、每日額度與管理員規則、部分牌義換成了範例（stub），所以這裡跑起來的 AI 回覆跟額度數字不是線上的樣子。
> - **保留所有權利**：沒有附開源授權，不授權複製、修改或再散布。
> - 不接受 Issue 與 Pull Request。正式開發在私有 repo 進行，鏡像只在大改版時手動同步。

一個實際在用的塔羅占卜網站：抽牌、看牌義、把每一次占卜留成紀錄；同一件事的幾次占卜可以串起來看，需要的時候再請 AI 解讀。

**線上：<https://tarot.rydercloud.cc>** —— 不用註冊就能抽牌。沒登入時牌在你的瀏覽器裡抽，問題跟牌都不會上傳。

Next.js 16 ＋ Hono ＋ Better Auth ＋ Prisma 7 ＋ 自架 Postgres 17，pnpm monorepo，跑在一台 ARM 機器的 Docker 上，push 到 `main` 自動測試、部署。

| 模擬抽牌：從牌海選牌，依序放進牌陣 | 六芒星的結果：每個位置一張主牌配一張補助牌 |
| :---: | :---: |
| ![模擬抽牌選到一半：上面是六芒星牌陣，下面是攤開的牌海](docs/screenshots/draw-fan.jpg) | ![六芒星的結果頁：星形上七個位置都翻開了](docs/screenshots/reading-hexagram.jpg) |

<p align="center">
  <img src="docs/screenshots/mobile-fan.jpg" width="260" alt="手機上的模擬抽牌：牌陣在上、牌海在下">
</p>

截圖用的是示範帳號與示範資料。問題串時間軸、AI 解讀的畫面請到[線上站](https://tarot.rydercloud.cc)看；鏡像裡的提示詞是範例，跑起來的 AI 回覆不會是線上的樣子。

## 系統架構

```mermaid
flowchart LR
  subgraph browser["瀏覽器"]
    guest["訪客：在瀏覽器裡抽牌<br/>（@tarot/content 的 draw，結果只放 sessionStorage）"]
    member["登入的使用者"]
  end

  subgraph prod["正式環境（單台機器、Docker）"]
    nginx["Nginx<br/>/api/* → 後端，其他 → 前端"]
    web["Next.js 16<br/>apps/web"]
    api["Hono API ＋ Better Auth<br/>apps/api"]
    pg[("PostgreSQL 17<br/>紀錄、問題串、AI 額度預扣<br/>（pg_advisory_xact_lock）")]
    redis[("Redis<br/>請求頻率限制")]
  end

  claude["Claude API<br/>（串流）"]

  guest -. "只有本人按「登入看 AI 解讀」<br/>才送出那一次（POST /api/readings/guest）" .-> nginx
  member -- "頁面" --> nginx
  nginx --> web
  nginx -- "/api/*" --> api
  api --> pg
  api --> redis
  api -- "串流呼叫" --> claude
  api -- "SSE 邊生成邊送" --> member
```

- 訪客抽牌完全不經過後端（[ADR 0001](docs/adr/0001-guest-draws-stay-in-browser.md)），牌在瀏覽器裡用跟後端同一支 [`draw`](packages/tarot-content/src/draw.ts) 抽，結果只放分頁的 sessionStorage（[`guest-reading.ts`](apps/web/src/lib/guest-reading.ts)）。
- 前後端同網域：線上由 Nginx 依路徑分流；本機由 Next 的 rewrites 把 `/api` 代到 8787（[`next.config.ts`](apps/web/next.config.ts)）。
- Redis 只放頻率限制的計數，沒設 `REDIS_URL` 就放記憶體（[`rate-limit.ts`](apps/api/src/rate-limit.ts)）；本機的 [`docker-compose.yml`](docker-compose.yml) 只有 Postgres。正式環境的編排（Nginx、Redis、Cloudflare）不在這個鏡像裡。
- 寄信（忘記密碼、驗證 email）走 Resend，沒設 key 就印在後端 console（[`mail.ts`](apps/api/src/mail.ts)），圖上省略。

## 工程亮點速查表

| 設計 | 解決什麼問題 | 看哪裡 |
| --- | --- | --- |
| 前後端共用型別，沒有 codegen | Hono 路由的型別直接推給前端的 `hc<AppType>`：後端改了回應的形狀，前端的 typecheck 就會紅 | [`apps/web/src/lib/api.ts`](apps/web/src/lib/api.ts)、[`apps/api/src/app.ts`](apps/api/src/app.ts) |
| `pg_advisory_xact_lock` ＋ 預扣額度 | 同時送很多 AI 請求也擋得住：同一個人的請求在鎖前面排隊，數完今天的用量再插一筆預扣，結束才刪 | [`apps/api/src/ai/quota.ts`](apps/api/src/ai/quota.ts)、測試 [`ai.test.ts`](apps/api/src/ai/ai.test.ts)（同時 12 個請求只放行額度內的） |
| SSE 串流不怕斷線、前端不用 `innerHTML` | 瀏覽器中途關掉，後端照樣寫完、存檔；追問失敗重試不會存兩次，回答已存好就直接回放；markdown 由自己的極簡解析器轉成資料結構、React 畫元素 | [`ai/stream.ts`](apps/api/src/ai/stream.ts)、[`ai/follow-up.ts`](apps/api/src/ai/follow-up.ts)、[`ai-markdown.ts`](apps/web/src/lib/ai-markdown.ts) |
| SIGTERM 優雅關機、退回預扣 | 部署換版時先等正在寫的 AI 回覆寫完，來不及的把額度預扣退回；關機中不再開新的 AI 回覆 | [`apps/api/src/index.ts`](apps/api/src/index.ts)、[`drainAiReplies`](apps/api/src/ai/stream.ts) |
| 架構測試守住軟刪除 | 紀錄與問題串只能經過各自的 repository 查，「是不是你的」「刪掉了沒」寫在那裡；別的檔案直接碰那幾張表測試就紅 | [`apps/api/src/architecture.test.ts`](apps/api/src/architecture.test.ts) |
| 別人的紀錄碰不到、訪客零上傳 | 別人的紀錄一律 404（不透露存不存在）；e2e 記下訪客抽牌打過的 API，除了問登入狀態必須是空的 | [`readings.test.ts`](apps/api/src/readings/readings.test.ts)、[`threads.test.ts`](apps/api/src/threads/threads.test.ts)、[`e2e/tests/guest.spec.ts`](e2e/tests/guest.spec.ts) |

## 這個網站在做什麼

- **兩種抽牌方式**：「模擬抽牌」先靜心、自己按洗牌、從蓋著的牌海裡憑直覺選，再一張一張翻開；「快速模式」按下去直接出結果。系統設定「減少動態效果」的人，動畫會縮短或拿掉。
- **主牌、補助牌、感受牌**：每個位置一張主牌，旁邊配一張補助牌。一張牌的牌義有很多面，補助牌只說明主牌這次是哪一面；三張牌陣另外多一張「你的感受」。這些詞定在 [`GLOSSARY.md`](GLOSSARY.md)，畫面、程式、AI 的 prompt 用的是同一套。
- **四個牌陣**：單張、三張（時間流）、三張（線性展開）、六芒星。六芒星下三角與中心的位置可以自己命名。
- **紀錄**：每一筆有自己的網址。歷史紀錄可以用問題或牌名搜尋，事後可以補寫「後記」（後來怎麼樣了）。
- **問題串**：針對同一件事連續抽的幾筆串成時間軸，重複出現的牌會標出來，整串可以一起交給 AI 看。
- **AI 解讀與追問**：邊生成邊顯示。每個人每天有次數上限；網站的建議是先自己看牌，再看 AI。
- **訪客**：不用登入就能抽牌、查 78 張牌的正逆位牌義。在結果頁按「登入看 AI 解讀」，那一次才會帶進帳號。
- **不主推重問**：沒有「再抽一次」的按鈕；問題跟最近的紀錄一字不差時提醒一句、附上次的連結，但不擋人。理由在 [`docs/reading-rules.md`](docs/reading-rules.md)。

## 工程上值得看的地方

**一份內容、一份型別，前後端共用。**
[`packages/tarot-content`](packages/tarot-content/src) 是 78 張牌、牌陣、抽牌演算法唯一的正本。抽牌用加密亂數、拒絕取樣、Fisher–Yates（[`draw.ts`](packages/tarot-content/src/draw.ts)），後端抽牌跟訪客在瀏覽器裡抽牌跑的是同一支函式。API 的型別由 Hono 的路由直接推給前端（[`hc<AppType>`](apps/web/src/lib/api.ts)），沒有 codegen。

**AI 的每日額度，同時送很多請求也擋得住。**
呼叫 AI 之前，後端在同一個交易裡先拿「這個人」的 `pg_advisory_xact_lock`，數今天用了幾次，再插一筆預扣（[`ai/quota.ts`](apps/api/src/ai/quota.ts)）。同時按十次，只有額度內的那幾次會過。回覆結束就刪掉預扣；部署換版時後端收到 SIGTERM 會先等正在寫的回覆寫完，來不及的把預扣退回（[`index.ts`](apps/api/src/index.ts)）；真的被砍掉的預扣 15 分鐘後失效。鏡像裡的額度數字與管理員判斷是範例，鎖與預扣的結構照原樣保留。

**串流不怕斷線，也不怕中間層。**
回覆用 SSE 邊生成邊送（[`ai/stream.ts`](apps/api/src/ai/stream.ts)）。瀏覽器中途關掉，後端照樣跑完、存檔，下次打開看得到全文。`Cache-Control: no-transform` 跟 `X-Accel-Buffering: no` 讓中間的代理（Cloudflare、Nginx）不會把整段壓完才吐出來。追問失敗可以重試，不會留下兩則一樣的問題（[`ai/follow-up.ts`](apps/api/src/ai/follow-up.ts)）；追問時前面那一大段牌陣與解讀走 prompt cache。前端的 markdown 是自己寫的極簡解析器（[`ai-markdown.ts`](apps/web/src/lib/ai-markdown.ts)）：輸出是資料結構、由 React 畫成元素，沒有 `innerHTML`，串流到一半還沒收尾的 `**` 也不會閃出來。

**身分分兩層。**
Better Auth 的 `user` 只管登入；業務資料全部掛在自己的 `app_user`（UUIDv7）底下（[`require-user.ts`](apps/api/src/require-user.ts)），哪天換登入方案不用動業務表。

**訪客的資料不上傳，這句話有測試守著。**
決定寫在 [ADR 0001](docs/adr/0001-guest-draws-stay-in-browser.md)，頁面上也這樣告訴使用者。[`e2e/tests/guest.spec.ts`](e2e/tests/guest.spec.ts) 會記下訪客抽牌的整個過程打了哪些 API，除了問登入狀態以外必須是空的。唯一會收到訪客那一次的是 `POST /api/readings/guest`，要本人按了才送；後端只檢查「這組牌是不是這個牌陣抽得出來的樣子」（[`isValidDrawnCards`](packages/tarot-content/src/draw.ts)）。

**軟刪除靠結構守住，不靠記得。**
占卜紀錄與問題串只能經過各自的 repository 查，「是不是你的」「刪掉了沒」的過濾都寫在那裡。[`architecture.test.ts`](apps/api/src/architecture.test.ts) 會掃整個 `src`，別的檔案直接碰那幾張表就紅。

**兩層測試都綠才部署。**
API 的整合測試跑在真的 Postgres 上（CI 再加 Redis）。e2e 用 Playwright 跑 `next build` 的 standalone 產物，也就是線上實際跑的那一份，除了使用者流程，還檢查 360 寬不能有橫向捲軸、名字或問題塞滿上限不能跑版（[`ci.yml`](.github/workflows/ci.yml)；鏡像只留測試，沒有部署）。頻率限制用 Redis、依人跟依 IP 各算一份，Redis 掛了就放行（[`rate-limit.ts`](apps/api/src/rate-limit.ts)）：它只是保護，AI 的錢另外有每日額度守著。

## 做決定的紀錄

- [`GLOSSARY.md`](GLOSSARY.md)：用詞表。主牌、補助牌、感受牌、問題串、後記、訪客各是什麼，哪些說法不要用
- [`docs/reading-rules.md`](docs/reading-rules.md)：占卜的規矩，跟網站對應的做法
- [`docs/adr/`](docs/adr)：難以回頭的決定

程式註解裡標「（未公開）」的文件（抽牌流程規劃、AI 功能設計等）只在私有 repo。

---

以下是開發用的說明。

## 結構

```
apps/api/                 Hono ＋ Better Auth ＋ Prisma（port 8787）
  prisma/schema.prisma    資料模型
apps/web/                 Next.js 16（port 3000），/api 由 rewrites 代到 8787
  src/app/(main)/         要登入的頁面：單筆紀錄（/readings/<id>，抽完就換到這裡）、歷史紀錄（/history）、問題串（/threads）
  src/app/(open)/         不用登入的頁面：抽牌（/）、訪客的結果（/readings/guest）、牌義（/cards、/cards/<id>，build 時靜態產生）
  src/app/(auth)/         登入、註冊
  public/cards/           78 張卡面（600px webp）＋ 牌背
packages/tarot-content/   78 張牌、牌陣、抽牌演算法 —— 前後端共用的唯一正本
e2e/                      使用者流程的 e2e（Playwright），見下面「e2e」
```

改前端之前先看 [`apps/web/AGENTS.md`](apps/web/AGENTS.md)：Next 16 跟訓練資料裡的差很多，要讀套件自帶的文件。

## 本機跑起來

需要 Node 22（`nvm use`，要 22.14 以上：更舊的 corepack 抓不到 pnpm 10）、Docker。

```bash
nvm use
corepack enable
pnpm install
cp .env.example .env        # 用 `openssl rand -base64 32` 填 BETTER_AUTH_SECRET
pnpm db:up                  # 起本機的 postgres:17（port 5433）
pnpm --filter @tarot/api exec prisma migrate dev
pnpm --filter @tarot/api exec prisma generate
pnpm dev                    # 前後端一起起來 → http://localhost:3000（只要後端：pnpm dev:api）
```

常用：

```bash
pnpm typecheck                           # 前端會順便檢查後端的型別，所以後端要先 prisma generate 過
pnpm test                                # API 的整合測試跑在真的 Postgres 上，要先 pnpm db:up
```

整合測試用同一台 Postgres 裡另一個叫 `tarot_test` 的資料庫（自己建、自己套 migration、每條測試前清空），
不碰開發用的 `tarot`。CI 用 `TEST_DATABASE_URL` 指到別台；名字不是 `_test` 結尾會拒跑。

## e2e

用 Playwright 在瀏覽器裡測使用者流程：註冊登入、一般問答的每個牌陣、結果頁的按鈕、先列好題目、歷史紀錄、重問提醒、訪客模式（含「問題跟牌沒有送到後端」）。
不測 AI（e2e 的後端不設 `ANTHROPIC_API_KEY`，不會打到 Claude）、Google 登入。程式在 `e2e/`。

```bash
pnpm db:up                                              # 跟整合測試同一台 Postgres，e2e 用另一個資料庫 tarot_e2e
pnpm --filter @tarot/e2e exec playwright install --only-shell chromium   # 第一次：下載 headless chromium
pnpm e2e                                                # build 前端、起前後端、跑全部
pnpm e2e tests/history.spec.ts                          # 只跑一個檔（路徑從 e2e/ 算）
E2E_SKIP_BUILD=1 pnpm e2e                               # 沿用上一次 e2e 的 build（只改了測試、沒改前端的時候）
pnpm --filter @tarot/e2e exec playwright show-report    # 看報告，失敗的有截圖與 trace
```

- 前後端由 Playwright 自己起：後端 8790、前端 3210（`E2E_API_PORT`／`E2E_WEB_PORT` 可以改），不撞開發用的 3000／8787，dev server 開著也能跑。
  前端照線上的方式跑 `next build` 的 standalone 產物。
- 每次跑之前清空 `tarot_e2e`、套 migration（名字不是 `_e2e` 結尾會拒跑）；CI 用 `E2E_DATABASE_URL` 指到自己起的 postgres。
- 寫新測試：從 `e2e/support/fixtures.ts` import `test`，有 `registerUser`（API 註冊並登入，可以給很長的名字）、
  `api`（直接造紀錄、問題串）、`drawPage`（抽牌頁的操作）。畫面上的文字集中在 `e2e/support/ui-text.ts`。
- API 做不出來的狀態（例如不呼叫 AI 就有一份整串分析），用 `e2e/support/db.ts` 直接寫 e2e 的資料庫。

## API

前後端同網域，全部在 `/api` 底下。除了 health、auth-providers、features、visitor 與 `/api/auth/*`，都要登入（沒登入回 401）。

訪客（沒登入）抽牌不經過後端：牌在瀏覽器裡用 `@tarot/content` 的同一支 `draw` 抽，問題跟牌都不上傳（[ADR 0001](docs/adr/0001-guest-draws-stay-in-browser.md)）。只有 `POST /api/readings/guest` 會收到訪客的那一次，而且要他自己按了「登入看 AI 解讀」、登入之後才送。

| 路徑 | 說明 |
| ------ | ------ |
| `GET /api/health` | 活著就回 `{"status":"ok"}`，不碰資料庫 |
| `GET /api/auth-providers` | 有哪些登入方式：`{ google }`（後端兩個 `GOOGLE_*` 都設了才是 `true`）。登入、註冊頁照這個決定要不要顯示「使用 Google 登入」 |
| `GET /api/features` | 登入之後有沒有 AI 可以用：`{ ai, aiDailyLimit }`（`ai` 是有設 `ANTHROPIC_API_KEY` 而且預設上限不是 0；`aiDailyLimit` 是一般帳號一天幾次）。訪客的結果頁照這個決定要不要放「登入看 AI 解讀」 |
| `/api/auth/*` | Better Auth：`POST sign-up/email`、`POST sign-in/email`、`POST sign-in/social`（Google）、`POST sign-out`、`GET get-session` |
| `GET /api/me` | 目前登入的人：`{ id, displayName, email, ai, aiUsage: { used, limit }, isAdmin }`（`id` 是 `app_user.id`；`ai` 是能不能用 AI；`aiUsage` 是今天用了幾次、上限，`limit` 是 `null`＝不限；鏡像版的 `isAdmin` 一律是 `false`） |
| `GET /api/visitor` | 不用登入。內容同 `/api/me`，沒登入回 `null`（200）。不用登入的頁面（抽牌、牌義）用這支問登入狀態，訪客才不會在 console 看到一條 401 |
| `POST /api/readings` | 抽牌並存成一筆紀錄（後端抽、抽完就存）：body `{ spreadType, question?, threadId?, continueFrom?, useReversals? }`，回 201 與整筆紀錄。`threadId`＝加進那個問題串；`continueFrom`＝接續那一筆（它在串裡就加進同一串，不在就兩筆一起開新串）；兩個只能給一個。`useReversals`＝這次用不用逆位，沒帶＝`true`；`false` 時每張牌（含補助牌）都是正位 |
| `POST /api/readings/guest` | 把訪客在瀏覽器裡抽的那一次存成紀錄（牌是瀏覽器傳上來的）：body `{ spreadType, question?, useReversals, cards: [{ positionIndex, cardId, isReversed, support: { cardId, isReversed }, label? }] }`，回 201 與整筆紀錄。只檢查形狀（張數與位置對得上牌陣、主牌補助牌都不重複、不用逆位就不能有逆位），不合就 400；牌是不是真的隨機抽的驗不出來，偽造只騙到自己 |
| `GET /api/readings` | 自己的紀錄，新的在前：`?page=1&pageSize=10`（上限 50），回 `{ items, totalCount, page, pageSize }`。`?q=` 搜尋問題（不分大小寫）或牌名（中英文） |
| `GET /api/readings/:id` | 單筆 |
| `DELETE /api/readings/:id` | 刪除（軟刪除），回 204 |
| `PUT /api/readings/:id/afterword` | 寫後記（事後補寫的「後來怎麼樣」，隨時可以改）：body `{ afterword }`（1000 字內，前後空白去掉；空字串或 `null`＝刪掉），回 200 與整筆紀錄。內容跟原本一樣就不算改。只有整串分析與整串追問讀後記，單筆解讀不讀；新增、修改、刪掉都會讓存起來的整串分析過期 |
| `POST /api/readings/:id/interpret` | AI 解讀（SSE 串流）。解讀過就直接回存檔的內容，不再呼叫 AI |
| `GET /api/readings/:id/messages` | 解讀後的追問紀錄，舊的在前：`{ items: [{ id, role, content, createdAt }] }` |
| `POST /api/readings/:id/messages` | 追問（SSE 串流）：body `{ content, retry? }`（1000 字內），要先解讀過。`retry: true`＝同一個問題剛剛沒拿到回答（AI 失敗、連線斷了）要重試：問題存過就不再存一次；回答其實已經存好就直接回放，不花額度 |
| `GET /api/threads` | 問題串列表，最近動過的在前：`{ items: [{ id, title, createdAt, updatedAt, readingCount, firstReadingAt, lastReadingAt, analysis: "none"\|"fresh"\|"stale" }] }` |
| `POST /api/threads` | 開新串：body `{ title?, readingIds? }`（沒給名字就用最舊那筆的問題），回 201 |
| `GET /api/threads/:id` | 單一個串：`{ id, title, …, readings: [紀錄，舊的在前], analysis: { id, content, purpose, createdAt, readingIds, stale, staleReasons } \| null }`。`staleReasons` 是過期的原因：`members`（成員變了）、`note`（分析之後改了補充說明）、`afterword`（分析之後新增、修改或刪掉後記），沒過期是空陣列 |
| `PATCH /api/threads/:id` | 改名：body `{ title }`（100 字內） |
| `DELETE /api/threads/:id` | 刪串（軟刪除），紀錄留著、只是不再串在一起，回 204 |
| `PUT /api/threads/:id/members` | 多題解讀的勾選：body `{ readingIds }` 就是串的新成員，沒勾的移出（紀錄留著）、別的串裡的搬過來 |
| `PUT /api/threads/:id/readings/:readingId` | 把一筆紀錄加進串（已經在別的串就搬過來） |
| `DELETE /api/threads/:id/readings/:readingId` | 把一筆紀錄移出串，回 204 |
| `POST /api/threads/:id/analyze` | 多題解讀＝整串一起分析（SSE 串流）：body `{ purpose? }`（這次一起看的用意，300 字內；沒給沿用上一次、空字串清掉）。沒過期（見上面的 `staleReasons`）、用意也一樣就直接回存檔；否則呼叫 AI、多存一份新的。過期不會自動重跑，要使用者自己按。至少要兩筆 |
| `GET /api/threads/:id/messages` | 最新一次整串分析底下的追問 |
| `POST /api/threads/:id/messages` | 整串追問（SSE 串流）：body `{ content, retry? }`，要先分析過。`retry` 同單筆追問 |

一筆紀錄長這樣：`{ id, spreadType, question, createdAt, cards: [{ positionIndex, cardId, isReversed }], interpretation, threadId, useReversals }`（`interpretation` 沒解讀過是 `null`；`threadId` 不在問題串裡是 `null`；`useReversals` 是這次有沒有用逆位，這個欄位上線前的紀錄都是 `true`）。
還有 `afterword`（後記，沒寫是 `null`）與 `afterwordUpdatedAt`（後記最後改的時間，刪掉也算改；從來沒寫過是 `null`）。
牌名、牌義、位置的意思不在回應裡，前端拿 `cardId`／`spreadType` 去 `@tarot/content` 查 —— 內容只有一份。

錯誤一律回 `{ code, message }`（跟 Better Auth 同一個形狀），前端照 `code` 判斷：

| 狀態 | `code` | 什麼時候 |
| ------ | ------ | ------ |
| 400 | `INVALID_REQUEST` | 輸入沒過 zod（牌陣不存在、問題超過 500 字、id 不是 UUID…）或 JSON 格式壞掉 |
| 401 | `UNAUTHORIZED` | 沒登入或 session 過期 |
| 404 | `NOT_FOUND` | 紀錄不存在、不是你的、已經刪掉（三種一樣，不透露那筆存不存在） |
| 500 | `INTERNAL_ERROR` | 後端出錯，細節只記在後端 log |
| 400 | `INTERPRET_FIRST` | 還沒解讀就追問 |
| 403 | `AI_NOT_ALLOWED` | 這個人的每日上限被設成 0 |
| 409 | `AI_IN_PROGRESS` | 同一筆紀錄（或同一個問題串）已經有 AI 在回（連點兩下、開兩個分頁） |
| 409 | `THREAD_FULL` | 問題串的筆數到上限 |
| 400 | `THREAD_TOO_SHORT` | 問題串不到兩筆就要整串分析 |
| 400 | `ANALYZE_FIRST` | 還沒整串分析就追問 |
| 429 | `AI_DAILY_LIMIT` | 今天（台北時間，午夜歸零）的 AI 回覆數（單筆解讀＋追問＋整串分析＋整串追問合計）到了上限 `AI_DAILY_LIMIT` |
| 429 | `RATE_LIMITED` | 一分鐘內請求太多（依人、依 IP 各算一份） |
| 503 | `AI_UNAVAILABLE` | 沒設 `ANTHROPIC_API_KEY`，或後端正在關機換版（等幾秒再試） |

AI 的兩支 POST 回 `text/event-stream`，每個 event 一行 `data: {JSON}`：`{"delta":"文字"}`、`{"reset":true}`（模型中途換手，前面的字作廢）、
`{"done":true}`（結束）、`{"error":"訊息","code":"AI_UNAVAILABLE|AI_REFUSED|INTERNAL_ERROR"}`（串流開始後的錯誤只能這樣傳）。
瀏覽器中途關掉，後端照樣寫完、存檔。部署換版時後端收到 SIGTERM 會先等正在寫的回覆寫完（最多 25 秒），來不及的把額度退回去才結束（`apps/api/src/index.ts`）。
呼叫 Claude 的地方只有 [`ai/claude.ts`](apps/api/src/ai/claude.ts)（串流、prompt cache、被安全分類器擋下時自動換模型重跑）；鏡像裡的 [`ai/prompts.ts`](apps/api/src/ai/prompts.ts) 是範例提示詞。

## 注意

- **Prisma 鎖 7.10.0**：npm 的 `latest` 已經指向 8.x 的 RC。
- **TypeScript 鎖 6.0.3**：`latest` 是 7.x（Go 原生版），生態相容性還沒驗。
- Prisma 7 的 `migrate dev` 不會自動跑 `generate`，改完 schema 兩個都要跑。
- 牌的 id 與牌陣的 key **永不改名**：資料庫存的就是這些字串。
