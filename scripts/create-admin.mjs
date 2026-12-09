#!/usr/bin/env node
// Creates an administrator (or re-issues its invitation link) and prints a one-time link.
// Usage: docker compose exec app node scripts/create-admin.mjs --email you@example.org --name "Your Name"
//
// Standalone on purpose: it runs in the production image, outside SvelteKit. Token format must
// stay in sync with src/lib/server/auth/tokens.ts (32 random bytes, base64url; SHA-256 hex stored).
import { createHash, randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import postgres from 'postgres';

const { values } = parseArgs({
	options: { email: { type: 'string' }, name: { type: 'string' } }
});
const email = values.email?.trim().toLowerCase();
const name = values.name?.trim();
if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name) {
	console.error('Usage: create-admin.mjs --email <email> --name "<display name>"');
	process.exit(2);
}
if (!process.env.DATABASE_URL) {
	console.error('DATABASE_URL is not set');
	process.exit(2);
}
const origin = process.env.ORIGIN || 'http://localhost:3000';
const INVITE_TTL_MS = 48 * 60 * 60 * 1000;

const sql = postgres(process.env.DATABASE_URL, { max: 1 });
try {
	const token = randomBytes(32).toString('base64url');
	const tokenHash = createHash('sha256').update(token).digest('hex');
	const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

	await sql.begin(async (tx) => {
		const [existing] = await tx`select id, password_hash from users where email = ${email}`;
		if (existing?.password_hash) throw new Error('This account already has a password.');
		const userId =
			existing?.id ??
			(
				await tx`insert into users (email, display_name, role)
					values (${email}, ${name}, 'admin') returning id`
			)[0].id;
		await tx`insert into auth_tokens (id, user_id, kind, expires_at)
			values (${tokenHash}, ${userId}, 'invite', ${expiresAt})`;
		await tx`insert into audit_log (user_id, event, meta)
			values (${userId}, 'invite_created', ${tx.json({ via: 'cli' })})`;
	});

	console.log(`\nInvitation link (single use, valid 48 h):\n\n  ${origin}/invite/${token}\n`);
} catch (e) {
	console.error(`Error: ${e.message}`);
	process.exitCode = 1;
} finally {
	await sql.end();
}
