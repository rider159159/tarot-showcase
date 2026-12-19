// 【鏡像版】78 張的結構欄位都在；牌義只有 major_00_fool、major_01_magician、major_02_high_priestess 保留原文當範例，其他換成依關鍵字產生的一句話。
// 牌的 id 一旦定下來永不改名：占卜紀錄存的就是它（票 09）。
import type { TarotCard } from './types';

export const minorArcana = [
	// ===== 權杖 (Wands) =====
	{
		id: 'minor_wands_01_ace',
		name: 'Ace of Wands',
		nameCht: '權杖一',
		arcana: 'minor',
		suit: 'wands',
		number: 1,
		meaningUpright: '權杖一正位：靈感、新機會、創造力、熱情、開始。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '權杖一逆位：靈感、新機會、創造力、熱情、開始的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['靈感', '新機會', '創造力', '熱情', '開始']
	},
	{
		id: 'minor_wands_02',
		name: 'Two of Wands',
		nameCht: '權杖二',
		arcana: 'minor',
		suit: 'wands',
		number: 2,
		meaningUpright: '權杖二正位：規劃、決策、展望、野心、選擇。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '權杖二逆位：規劃、決策、展望、野心、選擇的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['規劃', '決策', '展望', '野心', '選擇']
	},
	{
		id: 'minor_wands_03',
		name: 'Three of Wands',
		nameCht: '權杖三',
		arcana: 'minor',
		suit: 'wands',
		number: 3,
		meaningUpright: '權杖三正位：擴展、遠見、進步、機會、領導。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '權杖三逆位：擴展、遠見、進步、機會、領導的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['擴展', '遠見', '進步', '機會', '領導']
	},
	{
		id: 'minor_wands_04',
		name: 'Four of Wands',
		nameCht: '權杖四',
		arcana: 'minor',
		suit: 'wands',
		number: 4,
		meaningUpright: '權杖四正位：慶祝、和諧、家庭、里程碑、穩定。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '權杖四逆位：慶祝、和諧、家庭、里程碑、穩定的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['慶祝', '和諧', '家庭', '里程碑', '穩定']
	},
	{
		id: 'minor_wands_05',
		name: 'Five of Wands',
		nameCht: '權杖五',
		arcana: 'minor',
		suit: 'wands',
		number: 5,
		meaningUpright: '權杖五正位：競爭、衝突、挑戰、角力、成長。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '權杖五逆位：競爭、衝突、挑戰、角力、成長的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['競爭', '衝突', '挑戰', '角力', '成長']
	},
	{
		id: 'minor_wands_06',
		name: 'Six of Wands',
		nameCht: '權杖六',
		arcana: 'minor',
		suit: 'wands',
		number: 6,
		meaningUpright: '權杖六正位：勝利、榮耀、認可、自信、成功。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '權杖六逆位：勝利、榮耀、認可、自信、成功的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['勝利', '榮耀', '認可', '自信', '成功']
	},
	{
		id: 'minor_wands_07',
		name: 'Seven of Wands',
		nameCht: '權杖七',
		arcana: 'minor',
		suit: 'wands',
		number: 7,
		meaningUpright: '權杖七正位：堅守、防禦、勇氣、堅持、捍衛。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '權杖七逆位：堅守、防禦、勇氣、堅持、捍衛的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['堅守', '防禦', '勇氣', '堅持', '捍衛']
	},
	{
		id: 'minor_wands_08',
		name: 'Eight of Wands',
		nameCht: '權杖八',
		arcana: 'minor',
		suit: 'wands',
		number: 8,
		meaningUpright: '權杖八正位：迅速、進展、消息、旅行、動力。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '權杖八逆位：迅速、進展、消息、旅行、動力的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['迅速', '進展', '消息', '旅行', '動力']
	},
	{
		id: 'minor_wands_09',
		name: 'Nine of Wands',
		nameCht: '權杖九',
		arcana: 'minor',
		suit: 'wands',
		number: 9,
		meaningUpright: '權杖九正位：堅韌、毅力、考驗、警惕、堅持。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '權杖九逆位：堅韌、毅力、考驗、警惕、堅持的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['堅韌', '毅力', '考驗', '警惕', '堅持']
	},
	{
		id: 'minor_wands_10',
		name: 'Ten of Wands',
		nameCht: '權杖十',
		arcana: 'minor',
		suit: 'wands',
		number: 10,
		meaningUpright: '權杖十正位：負擔、責任、壓力、努力、堅持。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '權杖十逆位：負擔、責任、壓力、努力、堅持的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['負擔', '責任', '壓力', '努力', '堅持']
	},
	{
		id: 'minor_wands_11_page',
		name: 'Page of Wands',
		nameCht: '權杖侍者',
		arcana: 'minor',
		suit: 'wands',
		number: 11,
		meaningUpright: '權杖侍者正位：探索、熱忱、好奇、訊息、冒險。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '權杖侍者逆位：探索、熱忱、好奇、訊息、冒險的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['探索', '熱忱', '好奇', '訊息', '冒險']
	},
	{
		id: 'minor_wands_12_knight',
		name: 'Knight of Wands',
		nameCht: '權杖騎士',
		arcana: 'minor',
		suit: 'wands',
		number: 12,
		meaningUpright: '權杖騎士正位：冒險、衝勁、熱情、大膽、魅力。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '權杖騎士逆位：冒險、衝勁、熱情、大膽、魅力的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['冒險', '衝勁', '熱情', '大膽', '魅力']
	},
	{
		id: 'minor_wands_13_queen',
		name: 'Queen of Wands',
		nameCht: '權杖王后',
		arcana: 'minor',
		suit: 'wands',
		number: 13,
		meaningUpright: '權杖王后正位：自信、獨立、溫暖、決斷、魅力。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '權杖王后逆位：自信、獨立、溫暖、決斷、魅力的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['自信', '獨立', '溫暖', '決斷', '魅力']
	},
	{
		id: 'minor_wands_14_king',
		name: 'King of Wands',
		nameCht: '權杖國王',
		arcana: 'minor',
		suit: 'wands',
		number: 14,
		meaningUpright: '權杖國王正位：領袖、遠見、創業、激勵、行動。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '權杖國王逆位：領袖、遠見、創業、激勵、行動的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['領袖', '遠見', '創業', '激勵', '行動']
	},

	// ===== 聖杯 (Cups) =====
	{
		id: 'minor_cups_01_ace',
		name: 'Ace of Cups',
		nameCht: '聖杯一',
		arcana: 'minor',
		suit: 'cups',
		number: 1,
		meaningUpright: '聖杯一正位：新感情、愛、情感、直覺、喜悅。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '聖杯一逆位：新感情、愛、情感、直覺、喜悅的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['新感情', '愛', '情感', '直覺', '喜悅']
	},
	{
		id: 'minor_cups_02',
		name: 'Two of Cups',
		nameCht: '聖杯二',
		arcana: 'minor',
		suit: 'cups',
		number: 2,
		meaningUpright: '聖杯二正位：夥伴、吸引、連結、和諧、承諾。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '聖杯二逆位：夥伴、吸引、連結、和諧、承諾的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['夥伴', '吸引', '連結', '和諧', '承諾']
	},
	{
		id: 'minor_cups_03',
		name: 'Three of Cups',
		nameCht: '聖杯三',
		arcana: 'minor',
		suit: 'cups',
		number: 3,
		meaningUpright: '聖杯三正位：友誼、歡慶、社交、合作、團聚。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '聖杯三逆位：友誼、歡慶、社交、合作、團聚的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['友誼', '歡慶', '社交', '合作', '團聚']
	},
	{
		id: 'minor_cups_04',
		name: 'Four of Cups',
		nameCht: '聖杯四',
		arcana: 'minor',
		suit: 'cups',
		number: 4,
		meaningUpright: '聖杯四正位：冷漠、不滿、沉思、忽視、內省。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '聖杯四逆位：冷漠、不滿、沉思、忽視、內省的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['冷漠', '不滿', '沉思', '忽視', '內省']
	},
	{
		id: 'minor_cups_05',
		name: 'Five of Cups',
		nameCht: '聖杯五',
		arcana: 'minor',
		suit: 'cups',
		number: 5,
		meaningUpright: '聖杯五正位：失落、悲傷、悔恨、哀悼、放下。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '聖杯五逆位：失落、悲傷、悔恨、哀悼、放下的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['失落', '悲傷', '悔恨', '哀悼', '放下']
	},
	{
		id: 'minor_cups_06',
		name: 'Six of Cups',
		nameCht: '聖杯六',
		arcana: 'minor',
		suit: 'cups',
		number: 6,
		meaningUpright: '聖杯六正位：回憶、童年、純真、懷舊、善意。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '聖杯六逆位：回憶、童年、純真、懷舊、善意的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['回憶', '童年', '純真', '懷舊', '善意']
	},
	{
		id: 'minor_cups_07',
		name: 'Seven of Cups',
		nameCht: '聖杯七',
		arcana: 'minor',
		suit: 'cups',
		number: 7,
		meaningUpright: '聖杯七正位：幻想、選擇、白日夢、誘惑、想像。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '聖杯七逆位：幻想、選擇、白日夢、誘惑、想像的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['幻想', '選擇', '白日夢', '誘惑', '想像']
	},
	{
		id: 'minor_cups_08',
		name: 'Eight of Cups',
		nameCht: '聖杯八',
		arcana: 'minor',
		suit: 'cups',
		number: 8,
		meaningUpright: '聖杯八正位：離開、放棄、尋找、失望、旅程。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '聖杯八逆位：離開、放棄、尋找、失望、旅程的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['離開', '放棄', '尋找', '失望', '旅程']
	},
	{
		id: 'minor_cups_09',
		name: 'Nine of Cups',
		nameCht: '聖杯九',
		arcana: 'minor',
		suit: 'cups',
		number: 9,
		meaningUpright: '聖杯九正位：願望、滿足、幸福、享受、感恩。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '聖杯九逆位：願望、滿足、幸福、享受、感恩的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['願望', '滿足', '幸福', '享受', '感恩']
	},
	{
		id: 'minor_cups_10',
		name: 'Ten of Cups',
		nameCht: '聖杯十',
		arcana: 'minor',
		suit: 'cups',
		number: 10,
		meaningUpright: '聖杯十正位：美滿、家庭、和諧、圓滿、歸屬。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '聖杯十逆位：美滿、家庭、和諧、圓滿、歸屬的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['美滿', '家庭', '和諧', '圓滿', '歸屬']
	},
	{
		id: 'minor_cups_11_page',
		name: 'Page of Cups',
		nameCht: '聖杯侍者',
		arcana: 'minor',
		suit: 'cups',
		number: 11,
		meaningUpright: '聖杯侍者正位：創意、直覺、夢想、溫柔、敏感。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '聖杯侍者逆位：創意、直覺、夢想、溫柔、敏感的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['創意', '直覺', '夢想', '溫柔', '敏感']
	},
	{
		id: 'minor_cups_12_knight',
		name: 'Knight of Cups',
		nameCht: '聖杯騎士',
		arcana: 'minor',
		suit: 'cups',
		number: 12,
		meaningUpright: '聖杯騎士正位：浪漫、追求、魅力、想像、理想。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '聖杯騎士逆位：浪漫、追求、魅力、想像、理想的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['浪漫', '追求', '魅力', '想像', '理想']
	},
	{
		id: 'minor_cups_13_queen',
		name: 'Queen of Cups',
		nameCht: '聖杯王后',
		arcana: 'minor',
		suit: 'cups',
		number: 13,
		meaningUpright: '聖杯王后正位：同理心、直覺、成熟、關懷、療癒。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '聖杯王后逆位：同理心、直覺、成熟、關懷、療癒的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['同理心', '直覺', '成熟', '關懷', '療癒']
	},
	{
		id: 'minor_cups_14_king',
		name: 'King of Cups',
		nameCht: '聖杯國王',
		arcana: 'minor',
		suit: 'cups',
		number: 14,
		meaningUpright: '聖杯國王正位：平衡、智慧、外交、包容、掌控。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '聖杯國王逆位：平衡、智慧、外交、包容、掌控的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['平衡', '智慧', '外交', '包容', '掌控']
	},

	// ===== 寶劍 (Swords) =====
	{
		id: 'minor_swords_01_ace',
		name: 'Ace of Swords',
		nameCht: '寶劍一',
		arcana: 'minor',
		suit: 'swords',
		number: 1,
		meaningUpright: '寶劍一正位：突破、清晰、真相、思維、洞察。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '寶劍一逆位：突破、清晰、真相、思維、洞察的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['突破', '清晰', '真相', '思維', '洞察']
	},
	{
		id: 'minor_swords_02',
		name: 'Two of Swords',
		nameCht: '寶劍二',
		arcana: 'minor',
		suit: 'swords',
		number: 2,
		meaningUpright: '寶劍二正位：抉擇、僵局、逃避、平衡、封閉。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '寶劍二逆位：抉擇、僵局、逃避、平衡、封閉的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['抉擇', '僵局', '逃避', '平衡', '封閉']
	},
	{
		id: 'minor_swords_03',
		name: 'Three of Swords',
		nameCht: '寶劍三',
		arcana: 'minor',
		suit: 'swords',
		number: 3,
		meaningUpright: '寶劍三正位：心碎、痛苦、悲傷、背叛、失去。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '寶劍三逆位：心碎、痛苦、悲傷、背叛、失去的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['心碎', '痛苦', '悲傷', '背叛', '失去']
	},
	{
		id: 'minor_swords_04',
		name: 'Four of Swords',
		nameCht: '寶劍四',
		arcana: 'minor',
		suit: 'swords',
		number: 4,
		meaningUpright: '寶劍四正位：休息、恢復、冥想、退隱、充電。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '寶劍四逆位：休息、恢復、冥想、退隱、充電的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['休息', '恢復', '冥想', '退隱', '充電']
	},
	{
		id: 'minor_swords_05',
		name: 'Five of Swords',
		nameCht: '寶劍五',
		arcana: 'minor',
		suit: 'swords',
		number: 5,
		meaningUpright: '寶劍五正位：衝突、爭執、自私、代價、反思。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '寶劍五逆位：衝突、爭執、自私、代價、反思的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['衝突', '爭執', '自私', '代價', '反思']
	},
	{
		id: 'minor_swords_06',
		name: 'Six of Swords',
		nameCht: '寶劍六',
		arcana: 'minor',
		suit: 'swords',
		number: 6,
		meaningUpright: '寶劍六正位：過渡、離開、轉變、旅行、安寧。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '寶劍六逆位：過渡、離開、轉變、旅行、安寧的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['過渡', '離開', '轉變', '旅行', '安寧']
	},
	{
		id: 'minor_swords_07',
		name: 'Seven of Swords',
		nameCht: '寶劍七',
		arcana: 'minor',
		suit: 'swords',
		number: 7,
		meaningUpright: '寶劍七正位：策略、欺騙、隱瞞、獨行、智取。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '寶劍七逆位：策略、欺騙、隱瞞、獨行、智取的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['策略', '欺騙', '隱瞞', '獨行', '智取']
	},
	{
		id: 'minor_swords_08',
		name: 'Eight of Swords',
		nameCht: '寶劍八',
		arcana: 'minor',
		suit: 'swords',
		number: 8,
		meaningUpright: '寶劍八正位：受困、限制、無力、自我設限、焦慮。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '寶劍八逆位：受困、限制、無力、自我設限、焦慮的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['受困', '限制', '無力', '自我設限', '焦慮']
	},
	{
		id: 'minor_swords_09',
		name: 'Nine of Swords',
		nameCht: '寶劍九',
		arcana: 'minor',
		suit: 'swords',
		number: 9,
		meaningUpright: '寶劍九正位：焦慮、噩夢、擔憂、失眠、恐懼。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '寶劍九逆位：焦慮、噩夢、擔憂、失眠、恐懼的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['焦慮', '噩夢', '擔憂', '失眠', '恐懼']
	},
	{
		id: 'minor_swords_10',
		name: 'Ten of Swords',
		nameCht: '寶劍十',
		arcana: 'minor',
		suit: 'swords',
		number: 10,
		meaningUpright: '寶劍十正位：終結、崩潰、觸底、結束、重生。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '寶劍十逆位：終結、崩潰、觸底、結束、重生的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['終結', '崩潰', '觸底', '結束', '重生']
	},
	{
		id: 'minor_swords_11_page',
		name: 'Page of Swords',
		nameCht: '寶劍侍者',
		arcana: 'minor',
		suit: 'swords',
		number: 11,
		meaningUpright: '寶劍侍者正位：好奇、求知、觀察、直言、敏銳。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '寶劍侍者逆位：好奇、求知、觀察、直言、敏銳的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['好奇', '求知', '觀察', '直言', '敏銳']
	},
	{
		id: 'minor_swords_12_knight',
		name: 'Knight of Swords',
		nameCht: '寶劍騎士',
		arcana: 'minor',
		suit: 'swords',
		number: 12,
		meaningUpright: '寶劍騎士正位：果斷、快速、直接、雄心、敏捷。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '寶劍騎士逆位：果斷、快速、直接、雄心、敏捷的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['果斷', '快速', '直接', '雄心', '敏捷']
	},
	{
		id: 'minor_swords_13_queen',
		name: 'Queen of Swords',
		nameCht: '寶劍王后',
		arcana: 'minor',
		suit: 'swords',
		number: 13,
		meaningUpright: '寶劍王后正位：獨立、判斷、公正、智慧、直率。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '寶劍王后逆位：獨立、判斷、公正、智慧、直率的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['獨立', '判斷', '公正', '智慧', '直率']
	},
	{
		id: 'minor_swords_14_king',
		name: 'King of Swords',
		nameCht: '寶劍國王',
		arcana: 'minor',
		suit: 'swords',
		number: 14,
		meaningUpright: '寶劍國王正位：理性、公正、知識、分析、真理。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '寶劍國王逆位：理性、公正、知識、分析、真理的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['理性', '公正', '知識', '分析', '真理']
	},

	// ===== 錢幣 (Pentacles) =====
	{
		id: 'minor_pentacles_01_ace',
		name: 'Ace of Pentacles',
		nameCht: '錢幣一',
		arcana: 'minor',
		suit: 'pentacles',
		number: 1,
		meaningUpright: '錢幣一正位：機會、豐盛、繁榮、收穫、物質。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '錢幣一逆位：機會、豐盛、繁榮、收穫、物質的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['機會', '豐盛', '繁榮', '收穫', '物質']
	},
	{
		id: 'minor_pentacles_02',
		name: 'Two of Pentacles',
		nameCht: '錢幣二',
		arcana: 'minor',
		suit: 'pentacles',
		number: 2,
		meaningUpright: '錢幣二正位：平衡、適應、多工、靈活、排序。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '錢幣二逆位：平衡、適應、多工、靈活、排序的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['平衡', '適應', '多工', '靈活', '排序']
	},
	{
		id: 'minor_pentacles_03',
		name: 'Three of Pentacles',
		nameCht: '錢幣三',
		arcana: 'minor',
		suit: 'pentacles',
		number: 3,
		meaningUpright: '錢幣三正位：合作、技藝、學習、品質、規劃。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '錢幣三逆位：合作、技藝、學習、品質、規劃的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['合作', '技藝', '學習', '品質', '規劃']
	},
	{
		id: 'minor_pentacles_04',
		name: 'Four of Pentacles',
		nameCht: '錢幣四',
		arcana: 'minor',
		suit: 'pentacles',
		number: 4,
		meaningUpright: '錢幣四正位：保守、儲蓄、安全、控制、穩定。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '錢幣四逆位：保守、儲蓄、安全、控制、穩定的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['保守', '儲蓄', '安全', '控制', '穩定']
	},
	{
		id: 'minor_pentacles_05',
		name: 'Five of Pentacles',
		nameCht: '錢幣五',
		arcana: 'minor',
		suit: 'pentacles',
		number: 5,
		meaningUpright: '錢幣五正位：困難、貧困、孤立、匱乏、援助。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '錢幣五逆位：困難、貧困、孤立、匱乏、援助的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['困難', '貧困', '孤立', '匱乏', '援助']
	},
	{
		id: 'minor_pentacles_06',
		name: 'Six of Pentacles',
		nameCht: '錢幣六',
		arcana: 'minor',
		suit: 'pentacles',
		number: 6,
		meaningUpright: '錢幣六正位：慷慨、施與受、分享、公平、善行。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '錢幣六逆位：慷慨、施與受、分享、公平、善行的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['慷慨', '施與受', '分享', '公平', '善行']
	},
	{
		id: 'minor_pentacles_07',
		name: 'Seven of Pentacles',
		nameCht: '錢幣七',
		arcana: 'minor',
		suit: 'pentacles',
		number: 7,
		meaningUpright: '錢幣七正位：耐心、投資、評估、反思、等待。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '錢幣七逆位：耐心、投資、評估、反思、等待的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['耐心', '投資', '評估', '反思', '等待']
	},
	{
		id: 'minor_pentacles_08',
		name: 'Eight of Pentacles',
		nameCht: '錢幣八',
		arcana: 'minor',
		suit: 'pentacles',
		number: 8,
		meaningUpright: '錢幣八正位：勤勉、精進、專注、學習、品質。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '錢幣八逆位：勤勉、精進、專注、學習、品質的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['勤勉', '精進', '專注', '學習', '品質']
	},
	{
		id: 'minor_pentacles_09',
		name: 'Nine of Pentacles',
		nameCht: '錢幣九',
		arcana: 'minor',
		suit: 'pentacles',
		number: 9,
		meaningUpright: '錢幣九正位：富足、自給自足、優雅、成就、獨立。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '錢幣九逆位：富足、自給自足、優雅、成就、獨立的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['富足', '自給自足', '優雅', '成就', '獨立']
	},
	{
		id: 'minor_pentacles_10',
		name: 'Ten of Pentacles',
		nameCht: '錢幣十',
		arcana: 'minor',
		suit: 'pentacles',
		number: 10,
		meaningUpright: '錢幣十正位：財富、傳承、穩定、家族、圓滿。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '錢幣十逆位：財富、傳承、穩定、家族、圓滿的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['財富', '傳承', '穩定', '家族', '圓滿']
	},
	{
		id: 'minor_pentacles_11_page',
		name: 'Page of Pentacles',
		nameCht: '錢幣侍者',
		arcana: 'minor',
		suit: 'pentacles',
		number: 11,
		meaningUpright: '錢幣侍者正位：學習、技能、踏實、探索、規劃。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '錢幣侍者逆位：學習、技能、踏實、探索、規劃的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['學習', '技能', '踏實', '探索', '規劃']
	},
	{
		id: 'minor_pentacles_12_knight',
		name: 'Knight of Pentacles',
		nameCht: '錢幣騎士',
		arcana: 'minor',
		suit: 'pentacles',
		number: 12,
		meaningUpright: '錢幣騎士正位：勤奮、可靠、有條理、耐心、責任。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '錢幣騎士逆位：勤奮、可靠、有條理、耐心、責任的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['勤奮', '可靠', '有條理', '耐心', '責任']
	},
	{
		id: 'minor_pentacles_13_queen',
		name: 'Queen of Pentacles',
		nameCht: '錢幣王后',
		arcana: 'minor',
		suit: 'pentacles',
		number: 13,
		meaningUpright: '錢幣王后正位：務實、豐盛、照顧、理財、品質。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '錢幣王后逆位：務實、豐盛、照顧、理財、品質的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['務實', '豐盛', '照顧', '理財', '品質']
	},
	{
		id: 'minor_pentacles_14_king',
		name: 'King of Pentacles',
		nameCht: '錢幣國王',
		arcana: 'minor',
		suit: 'pentacles',
		number: 14,
		meaningUpright: '錢幣國王正位：財富、成功、穩健、豐盛、智慧。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '錢幣國王逆位：財富、成功、穩健、豐盛、智慧的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['財富', '成功', '穩健', '豐盛', '智慧']
	}
] as const satisfies readonly TarotCard[];
