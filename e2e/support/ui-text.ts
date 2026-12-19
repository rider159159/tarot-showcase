// 測試用到的畫面文字全部集中在這裡。改了按鈕名稱、標籤，只要改這一個檔。
// 選擇器一律用 role／label 加這裡的文字，不靠 CSS class（CSS Modules 的 class 名稱每次 build 都會變）。
//
// 抽牌方式有兩種（GLOSSARY.md）：模擬抽牌（預設、會記住上次選的）、快速模式（舊名「一般問答」）。
// DrawPage.quickDraw／interactiveDraw 每次都會先明確點模式，不靠預設值。

export const ui = {
	nav: {
		draw: '抽牌',
		/** 牌義頁（/cards）：登入的人在抽牌後面，訪客的頁首只有「抽牌」、它跟「登入」 */
		cards: '牌義',
		/** 訪客的頁首（不用登入的頁面：抽牌、訪客的結果、牌義） */
		login: '登入',
		history: '歷史紀錄',
		threads: '問題串',
		logout: '登出'
	},
	auth: {
		/** 後端有設定 Google 才出現（GET /api/auth-providers） */
		google: '使用 Google 登入',
		/** Google 按鈕上面的分隔線 */
		or: '或',
		loginTitle: '登入',
		registerTitle: '註冊',
		displayName: '顯示名稱',
		email: '電子郵件',
		password: '密碼',
		confirmPassword: '確認密碼',
		loginButton: '登入',
		registerButton: '註冊',
		wrongPassword: '電子郵件或密碼錯誤'
	},
	draw: {
		title: '塔羅占卜',
		modeTabs: '抽牌模式',
		modes: {
			quick: '快速模式',
			interactive: '模擬抽牌'
		},
		question: '你的問題',
		thread: '問題串（選填）',
		submit: '抽牌',
		/** 六芒星的位置名稱輸入框（aria-label 是「位置 N（預設：…）」），n 從 1 開始 */
		positionLabel: (n: number) => `位置 ${n}（`,
		questionNote: '同一件事沒有新發展的話',
		questionRule: '問開放式、有範圍、主角是自己的問題',
		/** 選牌時「下一張：過去（1／3）」 */
		nextPosition: (label: string, n: number, total: number) => `下一張：${label}（${n}／${total}）`,
		/** 模擬抽牌的牌海（aria-label 是「牌海，點選 N 張」） */
		cardFan: '牌海',
		revealAll: '全部翻開',
		/** 模擬抽牌按下抽牌之後、牌海之前：靜心（可以跳過，跳過會記住）→ 自己按洗牌 */
		ritual: {
			calm: '深呼吸，心裡想著你的問題',
			skipCalm: '跳過',
			skipCalmNote: '按過一次，之後就不再出現',
			/** 跳過過靜心的人，抽牌表單最下面才有的小連結；按了換成確認的話 */
			reopenCalm: '重新開啟抽牌前的靜心',
			calmReopened: '好，下次抽牌前會先靜心。',
			shuffle: '洗牌'
		},
		repeatNote: '你最近問過一模一樣的問題',
		repeatLink: '看上次的解讀',
		plan: {
			toggle: '先列好題目',
			topic: '這組題目在問什麼',
			/** n 從 1 開始 */
			question: (n: number) => `第 ${n} 題`,
			add: '＋ 再加一題',
			start: '開始，抽第 1 題',
			draw: (n: number) => `抽第 ${n} 題`,
			progress: (n: number, total: number) => `第 ${n}／${total} 題`,
			drawn: (n: number, total: number) => `第 ${n}／${total} 題抽完了`,
			allDrawn: (total: number) => `${total} 題都抽完了`,
			/** 最後一題抽完的提示：沒開 AI 的帳號沒有「多題解讀」，指去問題串 */
			allDrawnNoAi: (total: number) => `${total} 題都抽完了，可以到問題串把它們放在一起看`,
			next: '下一題：'
		}
	},
	result: {
		/** 結果的標題，例如「單張牌 — 解讀結果」 */
		heading: (spreadName: string) => `${spreadName} — 解讀結果`,
		customPosition: '你自訂的位置',
		guide: '怎麼看這一頁？',
		/** 六芒星星形上的牌位（aria-label） */
		slotGroup: (spreadName: string) => `${spreadName}的牌位`,
		revealedSlot: (label: string) => `${label}：已翻開`,
		inThread: '已加入問題串',
		newQuestion: '問新的問題',
		anotherAngle: '換個角度問',
		history: '查看歷史',
		copy: '複製結果',
		/** 網址上的那一筆不存在、被刪掉、不是自己的 */
		notFound: '找不到這筆占卜紀錄，可能已經刪除了',
		/** 補助牌那一塊的 aria-label */
		support: '補助牌'
	},
	ai: {
		interpret: 'AI 解讀',
		multi: '多題解讀',
		analyzeThread: '整串一起解讀'
	},
	/** 訪客模式（抽牌流程規劃（未公開）「訪客」）：沒登入也能抽牌，牌在瀏覽器裡抽、不上傳 */
	guest: {
		/** 抽牌表單上面的說明 */
		formNote: '問題跟牌都不會上傳',
		/** 訪客的結果頁（/readings/guest）最上面那行 */
		resultNote: '這是沒登入抽的牌',
		/** 後端有開 AI 才有 */
		claim: '登入看 AI 解讀',
		/** 已經登入的人在訪客的結果頁 */
		save: '存成紀錄',
		missing: '這裡沒有抽牌結果。',
		/** 登入頁 */
		skipLogin: '先不登入，直接抽牌'
	},
	/** 逆位開關（抽牌表單）與沒用逆位那筆的一行小字（結果、歷史、問題串） */
	reversals: {
		toggle: '使用逆位',
		hint: '關掉的話，每張牌都是正位',
		resultNote: '這次沒有用逆位，每張牌都是正位。',
		upright: '（正位）',
		reversed: '（逆位）'
	},
	/** 牌義頁：列表（/cards）與單張（/cards/<id>）。分組名稱、牌名、牌義從 @tarot/content 來 */
	cards: {
		title: '牌義',
		jump: '跳到分組',
		upright: '正位',
		reversed: '逆位',
		keywords: '關鍵字',
		back: '← 回牌義列表',
		previous: (name: string) => `← 上一張：${name}`,
		next: (name: string) => `下一張：${name} →`,
		/** 結果裡牌名連結的 title（開新分頁） */
		linkTitle: (name: string) => `在新分頁看「${name}」的牌義`,
		/** 結果頁「怎麼看這一頁」多的那一條 */
		guide: '點牌名會在新分頁打開那張牌的牌義頁'
	},
	history: {
		title: '歷史紀錄',
		search: '搜尋紀錄',
		searchButton: '搜尋',
		found: (q: string, count: number) => `「${q}」找到 ${count} 筆`,
		notFound: (q: string) => `沒有符合「${q}」的紀錄`,
		empty: '還沒有抽牌紀錄',
		delete: '刪除此紀錄',
		/** 展開的那一筆：連到它自己的頁面（/readings/<id>） */
		openPage: '開啟完整頁面'
	},
	/** 後記（GLOSSARY.md「後記」）：歷史紀錄展開的那一筆、問題串的每一筆 */
	afterword: {
		/** 輸入框的標籤 */
		label: '後記',
		write: '寫後記',
		edit: '修改後記',
		save: '儲存後記',
		cancel: '取消',
		/** 歷史紀錄裡還沒寫的時候 */
		empty: '事情後來怎麼樣了？可以補寫在後記，之後隨時能改。',
		/** 歷史紀錄收合時的小標籤 */
		badge: '有後記',
		/** 整串分析因為後記改了而過期 */
		stale: '後記有更新，可以重新解讀',
		restart: '重新解讀',
		/** 問題串的「整串複製」（有後記就帶上） */
		threadCopy: '複製問題與牌陣'
	},
	thread: {
		timeline: (count: number) => `時間軸（${count} 筆）`
	}
} as const;
