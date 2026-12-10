import { describe, expect, it } from 'vitest';
import { parseTags } from './tags.js';

describe('parseTags', () => {
	it('splits on commas, normalises and removes duplicates', () => {
		expect(parseTags(['Vacances, #vacances ', '  À   Rembourser', ''])).toEqual([
			'vacances',
			'à rembourser'
		]);
	});
	it('drops entries with nothing left', () => {
		expect(parseTags([' , # ,'])).toEqual([]);
	});
});
