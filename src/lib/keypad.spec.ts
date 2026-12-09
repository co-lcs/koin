import { expect, it } from 'vitest';
import { pressKey } from './keypad.js';

const type = (keys: string[]) => keys.reduce(pressKey, '');

it('builds an amount digit by digit', () => {
	expect(type(['1', '2', ',', '5'])).toBe('12,5');
});
it('allows at most two decimals', () => {
	expect(type(['1', ',', '2', '3', '4'])).toBe('1,23');
});
it('accepts one comma and prefixes a lone comma with zero', () => {
	expect(type([',', '5'])).toBe('0,5');
	expect(type(['1', ',', ',', '2'])).toBe('1,2');
});
it('does not stack leading zeros and replaces a lone zero', () => {
	expect(type(['0', '0', '0'])).toBe('0');
	expect(type(['0', '7'])).toBe('7');
});
it('limits the integer part', () => {
	expect(type(Array(12).fill('9'))).toBe('999999999');
});
it('erases and ignores unknown keys', () => {
	expect(type(['1', '2', 'back'])).toBe('1');
	expect(type(['back'])).toBe('');
	expect(pressKey('1', 'x')).toBe('1');
});
