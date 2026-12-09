import { describe, expect, it } from 'vitest';
import { generateBackupCodes, hashBackupCode, normalizeBackupCode } from './backup-codes.js';

describe('backup codes', () => {
	it('generates 10 distinct well-formed codes', () => {
		const codes = generateBackupCodes();
		expect(codes).toHaveLength(10);
		expect(new Set(codes).size).toBe(10);
		for (const c of codes) expect(c).toMatch(/^[A-Z2-7]{4}(-[A-Z2-7]{4}){3}$/);
	});

	it('hashes regardless of case, spaces and dashes', () => {
		const [code] = generateBackupCodes(1);
		expect(hashBackupCode(code.toLowerCase().replace(/-/g, ' '))).toBe(hashBackupCode(code));
		expect(normalizeBackupCode('ab cd-ef')).toBe('ABCDEF');
	});
});
