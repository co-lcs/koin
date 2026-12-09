export type HealthResult = { status: 'ok' | 'error'; db: boolean };

/** Pure logic kept separate from the DB client so it is unit-testable. */
export async function checkHealth(ping: () => Promise<unknown>): Promise<HealthResult> {
	try {
		await ping();
		return { status: 'ok', db: true };
	} catch {
		return { status: 'error', db: false };
	}
}
