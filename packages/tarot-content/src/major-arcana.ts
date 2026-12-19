// 【鏡像版】78 張的結構欄位都在；牌義只有 major_00_fool、major_01_magician、major_02_high_priestess 保留原文當範例，其他換成依關鍵字產生的一句話。
// 牌的 id 一旦定下來永不改名：占卜紀錄存的就是它（票 09）。
import type { TarotCard } from './types';

export const majorArcana = [
	{
		id: 'major_00_fool',
		name: 'The Fool',
		nameCht: '愚者',
		arcana: 'major',
		number: 0,
		meaningUpright:
			'新的開始、冒險、自由、天真無邪、無限可能。代表一段旅程的起點，充滿信心地踏入未知，擁抱生命中的新機會。',
		meaningReversed:
			'魯莽、冒失、不計後果、猶豫不決、錯失良機。暗示缺乏規劃或過於天真，需要更謹慎地評估風險。',
		keywords: ['新開始', '冒險', '自由', '天真', '可能性']
	},
	{
		id: 'major_01_magician',
		name: 'The Magician',
		nameCht: '魔術師',
		arcana: 'major',
		number: 1,
		meaningUpright:
			'創造力、意志力、自信、技能、資源充足。你擁有實現目標所需的一切工具，現在是將想法付諸行動的時候。',
		meaningReversed:
			'操縱、欺騙、能力未發揮、缺乏方向。才能被浪費或被用於不正當的目的，需要重新審視自己的意圖。',
		keywords: ['創造力', '意志力', '自信', '技能', '行動']
	},
	{
		id: 'major_02_high_priestess',
		name: 'The High Priestess',
		nameCht: '女祭司',
		arcana: 'major',
		number: 2,
		meaningUpright:
			'直覺、潛意識、內在智慧、神秘、靜默。傾聽內心的聲音，答案隱藏在表象之下，耐心等待真相浮現。',
		meaningReversed:
			'忽視直覺、表面化、秘密被揭露、困惑。過度依賴理性而忽略內在感受，或有隱藏的資訊尚未被發現。',
		keywords: ['直覺', '潛意識', '智慧', '神秘', '耐心']
	},
	{
		id: 'major_03_empress',
		name: 'The Empress',
		nameCht: '皇后',
		arcana: 'major',
		number: 3,
		meaningUpright: '皇后正位：豐饒、母性、自然、滋養、創造。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '皇后逆位：豐饒、母性、自然、滋養、創造的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['豐饒', '母性', '自然', '滋養', '創造']
	},
	{
		id: 'major_04_emperor',
		name: 'The Emperor',
		nameCht: '皇帝',
		arcana: 'major',
		number: 4,
		meaningUpright: '皇帝正位：權威、結構、穩定、領導、紀律。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '皇帝逆位：權威、結構、穩定、領導、紀律的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['權威', '結構', '穩定', '領導', '紀律']
	},
	{
		id: 'major_05_hierophant',
		name: 'The Hierophant',
		nameCht: '教皇',
		arcana: 'major',
		number: 5,
		meaningUpright: '教皇正位：傳統、信仰、教導、體制、指引。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '教皇逆位：傳統、信仰、教導、體制、指引的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['傳統', '信仰', '教導', '體制', '指引']
	},
	{
		id: 'major_06_lovers',
		name: 'The Lovers',
		nameCht: '戀人',
		arcana: 'major',
		number: 6,
		meaningUpright: '戀人正位：愛情、和諧、選擇、關係、結合。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '戀人逆位：愛情、和諧、選擇、關係、結合的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['愛情', '和諧', '選擇', '關係', '結合']
	},
	{
		id: 'major_07_chariot',
		name: 'The Chariot',
		nameCht: '戰車',
		arcana: 'major',
		number: 7,
		meaningUpright: '戰車正位：勝利、決心、意志力、前進、克服。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '戰車逆位：勝利、決心、意志力、前進、克服的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['勝利', '決心', '意志力', '前進', '克服']
	},
	{
		id: 'major_08_strength',
		name: 'Strength',
		nameCht: '力量',
		arcana: 'major',
		number: 8,
		meaningUpright: '力量正位：內在力量、勇氣、耐心、堅強、自制。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '力量逆位：內在力量、勇氣、耐心、堅強、自制的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['內在力量', '勇氣', '耐心', '堅強', '自制']
	},
	{
		id: 'major_09_hermit',
		name: 'The Hermit',
		nameCht: '隱者',
		arcana: 'major',
		number: 9,
		meaningUpright: '隱者正位：內省、獨處、真理、智慧、沉思。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '隱者逆位：內省、獨處、真理、智慧、沉思的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['內省', '獨處', '真理', '智慧', '沉思']
	},
	{
		id: 'major_10_wheel_of_fortune',
		name: 'Wheel of Fortune',
		nameCht: '命運之輪',
		arcana: 'major',
		number: 10,
		meaningUpright: '命運之輪正位：命運、轉折、好運、循環、變化。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '命運之輪逆位：命運、轉折、好運、循環、變化的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['命運', '轉折', '好運', '循環', '變化']
	},
	{
		id: 'major_11_justice',
		name: 'Justice',
		nameCht: '正義',
		arcana: 'major',
		number: 11,
		meaningUpright: '正義正位：公正、真相、因果、平衡、誠實。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '正義逆位：公正、真相、因果、平衡、誠實的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['公正', '真相', '因果', '平衡', '誠實']
	},
	{
		id: 'major_12_hanged_man',
		name: 'The Hanged Man',
		nameCht: '倒吊人',
		arcana: 'major',
		number: 12,
		meaningUpright: '倒吊人正位：暫停、犧牲、新視角、放手、等待。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '倒吊人逆位：暫停、犧牲、新視角、放手、等待的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['暫停', '犧牲', '新視角', '放手', '等待']
	},
	{
		id: 'major_13_death',
		name: 'Death',
		nameCht: '死神',
		arcana: 'major',
		number: 13,
		meaningUpright: '死神正位：結束、轉變、蛻變、放下、新生。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '死神逆位：結束、轉變、蛻變、放下、新生的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['結束', '轉變', '蛻變', '放下', '新生']
	},
	{
		id: 'major_14_temperance',
		name: 'Temperance',
		nameCht: '節制',
		arcana: 'major',
		number: 14,
		meaningUpright: '節制正位：平衡、調和、耐心、中庸、療癒。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '節制逆位：平衡、調和、耐心、中庸、療癒的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['平衡', '調和', '耐心', '中庸', '療癒']
	},
	{
		id: 'major_15_devil',
		name: 'The Devil',
		nameCht: '惡魔',
		arcana: 'major',
		number: 15,
		meaningUpright: '惡魔正位：束縛、誘惑、物質、陰暗面、執著。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '惡魔逆位：束縛、誘惑、物質、陰暗面、執著的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['束縛', '誘惑', '物質', '陰暗面', '執著']
	},
	{
		id: 'major_16_tower',
		name: 'The Tower',
		nameCht: '塔',
		arcana: 'major',
		number: 16,
		meaningUpright: '塔正位：突變、崩塌、覺醒、解放、真相。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '塔逆位：突變、崩塌、覺醒、解放、真相的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['突變', '崩塌', '覺醒', '解放', '真相']
	},
	{
		id: 'major_17_star',
		name: 'The Star',
		nameCht: '星星',
		arcana: 'major',
		number: 17,
		meaningUpright: '星星正位：希望、靈感、平靜、信心、更新。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '星星逆位：希望、靈感、平靜、信心、更新的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['希望', '靈感', '平靜', '信心', '更新']
	},
	{
		id: 'major_18_moon',
		name: 'The Moon',
		nameCht: '月亮',
		arcana: 'major',
		number: 18,
		meaningUpright: '月亮正位：幻覺、恐懼、潛意識、不確定、直覺。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '月亮逆位：幻覺、恐懼、潛意識、不確定、直覺的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['幻覺', '恐懼', '潛意識', '不確定', '直覺']
	},
	{
		id: 'major_19_sun',
		name: 'The Sun',
		nameCht: '太陽',
		arcana: 'major',
		number: 19,
		meaningUpright: '太陽正位：快樂、成功、活力、光明、正面。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '太陽逆位：快樂、成功、活力、光明、正面的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['快樂', '成功', '活力', '光明', '正面']
	},
	{
		id: 'major_20_judgement',
		name: 'Judgement',
		nameCht: '審判',
		arcana: 'major',
		number: 20,
		meaningUpright: '審判正位：覺醒、重生、反思、召喚、審視。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '審判逆位：覺醒、重生、反思、召喚、審視的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['覺醒', '重生', '反思', '召喚', '審視']
	},
	{
		id: 'major_21_world',
		name: 'The World',
		nameCht: '世界',
		arcana: 'major',
		number: 21,
		meaningUpright: '世界正位：完成、圓滿、成就、整合、滿足。（鏡像版只放關鍵字，完整牌義未公開）',
		meaningReversed: '世界逆位：完成、圓滿、成就、整合、滿足的反面或受阻。（鏡像版只放關鍵字，完整牌義未公開）',
		keywords: ['完成', '圓滿', '成就', '整合', '滿足']
	}
] as const satisfies readonly TarotCard[];
