import { hash, verify, Algorithm } from '@node-rs/argon2';
import commonList from './common-passwords.txt?raw';

const COMMON = new Set(commonList.split('\n').filter(Boolean));
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 256;

// OWASP-recommended Argon2id parameters (19 MiB, 2 iterations, 1 lane).
const OPTIONS = { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };

export function hashPassword(password: string): Promise<string> {
	return hash(password, OPTIONS);
}

export async function verifyPassword(hashed: string, password: string): Promise<boolean> {
	try {
		return await verify(hashed, password);
	} catch {
		return false;
	}
}

let dummyHash: Promise<string> | undefined;
/** Burns the same CPU as a real check, so unknown accounts cannot be told apart by timing. */
export async function verifyDummy(password: string): Promise<void> {
	dummyHash ??= hashPassword('dummy-password-for-timing');
	await verifyPassword(await dummyHash, password);
}

/** Returns a French error message, or null when the password is acceptable. */
export function validatePassword(
	password: string,
	context: { email?: string; name?: string } = {}
): string | null {
	if (password.length < MIN_PASSWORD_LENGTH)
		return `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`;
	if (password.length > MAX_PASSWORD_LENGTH) return 'Le mot de passe est trop long.';
	const lower = password.toLowerCase();
	if (COMMON.has(lower)) return 'Ce mot de passe est trop courant.';
	if (new Set(lower).size < 5) return 'Ce mot de passe est trop répétitif.';
	const personal = [context.email?.split('@')[0], context.name]
		.filter((v): v is string => !!v && v.length >= 4)
		.map((v) => v.toLowerCase());
	if (personal.some((p) => lower.includes(p)))
		return 'Le mot de passe ne doit pas contenir votre nom ou votre adresse email.';
	return null;
}
