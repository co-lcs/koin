import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import commonList from './common-passwords.txt?raw';
import { hashPassword, validatePassword, verifyPassword } from './password.js';

// Generated per run: no password-like literal is committed.
const strong = () => randomBytes(18).toString('base64url');
const aCommonPassword = commonList.split('\n')[0];

describe('validatePassword', () => {
	it('rejects short passwords', () => {
		expect(validatePassword('x'.repeat(5))).toMatch(/au moins 12/);
	});
	it('rejects common passwords', () => {
		expect(validatePassword(aCommonPassword)).toMatch(/courant/);
	});
	it('rejects repetitive passwords', () => {
		expect(validatePassword('xy'.repeat(8))).toMatch(/répétitif/);
	});
	it('rejects passwords containing the name or email', () => {
		const name = 'Alice';
		const local = 'jane.doe';
		expect(validatePassword(`${strong()}-${name.toLowerCase()}`, { name })).toMatch(/nom/);
		expect(validatePassword(`${strong()}-${local}`, { email: `${local}@example.org` })).toMatch(
			/nom/
		);
	});
	it('accepts a long unique passphrase', () => {
		expect(validatePassword(strong())).toBeNull();
	});
});

describe('hash and verify', () => {
	it('verifies the right password only', async () => {
		const pw = strong();
		const h = await hashPassword(pw);
		expect(h).toMatch(/^\$argon2id\$/);
		expect(await verifyPassword(h, pw)).toBe(true);
		expect(await verifyPassword(h, `${pw}x`)).toBe(false);
		expect(await verifyPassword('not-a-hash', 'x')).toBe(false);
	});
});
