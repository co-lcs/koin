import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	DATABASE_URL: {
		description: 'PostgreSQL connection string',
		schema: (value) => {
			if (!value) throw new Error('DATABASE_URL is required');
			return value;
		}
	},
	AUTH_ENCRYPTION_KEY: {
		description: '32 random bytes, base64-encoded. Encrypts TOTP secrets at rest.',
		schema: (value) => {
			if (!value) throw new Error('AUTH_ENCRYPTION_KEY is required (openssl rand -base64 32)');
			if (Buffer.from(value, 'base64').length !== 32)
				throw new Error('AUTH_ENCRYPTION_KEY must decode to exactly 32 bytes');
			return value;
		}
	},
	ORIGIN: {
		description: 'Public origin of the app, e.g. https://koin.example.org (no trailing slash)',
		schema: (value) => {
			const origin = value || 'http://localhost:3000';
			const url = new URL(origin);
			if (url.origin !== origin) throw new Error('ORIGIN must be a bare origin, e.g. https://host');
			return origin;
		}
	},
	TRUSTED_PROXIES: {
		description: 'Comma-separated IPs allowed to set CF-Connecting-IP (the Cloudflare tunnel host)',
		schema: (value) => value ?? ''
	}
});
