import { execFileSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

// A self-signed certificate for the local stand-in of the push services (they are https-only).
const stubDir = 'node_modules/.cache/koin-push-stub';
if (!existsSync(`${stubDir}/cert.pem`)) {
	mkdirSync(stubDir, { recursive: true });
	execFileSync(
		'openssl',
		[
			'req',
			'-x509',
			'-newkey',
			'rsa:2048',
			'-nodes',
			'-days',
			'30',
			'-subj',
			'/CN=localhost',
			'-addext',
			'subjectAltName=DNS:localhost',
			'-keyout',
			`${stubDir}/key.pem`,
			'-out',
			`${stubDir}/cert.pem`
		],
		{ stdio: 'ignore' }
	);
}

// Throwaway push keys, made on the fly: nothing to commit.
const vapid = (() => {
	const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
	const pub = publicKey.export({ format: 'jwk' });
	const raw = Buffer.concat([
		Buffer.from([4]),
		Buffer.from(pub.x!, 'base64url'),
		Buffer.from(pub.y!, 'base64url')
	]);
	return { pub: raw.toString('base64url'), priv: privateKey.export({ format: 'jwk' }).d! };
})();

export default defineConfig({
	testDir: 'e2e',
	fullyParallel: false,
	workers: 1,
	webServer: {
		command: 'pnpm build && pnpm preview --port 4173',
		port: 4173,
		timeout: 120_000,
		env: {
			...(process.env as Record<string, string>),
			ORIGIN: 'http://localhost:4173',
			// Throwaway key for tests only (32 zero bytes).
			AUTH_ENCRYPTION_KEY: Buffer.alloc(32).toString('base64'),
			VAPID_PUBLIC_KEY: vapid.pub,
			VAPID_PRIVATE_KEY: vapid.priv,
			// A local stand-in for the push services is allowed in tests.
			PUSH_EXTRA_HOSTS: 'localhost',
			NODE_EXTRA_CA_CERTS: `${process.cwd()}/${stubDir}/cert.pem`
		}
	},
	use: { baseURL: 'http://localhost:4173' }
});
