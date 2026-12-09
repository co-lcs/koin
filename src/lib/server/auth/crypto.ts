import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGO = 'aes-256-gcm';

/** Parses a base64 key and checks it is exactly 32 bytes. */
export function parseKey(base64: string): Buffer {
	const key = Buffer.from(base64, 'base64');
	if (key.length !== 32) throw new Error('AUTH_ENCRYPTION_KEY must be 32 bytes, base64-encoded');
	return key;
}

/** AES-256-GCM. Output: base64(iv | tag | ciphertext). */
export function encrypt(plaintext: string, key: Buffer): string {
	const iv = randomBytes(12);
	const cipher = createCipheriv(ALGO, key, iv);
	const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
	return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

export function decrypt(payload: string, key: Buffer): string {
	const raw = Buffer.from(payload, 'base64');
	const decipher = createDecipheriv(ALGO, key, raw.subarray(0, 12));
	decipher.setAuthTag(raw.subarray(12, 28));
	return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
}
