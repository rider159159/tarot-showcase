import type { ReactNode } from 'react';
import { parseAiMarkdown, type Span } from '@/lib/ai-markdown';
import styles from './AiPanel.module.css';

function Spans({ spans }: { spans: Span[] }) {
	return spans.map((span, index) => (span.bold ? <strong key={index}>{span.text}</strong> : span.text));
}

/**
 * 把 AI 回覆畫成段落／粗體／條列（解析見 lib/ai-markdown.ts）。
 * cursor：串流中的游標，接在最後一塊的尾巴，看起來像字正在往下長。
 */
export function AiText({ text, cursor }: { text: string; cursor?: ReactNode }) {
	const blocks = parseAiMarkdown(text);
	const last = blocks.length - 1;

	return (
		<div className={styles.text}>
			{blocks.map((block, index) => {
				const tail = index === last ? cursor : null;
				switch (block.type) {
					case 'heading':
						return (
							<p key={index} className={styles.heading}>
								<Spans spans={block.spans} />
								{tail}
							</p>
						);
					case 'list': {
						const List = block.ordered ? 'ol' : 'ul';
						return (
							<List key={index}>
								{block.items.map((spans, itemIndex) => (
									<li key={itemIndex}>
										<Spans spans={spans} />
										{itemIndex === block.items.length - 1 && tail}
									</li>
								))}
							</List>
						);
					}
					case 'paragraph':
						return (
							<p key={index}>
								{block.lines.map((spans, lineIndex) => (
									<span key={lineIndex}>
										{lineIndex > 0 && <br />}
										<Spans spans={spans} />
									</span>
								))}
								{tail}
							</p>
						);
				}
			})}
			{blocks.length === 0 && cursor}
		</div>
	);
}
