import { defineConfig } from '@playwright/test';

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
			AUTH_ENCRYPTION_KEY: Buffer.alloc(32).toString('base64')
		}
	},
	use: { baseURL: 'http://localhost:4173' }
});
