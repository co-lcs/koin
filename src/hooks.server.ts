import type { ServerInit } from '@sveltejs/kit/hooks';
import { runMigrations } from '#lib/server/db/index.js';

// Runs once when the server starts: apply pending migrations (single instance).
export const init: ServerInit = async () => {
	await runMigrations();
};
