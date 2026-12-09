import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decrypt, encrypt, parseKey } from './crypto.js';

describe('crypto', () => {
	const key = randomBytes(32);

	it('round-trips and never repeats a ciphertext', () => {
		const a = encrypt('JBSWY3DPEHPK3PXP', key);
		expect(decrypt(a, key)).toBe('JBSWY3DPEHPK3PXP');
		expect(encrypt('JBSWY3DPEHPK3PXP', key)).not.toBe(a);
	});

	it('fails on tampering or a wrong key', () => {
		const payload = Buffer.from(encrypt('secret', key), 'base64');
		payload[payload.length - 1] ^= 1;
		expect(() => decrypt(payload.toString('base64'), key)).toThrow();
		expect(() => decrypt(encrypt('secret', key), randomBytes(32))).toThrow();
	});

	it('requires a 32-byte key', () => {
		expect(() => parseKey(randomBytes(16).toString('base64'))).toThrow();
		expect(parseKey(key.toString('base64'))).toEqual(key);
	});
});
