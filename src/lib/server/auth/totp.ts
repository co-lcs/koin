import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;
const DIGITS = 6;

export function base32Encode(buf: Buffer): string {
	let bits = 0;
	let value = 0;
	let out = '';
	for (const byte of buf) {
		value = (value << 8) | byte;
		bits += 8;
		while (bits >= 5) {
			out += ALPHABET[(value >>> (bits - 5)) & 31];
			bits -= 5;
		}
	}
	if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
	return out;
}

export function base32Decode(input: string): Buffer {
	const clean = input.replace(/[\s=-]/g, '').toUpperCase();
	let bits = 0;
	let value = 0;
	const out: number[] = [];
	for (const ch of clean) {
		const idx = ALPHABET.indexOf(ch);
		if (idx === -1) throw new Error('Invalid base32 character');
		value = (value << 5) | idx;
		bits += 5;
		if (bits >= 8) {
			out.push((value >>> (bits - 8)) & 255);
			bits -= 8;
		}
	}
	return Buffer.from(out);
}

/** 160-bit secret, base32-encoded (the format authenticator apps expect). */
export function generateSecret(): string {
	return base32Encode(randomBytes(20));
}

/** RFC 6238 code (HMAC-SHA1, 30 s, 6 digits) for a given time step counter. */
export function codeForStep(secretBase32: string, step: number): string {
	const counter = Buffer.alloc(8);
	counter.writeBigUInt64BE(BigInt(step));
	const hmac = createHmac('sha1', base32Decode(secretBase32)).update(counter).digest();
	const offset = hmac[hmac.length - 1] & 0x0f;
	const bin =
		((hmac[offset] & 0x7f) << 24) |
		(hmac[offset + 1] << 16) |
		(hmac[offset + 2] << 8) |
		hmac[offset + 3];
	return String(bin % 10 ** DIGITS).padStart(DIGITS, '0');
}

export function stepAt(timeMs: number): number {
	return Math.floor(timeMs / 1000 / STEP_SECONDS);
}

/**
 * Checks a code against the current step ±1 (clock drift).
 * Returns the matched step, or null. A step <= lastUsedStep is rejected (replay protection).
 */
export function verifyTotp(
	secretBase32: string,
	code: string,
	timeMs: number,
	lastUsedStep: number | null = null
): number | null {
	if (!/^\d{6}$/.test(code)) return null;
	const current = stepAt(timeMs);
	let matched: number | null = null;
	for (const step of [current - 1, current, current + 1]) {
		const expected = Buffer.from(codeForStep(secretBase32, step));
		// No early exit: keeps timing independent of which step matches.
		if (timingSafeEqual(expected, Buffer.from(code)) && matched === null) matched = step;
	}
	if (matched === null) return null;
	if (lastUsedStep !== null && matched <= lastUsedStep) return null;
	return matched;
}

export function otpauthUri(secretBase32: string, account: string, issuer = 'Koin'): string {
	const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
	return `otpauth://totp/${label}?secret=${secretBase32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
}
