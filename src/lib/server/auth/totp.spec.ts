import { describe, expect, it } from 'vitest';
import { base32Decode, base32Encode, codeForStep, stepAt, verifyTotp } from './totp.js';

// RFC 6238 appendix B test vectors (SHA-1 secret "12345678901234567890"), truncated to 6 digits.
const SECRET = base32Encode(Buffer.from('12345678901234567890'));

describe('totp', () => {
	it('matches the RFC 6238 vectors', () => {
		expect(codeForStep(SECRET, stepAt(59_000))).toBe('287082');
		expect(codeForStep(SECRET, stepAt(1111111109_000))).toBe('081804');
		expect(codeForStep(SECRET, stepAt(1234567890_000))).toBe('005924');
		expect(codeForStep(SECRET, stepAt(20000000000_000))).toBe('353130');
	});

	it('round-trips base32', () => {
		const buf = Buffer.from([1, 2, 3, 250, 251, 252, 0, 99]);
		expect(base32Decode(base32Encode(buf))).toEqual(buf);
	});

	it('accepts ±1 step of drift and rejects further', () => {
		const t = 1234567890_000;
		const code = codeForStep(SECRET, stepAt(t));
		expect(verifyTotp(SECRET, code, t)).toBe(stepAt(t));
		expect(verifyTotp(SECRET, code, t + 30_000)).toBe(stepAt(t));
		expect(verifyTotp(SECRET, code, t + 90_000)).toBeNull();
	});

	it('rejects replay of an already used step', () => {
		const t = 1234567890_000;
		const code = codeForStep(SECRET, stepAt(t));
		expect(verifyTotp(SECRET, code, t, stepAt(t))).toBeNull();
	});

	it('rejects malformed codes', () => {
		expect(verifyTotp(SECRET, '12345', 0)).toBeNull();
		expect(verifyTotp(SECRET, 'abcdef', 0)).toBeNull();
	});
});
