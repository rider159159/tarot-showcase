import { getSpread, POSITION_LABEL_MAX, type PositionGroup, type SpreadKey } from '@tarot/content';
import styles from './PositionLabelsInput.module.css';

const GROUPS: { group: PositionGroup; title: string }[] = [
	{ group: 'upper', title: '上三角' },
	{ group: 'lower', title: '下三角' },
	{ group: 'center', title: '中心' }
];

/** 抽牌前的初始值：上三角先填好預設（時間軸，可以改），下三角與中心留空（灰字是預設，空著就用它） */
export function initialLabels(spreadType: SpreadKey): string[] {
	return getSpread(spreadType).positions.map((position) => (position.group === 'upper' ? position.label : ''));
}

/** 畫面上要顯示的名稱：有填就用填的，空的用預設 */
export function displayLabels(spreadType: SpreadKey, labels: readonly string[]): string[] {
	return getSpread(spreadType).positions.map((position, i) => labels[i]?.trim() || position.label);
}

/** 六芒星的位置名稱：每個位置是「從哪個角度看這個問題」，抽完就鎖定。 */
export function PositionLabelsInput({
	spreadType,
	value,
	onChange,
	disabled
}: {
	spreadType: SpreadKey;
	value: readonly string[];
	onChange: (labels: string[]) => void;
	disabled: boolean;
}) {
	const positions = getSpread(spreadType).positions;
	return (
		<fieldset className={styles.fieldset} disabled={disabled}>
			<legend className={styles.legend}>位置名稱（選填）</legend>
			<p className={styles.hint}>每個位置代表你想從哪個角度看這個問題。空著就用灰字的預設；抽完就不能改了。</p>
			{GROUPS.map(({ group, title }) => (
				<div key={group} className={styles.group}>
					<span className={styles.groupTitle}>{title}</span>
					<div className={styles.inputs}>
						{positions
							.filter((position) => position.group === group)
							.map((position) => (
								<label key={position.index} className={styles.item}>
									<span className={styles.number}>{position.index + 1}</span>
									<input
										aria-label={`位置 ${position.index + 1}（預設：${position.label}）`}
										maxLength={POSITION_LABEL_MAX}
										placeholder={position.label}
										value={value[position.index] ?? ''}
										onChange={(event) => onChange(positions.map((_, i) => (i === position.index ? event.target.value : (value[i] ?? ''))))}
									/>
								</label>
							))}
					</div>
				</div>
			))}
		</fieldset>
	);
}
