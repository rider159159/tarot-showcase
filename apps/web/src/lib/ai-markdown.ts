/**
 * AI 回覆的極簡 markdown 解析：只認模型實際會寫的那幾種 —— 段落、`**粗體**`、`-`／`1.` 條列、`#` 標題。
 * 不用套件：只需要這幾種，而且輸出是資料結構、由 React 畫成元素，不會有 innerHTML 的注入問題。
 * 串流中文字會停在半路（例如 `**過去：世` 還沒收尾），沒成對的 `**` 直接拿掉，不讓符號閃出來。
 */

/** 一行裡的一段：粗體或一般文字 */
export interface Span {
	text: string;
	bold: boolean;
}

export type Block =
	| { type: 'paragraph'; lines: Span[][] }
	| { type: 'heading'; spans: Span[] }
	| { type: 'list'; ordered: boolean; items: Span[][] };

const LIST_ITEM = /^\s*(?:([-*•])|(\d+)[.、)])\s+(.*)$/;
const HEADING = /^\s*#{1,6}\s+(.*)$/;

/** 拆出粗體。`**` 成對才算；最後落單的那個（串流到一半）拿掉 */
export function parseInline(line: string): Span[] {
	const parts = line.split('**');
	// split 出來是偶數段＝`**` 有奇數個：最後一個沒收尾，把它跟後面那段當一般文字接回去
	if (parts.length % 2 === 0) {
		const dangling = parts.pop()!;
		parts[parts.length - 1] += dangling;
	}
	return parts
		.map((text, index) => ({ text, bold: index % 2 === 1 }))
		.filter((span) => span.text !== '');
}

export function parseAiMarkdown(source: string): Block[] {
	const blocks: Block[] = [];
	// 用 as：不然 TS 會把它窄化成 null，看不到 close() 在閉包裡改過它
	let current = null as Block | null;

	const close = () => {
		if (current) blocks.push(current);
		current = null;
	};

	for (const raw of source.replace(/\r\n?/g, '\n').split('\n')) {
		const line = raw.trimEnd();

		if (line.trim() === '') {
			close();
			continue;
		}

		const heading = HEADING.exec(line);
		if (heading) {
			close();
			blocks.push({ type: 'heading', spans: parseInline(heading[1] ?? '') });
			continue;
		}

		const item = LIST_ITEM.exec(line);
		if (item) {
			const ordered = item[2] !== undefined;
			const list: Block | null = current;
			if (list?.type === 'list' && list.ordered === ordered) {
				list.items.push(parseInline(item[3] ?? ''));
			} else {
				close();
				current = { type: 'list', ordered, items: [parseInline(item[3] ?? '')] };
			}
			continue;
		}

		const paragraph: Block | null = current;
		if (paragraph?.type === 'paragraph') {
			paragraph.lines.push(parseInline(line));
		} else {
			close();
			current = { type: 'paragraph', lines: [parseInline(line)] };
		}
	}
	close();
	return blocks;
}
