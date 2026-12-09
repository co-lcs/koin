import { randomBytes } from 'node:crypto';
import { base32Encode } from './totp.js';
import { hashToken } from './tokens.js';

export const BACKUP_CODE_COUNT = 10;

/** 16 base32 characters (80 bits), shown as XXXX-XXXX-XXXX-XXXX. */
export function generateBackupCodes(count = BACKUP_CODE_COUNT): string[] {
	return Array.from({ length: count }, () => {
		const raw = base32Encode(randomBytes(10));
		return raw.match(/.{4}/g)!.join('-');
	});
}

export function normalizeBackupCode(input: string): string {
	return input.replace(/[\s-]/g, '').toUpperCase();
}

/** 80 bits of entropy make a plain SHA-256 hash safe to store. */
export function hashBackupCode(code: string): string {
	return hashToken(normalizeBackupCode(code));
}
