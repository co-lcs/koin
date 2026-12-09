import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { DATABASE_URL } from '$app/env/private';
import * as schema from './schema.js';

export const client = postgres(DATABASE_URL, { max: 10 });
export const db = drizzle(client, { schema });

export async function runMigrations() {
	await migrate(db, { migrationsFolder: 'drizzle' });
}
