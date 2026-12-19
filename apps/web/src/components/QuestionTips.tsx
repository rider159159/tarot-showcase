import styles from './QuestionTips.module.css';

/**
 * 問題的範例：示範「開放式、有範圍、主角是自己、一次一件事」（docs/reading-rules.md「問問題的規矩」第 1、2 條）。
 * 只給看、不能點來填：點一下就變成問題，等於問了一個不是自己的問題。
 */
export const QUESTION_EXAMPLES = [
	'接下來三個月，我在工作上最需要注意什麼？',
	'我可以怎麼改善跟家人的溝通？',
	'這段感情裡，我還沒看清楚的是什麼？'
] as const;

/** 比較不好問的寫法，跟為什麼 */
const AVOID = [
	{ question: '他愛不愛我？', why: '是非題，主角也是別人' },
	{ question: '我的工作跟感情會怎樣？', why: '一次問了兩件事' }
] as const;

/** 輸入問題底下：一行寫法提示，範例收在「看範例」裡。 */
export function QuestionTips() {
	return (
		<div className={styles.tips}>
			<p className={styles.rule}>問開放式、有範圍、主角是自己的問題，一次只問一件事。</p>
			<details className={styles.details}>
				<summary>看範例</summary>
				<p className={styles.heading}>可以這樣問</p>
				<ul className={styles.list}>
					{QUESTION_EXAMPLES.map((example) => (
						<li key={example}>{example}</li>
					))}
				</ul>
				<p className={styles.heading}>比較不好問</p>
				<ul className={styles.list}>
					{AVOID.map((item) => (
						<li key={item.question}>
							{item.question}
							<span className={styles.why}>（{item.why}）</span>
						</li>
					))}
				</ul>
			</details>
		</div>
	);
}
