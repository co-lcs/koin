import { json } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { checkHealth } from '#lib/server/health.js';

export const GET = async () => {
	const result = await checkHealth(() => db.execute(sql`select 1`));
	return json(result, { status: result.status === 'ok' ? 200 : 503 });
};
