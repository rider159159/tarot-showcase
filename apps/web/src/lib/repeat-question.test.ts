import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findRepeat, repeatHref } from './repeat-question.ts';

const recent = [
	{ id: 'c', question: '他會回來找我嗎？' },
	{ id: 'b', question: null },
	{ id: 'a', question: '他會回來找我嗎？' }
];

test('去掉前後空白之後一字不差才算，回最新的那筆', () => {
	assert.equal(findRepeat('  他會回來找我嗎？\n', recent)?.id, 'c');
});

test('差一個字、標點不同都不算', () => {
	assert.equal(findRepeat('他會回來找我嗎', recent), null);
	assert.equal(findRepeat('他會不會回來找我？', recent), null);
});

test('沒寫問題不比，也不會對到沒寫問題的紀錄', () => {
	assert.equal(findRepeat('', recent), null);
	assert.equal(findRepeat('   ', recent), null);
});

test('連結是上次那一筆自己的頁面', () => {
	assert.equal(repeatHref({ id: 'c', question: '他會回來找我嗎？' }), '/readings/c');
});
