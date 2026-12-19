'use client';

import type { Reading } from '@/lib/api';
import { readingToJson } from '@/lib/export-reading';
import { CopyTextButton } from './CopyTextButton';

/** 把這次抽牌結果（JSON）複製到剪貼簿。 */
export function CopyReadingButton({ reading, className = 'pill' }: { reading: Reading; className?: string }) {
	return <CopyTextButton label="複製結果" text={() => readingToJson(reading)} className={className} />;
}
