import { getSpread, spreadKeys, type SpreadKey } from '@tarot/content';
import styles from './SpreadSelector.module.css';

/** 牌陣選項直接來自 @tarot/content：加牌陣，這裡不用改。 */
export function SpreadSelector({
	value,
	onChange,
	disabled,
	multi = false
}: {
	value: SpreadKey;
	onChange: (key: SpreadKey) => void;
	disabled: boolean;
	/** 一次問好幾題：只針對一個問題的牌陣（六芒星）不列出來 */
	multi?: boolean;
}) {
	return (
		<fieldset className={styles.fieldset} disabled={disabled}>
			<legend className={styles.legend}>選擇牌陣</legend>
			{spreadKeys.filter((key) => !(multi && getSpread(key).singleQuestion)).map((key) => {
				const spread = getSpread(key);
				// 張數照舊站只算主要的牌，感受牌是額外多抽的那一張
				const mainCount = spread.positions.filter((position) => position.role === 'main').length;
				return (
					<label key={key} className={styles.option}>
						<input type="radio" name="spread" value={key} checked={value === key} onChange={() => onChange(key)} />
						<span className={styles.name}>
							{spread.name}（{mainCount} 張）
						</span>
						<small className={styles.description}>{spread.description}</small>
					</label>
				);
			})}
		</fieldset>
	);
}
